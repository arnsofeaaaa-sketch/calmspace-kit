/*
  CalmSpace - main room controller (ESP32 DevKit WROOM-32)
  ITT569 Internet of Things mini project

  Reads   : INMP441 (sound), BH1750 (light), SHT31 (temp/humidity),
            MAX30102 (heart rate) + Grove GSR (skin conductance) on the wristband,
            60 mm "I need calm" button
  Drives  : WS2812B LED strip (room light), relay + 5 V fan, RGB door light
  Talks to: Mosquitto MQTT broker on the laptop (Node-RED + Random Forest service)

  MQTT topics
    publish   calmspace/telemetry   {"sound_db":..,"light_lux":..,"temp_c":..,"humidity":..,"heart_rate":..,"gsr":..,"mode":..}
    publish   calmspace/button      {"pressed":true}
    subscribe calmspace/state       {"state":"calm|at-risk|overload", ...}   (from serve_model.py)
    subscribe calmspace/cmd/mode    "calm" | "sleep" | "play"               (from the parent's dashboard)

  If Wi-Fi/MQTT is down, or no prediction arrives for 15 s, simple threshold
  rules take over so the room still reacts (offline fallback). The calm button
  always works locally.

  Libraries (Arduino Library Manager):
    PubSubClient (Nick O'Leary), Adafruit SHT31, BH1750 (Christopher Laws),
    SparkFun MAX3010x Pulse and Proximity Sensor, Adafruit NeoPixel
  Board: "ESP32 Dev Module" (ESP32 Arduino core 2.x)
*/

#include <WiFi.h>
#include <PubSubClient.h>
#include <Wire.h>
#include <Adafruit_SHT31.h>
#include <BH1750.h>
#include <MAX30105.h>
#include <heartRate.h>
#include <Adafruit_NeoPixel.h>
#include <driver/i2s.h>
#include <math.h>

#include "secrets.h"   // copy secrets.example.h to secrets.h and fill in

// ----------------------------------------------------------------- pins
#define PIN_SDA        21   // I2C: SHT31 (0x44), BH1750 (0x23), MAX30102 (0x57)
#define PIN_SCL        22
#define PIN_I2S_SCK    26   // INMP441 SCK
#define PIN_I2S_WS     25   // INMP441 WS
#define PIN_I2S_SD     33   // INMP441 SD   (L/R pin -> GND)
#define PIN_GSR        34   // Grove GSR SIG (ADC1, input only)
#define PIN_LED_STRIP  27   // WS2812B DIN through 330 ohm resistor
#define PIN_RELAY      23   // relay IN -> 5 V USB fan
#define PIN_DOOR_R     16   // RGB door light (common cathode, 220 ohm each)
#define PIN_DOOR_G     17
#define PIN_DOOR_B     18
#define PIN_BUTTON     32   // arcade button to GND, internal pull-up

#define NUM_LEDS       60   // 1 m strip

// ------------------------------------------------------------- settings
const float DB_OFFSET      = 94.0;   // calibrate against a phone sound meter app
const float FAN_ON_C       = 26.0;   // fan on above this temperature
const float FAN_OFF_C      = 25.0;   // ...and off below this (hysteresis)
const float DOOR_YELLOW_DB = 50.0;
const float DOOR_RED_DB    = 65.0;
const uint32_t FADE_MS     = 10000;  // lights change over 10 s, never suddenly
const uint32_t STATE_TIMEOUT_MS = 15000;

// -------------------------------------------------------------- objects
WiFiClient wifi;
PubSubClient mqtt(wifi);
Adafruit_SHT31 sht31;
BH1750 lightMeter;
MAX30105 pulse;
Adafruit_NeoPixel strip(NUM_LEDS, PIN_LED_STRIP, NEO_GRB + NEO_KHZ800);

enum Mode  { MODE_PLAY, MODE_CALM, MODE_SLEEP };
enum State { ST_CALM, ST_AT_RISK, ST_OVERLOAD };

Mode  mode  = MODE_PLAY;
State state = ST_CALM;
uint32_t lastStateMsg = 0;

// latest readings
float soundDb = 40, lux = 0, tempC = 25, humidity = 60, gsr = 0;
float bpm = 0;

// heart-rate averaging (SparkFun example method)
const byte RATE_SIZE = 4;
byte rates[RATE_SIZE]; byte rateSpot = 0; long lastBeat = 0; float beatAvg = 0;

// light fading
struct RGB { float r, g, b, bright; };
RGB cur = {255, 255, 240, 150}, from = cur, target = cur;
uint32_t fadeStart = 0;

bool fanOn = false;

// ======================================================= sound (INMP441)
void setupMic() {
  i2s_config_t cfg = {
    .mode = (i2s_mode_t)(I2S_MODE_MASTER | I2S_MODE_RX),
    .sample_rate = 16000,
    .bits_per_sample = I2S_BITS_PER_SAMPLE_32BIT,
    .channel_format = I2S_CHANNEL_FMT_ONLY_LEFT,
    .communication_format = I2S_COMM_FORMAT_STAND_I2S,
    .intr_alloc_flags = 0,
    .dma_buf_count = 4,
    .dma_buf_len = 256,
    .use_apll = false
  };
  i2s_pin_config_t pins = {
    .bck_io_num = PIN_I2S_SCK, .ws_io_num = PIN_I2S_WS,
    .data_out_num = I2S_PIN_NO_CHANGE, .data_in_num = PIN_I2S_SD
  };
  i2s_driver_install(I2S_NUM_0, &cfg, 0, NULL);
  i2s_set_pin(I2S_NUM_0, &pins);
}

// Only the loudness level is computed; no audio is stored or sent (privacy).
float readSoundDb() {
  static int32_t buf[256];
  size_t bytesRead = 0;
  i2s_read(I2S_NUM_0, buf, sizeof(buf), &bytesRead, 20);
  int n = bytesRead / 4;
  if (n == 0) return soundDb;
  double sum = 0;
  for (int i = 0; i < n; i++) {
    double s = (buf[i] >> 8) / 8388608.0;   // 24-bit sample -> -1..1
    sum += s * s;
  }
  double rms = sqrt(sum / n);
  if (rms < 1e-7) rms = 1e-7;
  return 20.0 * log10(rms) + DB_OFFSET;
}

// ============================================================ wristband
void readHeartRate() {
  long ir = pulse.getIR();
  if (ir < 50000) { beatAvg = 0; return; }          // finger not on sensor
  if (checkForBeat(ir)) {
    long delta = millis() - lastBeat;
    lastBeat = millis();
    float b = 60.0 / (delta / 1000.0);
    if (b > 40 && b < 200) {
      rates[rateSpot++] = (byte)b; rateSpot %= RATE_SIZE;
      float s = 0; for (byte i = 0; i < RATE_SIZE; i++) s += rates[i];
      beatAvg = s / RATE_SIZE;
    }
  }
}

float readGsr() {
  long s = 0;
  for (int i = 0; i < 10; i++) s += analogRead(PIN_GSR);
  return s / 10.0;
}

// =============================================================== outputs
void setTarget(float r, float g, float b, float bright) {
  if (r == target.r && g == target.g && b == target.b && bright == target.bright) return;
  from = cur; target = {r, g, b, bright}; fadeStart = millis();
}

void updateFade() {
  float k = (millis() - fadeStart) / (float)FADE_MS;
  if (k > 1) k = 1;
  cur.r = from.r + (target.r - from.r) * k;
  cur.g = from.g + (target.g - from.g) * k;
  cur.b = from.b + (target.b - from.b) * k;
  cur.bright = from.bright + (target.bright - from.bright) * k;
  strip.setBrightness((uint8_t)cur.bright);
  for (int i = 0; i < NUM_LEDS; i++) strip.setPixelColor(i, strip.Color(cur.r, cur.g, cur.b));
  strip.show();
}

void setDoorLight(bool r, bool g, bool b) {
  digitalWrite(PIN_DOOR_R, r); digitalWrite(PIN_DOOR_G, g); digitalWrite(PIN_DOOR_B, b);
}

// Decide what the room should look like from the mode and predicted state.
void applyOutputs() {
  State effective = state;

  // Offline fallback: no prediction recently -> simple threshold rules
  if (!mqtt.connected() || millis() - lastStateMsg > STATE_TIMEOUT_MS) {
    if (soundDb > 75 || lux > 600)      effective = ST_OVERLOAD;
    else if (soundDb > 65 || lux > 450) effective = ST_AT_RISK;
    else                                effective = ST_CALM;
  }

  if (mode == MODE_SLEEP)                                setTarget(255, 120, 40, 12);   // very dim amber
  else if (effective == ST_OVERLOAD)                     setTarget(255, 130, 50, 25);   // dim warm
  else if (mode == MODE_CALM || effective == ST_AT_RISK) setTarget(255, 150, 70, 50);   // soft warm
  else                                                   setTarget(255, 240, 220, 150); // normal

  // Fan with hysteresis
  if (!fanOn && tempC > FAN_ON_C)  fanOn = true;
  if (fanOn  && tempC < FAN_OFF_C) fanOn = false;
  digitalWrite(PIN_RELAY, fanOn ? HIGH : LOW);

  // Door light: tells the family how loud it is inside
  if (effective == ST_OVERLOAD || soundDb >= DOOR_RED_DB) setDoorLight(1, 0, 0);
  else if (soundDb >= DOOR_YELLOW_DB)                     setDoorLight(1, 1, 0);
  else                                                    setDoorLight(0, 1, 0);
}

// ================================================================== MQTT
const char* modeName(Mode m) { return m == MODE_CALM ? "calm" : m == MODE_SLEEP ? "sleep" : "play"; }

void onMessage(char* topic, byte* payload, unsigned int len) {
  String msg; for (unsigned i = 0; i < len; i++) msg += (char)payload[i];
  if (String(topic) == "calmspace/cmd/mode") {
    if (msg.indexOf("calm") >= 0) mode = MODE_CALM;
    else if (msg.indexOf("sleep") >= 0) mode = MODE_SLEEP;
    else mode = MODE_PLAY;
  } else if (String(topic) == "calmspace/state") {
    if (msg.indexOf("overload") >= 0) state = ST_OVERLOAD;
    else if (msg.indexOf("at-risk") >= 0) state = ST_AT_RISK;
    else state = ST_CALM;
    lastStateMsg = millis();
  }
}

void ensureConnected() {
  static uint32_t lastTry = 0;
  if (mqtt.connected() || millis() - lastTry < 5000) return;
  lastTry = millis();
  if (WiFi.status() != WL_CONNECTED) { WiFi.begin(WIFI_SSID, WIFI_PASSWORD); return; }
  if (mqtt.connect("calmspace-esp32", MQTT_USER, MQTT_PASSWORD)) {
    mqtt.subscribe("calmspace/state");
    mqtt.subscribe("calmspace/cmd/mode");
  }
}

// ================================================================ button
void checkButton() {
  static bool last = HIGH; static uint32_t changed = 0;
  bool now = digitalRead(PIN_BUTTON);
  if (now != last && millis() - changed > 50) {
    changed = millis(); last = now;
    if (now == LOW) {                       // pressed
      mode = MODE_CALM;                     // works even without Wi-Fi
      applyOutputs();
      if (mqtt.connected()) mqtt.publish("calmspace/button", "{\"pressed\":true}");
    }
  }
}

// ============================================================ setup/loop
void setup() {
  Serial.begin(115200);
  pinMode(PIN_RELAY, OUTPUT);
  pinMode(PIN_DOOR_R, OUTPUT); pinMode(PIN_DOOR_G, OUTPUT); pinMode(PIN_DOOR_B, OUTPUT);
  pinMode(PIN_BUTTON, INPUT_PULLUP);
  analogReadResolution(12);

  Wire.begin(PIN_SDA, PIN_SCL);
  if (!sht31.begin(0x44)) Serial.println("SHT31 not found");
  if (!lightMeter.begin(BH1750::CONTINUOUS_HIGH_RES_MODE)) Serial.println("BH1750 not found");
  if (!pulse.begin(Wire, I2C_SPEED_FAST)) Serial.println("MAX30102 not found");
  pulse.setup(); pulse.setPulseAmplitudeRed(0x0A); pulse.setPulseAmplitudeGreen(0);
  setupMic();

  strip.begin(); strip.show();

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMessage);
}

void loop() {
  readHeartRate();          // must run often to catch every beat
  checkButton();
  ensureConnected();
  mqtt.loop();
  updateFade();

  static uint32_t lastSample = 0;
  if (millis() - lastSample >= 1000) {       // 1 Hz telemetry
    lastSample = millis();
    soundDb  = readSoundDb();
    lux      = lightMeter.readLightLevel();
    float t  = sht31.readTemperature(); if (!isnan(t)) tempC = t;
    float h  = sht31.readHumidity();    if (!isnan(h)) humidity = h;
    gsr      = readGsr();
    bpm      = beatAvg;

    applyOutputs();

    char json[220];
    snprintf(json, sizeof(json),
      "{\"sound_db\":%.1f,\"light_lux\":%.0f,\"temp_c\":%.1f,\"humidity\":%.0f,"
      "\"heart_rate\":%.0f,\"gsr\":%.0f,\"mode\":\"%s\",\"fan\":%s}",
      soundDb, lux, tempC, humidity, bpm, gsr, modeName(mode), fanOn ? "true" : "false");
    if (mqtt.connected()) mqtt.publish("calmspace/telemetry", json);
    Serial.println(json);
  }
}
