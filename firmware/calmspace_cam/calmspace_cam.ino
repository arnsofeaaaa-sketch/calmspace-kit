/*
  CalmSpace - parent camera (ESP32-CAM, AI-Thinker board)

  Endpoints (HTTP basic auth required):
    /capture  -> one JPEG snapshot (Node-RED attaches it to the Telegram alert)
    /stream   -> MJPEG live view for the parent's dashboard

  Privacy rules built in:
    - nothing is recorded or saved on the board
    - no AI runs on the video
    - the camera can be switched off from the dashboard: MQTT topic calmspace/cmd/camera "off"/"on"

  Board: "AI Thinker ESP32-CAM" (upload through the MB programmer board)
  Libraries: PubSubClient
*/

#include <WiFi.h>
#include <WebServer.h>
#include <PubSubClient.h>
#include "esp_camera.h"
#include "secrets.h"   // same format as the main board, plus CAM_USER / CAM_PASSWORD

// AI-Thinker pin map
#define PWDN_GPIO_NUM 32
#define RESET_GPIO_NUM -1
#define XCLK_GPIO_NUM 0
#define SIOD_GPIO_NUM 26
#define SIOC_GPIO_NUM 27
#define Y9_GPIO_NUM 35
#define Y8_GPIO_NUM 34
#define Y7_GPIO_NUM 39
#define Y6_GPIO_NUM 36
#define Y5_GPIO_NUM 21
#define Y4_GPIO_NUM 19
#define Y3_GPIO_NUM 18
#define Y2_GPIO_NUM 5
#define VSYNC_GPIO_NUM 25
#define HREF_GPIO_NUM 23
#define PCLK_GPIO_NUM 22

WebServer server(80);
WiFiClient wifi;
PubSubClient mqtt(wifi);
bool cameraEnabled = true;

bool authorised() {
  if (!server.authenticate(CAM_USER, CAM_PASSWORD)) { server.requestAuthentication(); return false; }
  if (!cameraEnabled) { server.send(503, "text/plain", "Camera switched off by parent"); return false; }
  return true;
}

void handleCapture() {
  if (!authorised()) return;
  camera_fb_t* fb = esp_camera_fb_get();
  if (!fb) { server.send(500, "text/plain", "Capture failed"); return; }
  server.sendHeader("Cache-Control", "no-store");
  server.send_P(200, "image/jpeg", (const char*)fb->buf, fb->len);
  esp_camera_fb_return(fb);          // frame is discarded, never stored
}

void handleStream() {
  if (!authorised()) return;
  WiFiClient client = server.client();
  client.print("HTTP/1.1 200 OK\r\nContent-Type: multipart/x-mixed-replace; boundary=frame\r\nCache-Control: no-store\r\n\r\n");
  while (client.connected() && cameraEnabled) {
    camera_fb_t* fb = esp_camera_fb_get();
    if (!fb) break;
    client.printf("--frame\r\nContent-Type: image/jpeg\r\nContent-Length: %u\r\n\r\n", fb->len);
    client.write(fb->buf, fb->len);
    client.print("\r\n");
    esp_camera_fb_return(fb);
    mqtt.loop();
    delay(100);                      // about 10 frames per second is enough
  }
}

void onMessage(char* topic, byte* payload, unsigned int len) {
  String msg; for (unsigned i = 0; i < len; i++) msg += (char)payload[i];
  cameraEnabled = msg.indexOf("off") < 0;
}

void setup() {
  Serial.begin(115200);
  camera_config_t c = {};
  c.ledc_channel = LEDC_CHANNEL_0; c.ledc_timer = LEDC_TIMER_0;
  c.pin_d0 = Y2_GPIO_NUM; c.pin_d1 = Y3_GPIO_NUM; c.pin_d2 = Y4_GPIO_NUM; c.pin_d3 = Y5_GPIO_NUM;
  c.pin_d4 = Y6_GPIO_NUM; c.pin_d5 = Y7_GPIO_NUM; c.pin_d6 = Y8_GPIO_NUM; c.pin_d7 = Y9_GPIO_NUM;
  c.pin_xclk = XCLK_GPIO_NUM; c.pin_pclk = PCLK_GPIO_NUM; c.pin_vsync = VSYNC_GPIO_NUM;
  c.pin_href = HREF_GPIO_NUM; c.pin_sccb_sda = SIOD_GPIO_NUM; c.pin_sccb_scl = SIOC_GPIO_NUM;
  c.pin_pwdn = PWDN_GPIO_NUM; c.pin_reset = RESET_GPIO_NUM;
  c.xclk_freq_hz = 20000000; c.pixel_format = PIXFORMAT_JPEG;
  c.frame_size = FRAMESIZE_VGA; c.jpeg_quality = 12; c.fb_count = 1;
  if (esp_camera_init(&c) != ESP_OK) { Serial.println("Camera init failed"); return; }

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(300);
  Serial.print("Camera ready at http://"); Serial.println(WiFi.localIP());

  server.on("/capture", handleCapture);
  server.on("/stream", handleStream);
  server.begin();

  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMessage);
}

void loop() {
  if (!mqtt.connected() && mqtt.connect("calmspace-cam", MQTT_USER, MQTT_PASSWORD))
    mqtt.subscribe("calmspace/cmd/camera");
  mqtt.loop();
  server.handleClient();
}
