<h1 align="center">🌙 CalmSpace</h1>

<p align="center"><b>A bedroom that calms itself.</b><br>
An IoT and AI-based smart sensory room for children aged 6 to 12 with Autism Spectrum Disorder (ASD) Level 2.<br>
It senses rising sensory stress, dims the room gently and alerts the parent, before a meltdown happens.</p>

<p align="center">
  <img alt="ESP32" src="https://img.shields.io/badge/ESP32-WROOM--32-1d4f6e">
  <img alt="Random Forest" src="https://img.shields.io/badge/AI-Random%20Forest-20808d">
  <img alt="MQTT" src="https://img.shields.io/badge/MQTT-Mosquitto-660066">
  <img alt="Node-RED" src="https://img.shields.io/badge/Dashboard-Node--RED-8f0000">
  <img alt="Telegram" src="https://img.shields.io/badge/Alerts-Telegram-26a5e4">
  <img alt="Languages" src="https://img.shields.io/badge/Demo-EN%20%7C%20BM-b7791f">
  <img alt="ITT569" src="https://img.shields.io/badge/UiTM-ITT569%20IoT-5b2a86">
</p>

<p align="center">
  <a href="https://arnsofeaaaa-sketch.github.io/calmspace-kit/"><b>🚀 Try the live 3D demo</b></a> &nbsp;·&nbsp;
  <a href="https://arnsofeaaaa-sketch.github.io/calmspace-kit/?demo=1#simulate"><b>▶ Watch the 60-second story</b></a> &nbsp;·&nbsp;
  <a href="https://arnsofeaaaa-sketch.github.io/calmspace-kit/?lang=bm"><b>🇲🇾 Versi Bahasa Melayu</b></a>
</p>

<p align="center"><img src="docs/media/demo.gif" width="820" alt="CalmSpaceKit demo: the TV gets loud, the model predicts at-risk, the room dims, a Telegram alert with a snapshot reaches the parent, and the child presses the calm button."></p>

---

## 🧩 The problem in one picture

| Without CalmSpace | With CalmSpace |
|---|---|
| The TV next door gets loud and the ceiling light is bright. The child cannot say "this is too much". | The microphone and light sensor notice, and the wristband shows heart rate and sweat rising. |
| Nobody notices until the child is already in meltdown. | A Random Forest predicts **at-risk** early, before anything is visible. |
| A parent rushes in, which often adds more stimulation. | The room responds by itself: the LEDs fade slowly to warm and dim, the fan cools the room, and the door light asks the family to keep quiet. |
| The parent has no idea what triggered it. | After 2 minutes the parent gets a **Telegram alert with a snapshot and the likely trigger**, and can check the live camera (never recorded). |
| The child has no way to ask for help. | A picture **"I need calm" button** switches the room to Calm mode in under 1 second, even without Wi-Fi. |

## ⚙️ How it works: Sense → Predict → Act → Alert

| 1. Sense | 2. Predict | 3. Act | 4. Alert |
|---|---|---|---|
| Sound (dB only), light, temperature, heart rate and skin conductance, every second | A Random Forest on the laptop classifies **calm, at-risk or overload** | LEDs fade over 10 s, the fan switches on above 26 °C, the door light turns green, yellow or red | Telegram + snapshot after 2 min; Node-RED dashboard; weekly report |

## 📸 See it

| Build guide in 3D | Simulator: overload detected |
|---|---|
| <img src="docs/media/step_parts.jpg" alt="Step 1: all parts in a 3D bedroom"> | <img src="docs/media/overload.jpg" alt="Simulator: model predicts overload, LEDs dim and door light turns red"> |
| **Wiring step** | **Parent dashboard with Telegram alert** |
| <img src="docs/media/step_wiring.jpg" alt="Wiring diagram and pin table"> | <img src="docs/media/dashboard.jpg" alt="Parent dashboard with live camera and Telegram alert"> |

---

## ✨ What's inside CalmSpaceKit (8-step 3D workbench and simulator)

| Step | What you see |
|---|---|
| 1. Parts | Every component placed in a 3D bedroom. Click a part to see what it does and why it is there. |
| 2. Room sensors | INMP441 microphone (loudness only, no audio stored), BH1750 light sensor and SHT31 temperature sensor. |
| 3. Wristband | MAX30102 heart-rate sensor and Grove GSR sensor on a Velcro strap, wired to the ESP32 with no Bluetooth. |
| 4. Outputs | WS2812B LED strip that fades gradually, relay and fan, and an RGB door light for the family. |
| 5. Calm button & camera | 60 mm "I need calm" button that also works offline, and an ESP32-CAM for the parent's live view only. |
| 6. Wiring | Pin table and wiring diagram for every part. |
| 7. Code & ML | "How the program decides". Each box opens the real code from this repository, with the model's metrics and feature importance. |
| 8. Simulate | An evening in the room. Trigger noise, bright light or heat, then watch the Random Forest, the signal monitor and the serial monitor while the room responds. |

**Also in the studio:**
- **▶ 60-second demo:** a guided story with captions, made for presentations and the YouTube video.
- **EN | BM:** switch the language with one button.
- **Parent dashboard:** live camera, Calm/Sleep/Play modes, *Tag meltdown*, Telegram alerts with a snapshot, a weekly summary, and a CSV export for retraining.

The studio is plain HTML, CSS and JavaScript with its own small 3D renderer. It needs no build step and no external libraries, so it runs directly on GitHub Pages and also works offline.

---

## 🏗️ System architecture

```mermaid
flowchart LR
  subgraph Bedroom
    S1[INMP441 sound] --> E[ESP32 DevKit]
    S2[BH1750 light] --> E
    S3[SHT31 temp/humidity] --> E
    W[Wristband: MAX30102 + GSR] --> E
    B[Calm button] --> E
    E --> L[WS2812B LED strip]
    E --> F[Relay + fan]
    E --> DL[Door light]
    CAM[ESP32-CAM]
  end
  subgraph Laptop server
    MQ[(Mosquitto MQTT)]
    ML[serve_model.py<br/>Random Forest]
    NR[Node-RED dashboard]
    CSV[(sessions.csv)]
  end
  E -- calmspace/telemetry --> MQ --> ML
  ML -- calmspace/state --> MQ --> E
  ML --> CSV
  MQ <--> NR
  CAM -- /capture snapshot --> NR
  NR -- alert + photo --> TG[Telegram parent]
```

**Closed loop:** the sensors measure the room and the child, the controller decides, and the actuators change the room. The new readings then feed back into the next decision. If Wi-Fi or the laptop goes down, the ESP32 switches to simple threshold rules, and the calm button keeps working.

### MQTT topics

| Topic | Direction | Payload |
|---|---|---|
| `calmspace/telemetry` | ESP32 → laptop | `{"sound_db","light_lux","temp_c","humidity","heart_rate","gsr","mode","fan"}` every 1 s |
| `calmspace/state` | laptop → ESP32 / dashboard | `{"state":"calm|at-risk|overload","proba":[..],"trigger":"noise|bright light|heat"}` |
| `calmspace/cmd/mode` | dashboard → ESP32 | `calm` / `sleep` / `play` |
| `calmspace/cmd/camera` | dashboard → ESP32-CAM | `on` / `off` |
| `calmspace/button` | ESP32 → dashboard | `{"pressed":true}` |
| `calmspace/tag` | dashboard → laptop | `{"label":"overload","minutes":5}` |

---

## 🧰 Hardware

| Item | Qty | Purpose |
|---|---|---|
| ESP32 DevKit (WROOM-32) | 1 | Reads all sensors, controls the outputs, Wi-Fi/MQTT |
| ESP32-CAM + MB programmer | 1 | Parent live view and alert snapshots |
| INMP441 microphone | 1 | Room loudness (dB) |
| SHT31 | 1 | Temperature and humidity |
| BH1750 | 1 | Light level (lux) |
| MAX30102 | 1 | Heart rate (wristband) |
| Grove GSR sensor | 1 | Skin conductance (wristband) |
| WS2812B RGB LED strip, 1 m | 1 | Room light |
| 5V relay module + 5V USB fan | 1 + 1 | Cooling |
| 60 mm arcade push button | 1 | "I need calm" button |
| RGB LED module | 1 | Door light outside the room |
| 5V 4A power adapter, breadboard, jumper wires, Velcro strap | | Power and assembly |
| 330 Ω resistor, 220 Ω resistors ×3, 1000 µF capacitor | | LED strip data line, door light, power smoothing |
| Laptop | 1 | MQTT broker, Node-RED, Random Forest |

### Wiring (ESP32 GPIO)

| Part | Connections |
|---|---|
| SHT31, BH1750, MAX30102 | I2C: SDA→21, SCL→22, 3V3, GND (addresses 0x44, 0x23, 0x57) |
| INMP441 | SCK→26, WS→25, SD→33, L/R→GND, 3V3 |
| Grove GSR | SIG→34, 3V3, GND |
| WS2812B | DIN→27 (330 Ω), 5V from the adapter, common GND, 1000 µF capacitor |
| Relay | IN→23, VCC 5V; fan through COM/NO |
| Door RGB LED | R→16, G→17, B→18 (220 Ω each) |
| Calm button | GPIO 32 ↔ GND (internal pull-up) |

---

## 🚀 Setup

### 1. Firmware (Arduino IDE)
1. Install the ESP32 board package (core 2.x) and these libraries: **PubSubClient**, **Adafruit SHT31**, **BH1750**, **SparkFun MAX3010x**, **Adafruit NeoPixel**.
2. In `firmware/calmspace_esp32/` and `firmware/calmspace_cam/`, copy `secrets.example.h` to `secrets.h` and fill in the Wi-Fi, MQTT and camera passwords. `secrets.h` is git-ignored.
3. Upload `calmspace_esp32.ino` to the ESP32 DevKit ("ESP32 Dev Module").
4. Upload `calmspace_cam.ino` to the ESP32-CAM ("AI Thinker ESP32-CAM") through the MB board.
5. Calibrate `DB_OFFSET` against a phone sound-meter app.

### 2. Laptop server
```bash
# MQTT broker with a password (no anonymous access)
mosquitto_passwd -c passwd calmspace
# in mosquitto.conf:  listener 1883 / allow_anonymous false / password_file passwd

# Random Forest service
cd ml
pip install -r requirements.txt
python train_calmspace_ml.py            # creates out/calmspace_rf.joblib
python serve_model.py --user calmspace --password <mqtt-password>
```

### 3. Node-RED dashboard
1. Install Node-RED, then install **node-red-dashboard** from *Manage palette*.
2. Import `node-red/flows.json` (*Menu → Import*).
3. Set these environment variables for Node-RED: `TELEGRAM_TOKEN`, `TELEGRAM_CHAT_ID`, `CAM_URL` (for example `http://192.168.1.20`), and `CAM_AUTH` (base64 of `parent:password`).
4. In the *live view* node, replace `CAM_IP` with the camera's address.
5. Open `http://<laptop-ip>:1880/ui` on the parent's phone.

### 4. Run the studio locally
Open `index.html` in a browser, or run `python -m http.server` in the repository folder.

---

## 🤖 Machine learning

- **Model:** Random Forest (25 trees, max depth 7, balanced class weights), the same algorithm Deng & Rattadilok (2022) selected for stress detection.
- **Inputs:** `sound_db, light_lux, temp_c, humidity, heart_rate, gsr, d_sound, d_gsr`. The last two are changes over the past 10 seconds.
- **Output:** `calm`, `at-risk` or `overload`, smoothed over the last 5 predictions.
- **Evaluation:** 5-fold **GroupKFold** by session, so a whole evening is never split between training and testing.
- **Labels from real use:**
  - samples the parent tagged with *Tag meltdown* → `overload`;
  - the 5 minutes before a tagged sample → `at-risk`;
  - everything else → `calm`.

| Current model | Accuracy | Overload recall |
|---|---|---|
| Synthetic demo data (40 simulated evenings) | 82.0% | 77.8% |

⚠️ **These numbers come from synthetic data generated by `train_calmspace_ml.py`.** They show that the pipeline works; they are **not** evidence that the model meets the 85% target. After recording real sessions, retrain with:

```bash
python train_calmspace_ml.py --csv sessions.csv
cp out/model.js ../model.js        # updates the web simulator too
```

---

## 🔒 Privacy and security

- **Microphone:** computes loudness (dB) only. No audio is recorded or sent.
- **Camera:** streams only to the logged-in parent (HTTP basic auth). Nothing is stored on the board, no AI runs on the video, and it can be switched off from the dashboard.
- **Wristband:** wired to the ESP32, so there is no Bluetooth pairing to attack.
- **Network:** MQTT requires a username and password. All data stays on the home network (laptop), not a public cloud. Use a WPA2/WPA3 Wi-Fi network.
- **Secrets:** Wi-Fi, MQTT and camera passwords live in `secrets.h`, which is git-ignored.

---

## 📁 Repository structure

```
index.html  styles.css  app.js  scene3d.js  data.js   ← CalmSpaceKit web studio
i18n.js                                              ← English / Bahasa Melayu text
docs/media/                                          ← GIF, screenshots, link-preview image
LEAN_CANVAS.md                                       ← one-page business model
snippets.js                                          ← code shown in step 7 (generated)
model.js                                             ← Random Forest for the simulator (generated)
firmware/calmspace_esp32/                            ← main ESP32 controller
firmware/calmspace_cam/                              ← ESP32-CAM parent camera
ml/train_calmspace_ml.py  ml/serve_model.py          ← training + live prediction
node-red/flows.json                                  ← parent dashboard + Telegram alerts
tools/build_snippets.py                              ← regenerates snippets.js from the real code
```

After changing the firmware or the scripts, run `python tools/build_snippets.py` so that step 7 shows the new code.

---

## 📋 ITT569 rubric mapping

| Rubric criterion | Where to find it in this repository |
|---|---|
| **Project background & objective** | The problem and solution summaries above, [LEAN_CANVAS.md](LEAN_CANVAS.md), and the report (Chapter 1) |
| **System design & architecture** | Architecture diagram, MQTT topic table, wiring table, and Steps 1–6 in the 3D studio |
| **Coding complexity** | [`firmware/calmspace_esp32`](firmware/calmspace_esp32/calmspace_esp32.ino): I2S sound in dB, I2C sensors, beat detection, non-blocking 1 Hz loop, gradual LED fading, fan hysteresis, debounced button, MQTT callbacks and an offline fallback. Also [`serve_model.py`](ml/serve_model.py) with delta features, 5-vote smoothing, trigger explanation and retroactive tagging. |
| **Technology complexity** | Random Forest classifier (calm, at-risk, overload) evaluated with GroupKFold; prediction combined with rule-based actions, an offline fallback, and a parent-in-the-loop retraining path (*Tag meltdown*) |
| **Development process** | The [Setup](#-setup) section (firmware → laptop server → Node-RED → studio) and Steps 1–7 in the studio |
| **Result (prototype)** | The 3D simulator (Step 8 and the 60-second demo). Photos, test results and real metrics from the physical prototype will be added after testing. |
| **Technical writing** | This README and the report |
| **Lean Canvas** | [LEAN_CANVAS.md](LEAN_CANVAS.md) |
| **User interface (demo rubric)** | Our own Node-RED dashboard (live readings, modes, camera, tagging) with data logging (`sessions.csv`) and real-time Telegram alerts |

## 💼 Lean Canvas

The full one-page business model is in **[LEAN_CANVAS.md](LEAN_CANVAS.md)**. In short, CalmSpace is *a smoke detector for sensory overload* for families of children with ASD Level 2: it costs about RM 200–280 per kit, and it is privacy-first and built on open-source ESP32 hardware.

---

## 📚 References

- Deng, L., & Rattadilok, P. (2022). A sensor and machine learning-based sensory management recommendation system for children with autism spectrum disorders. *Sensors, 22*(15), 5803. https://doi.org/10.3390/s22155803
- Garzotto, F., & Gelsomini, M. (2018). Magic Room: A smart space for children with neurodevelopmental disorder. *IEEE Pervasive Computing, 17*(1), 38–48.
- Reddy, D. U., et al. (2024). An IoT-based framework for automated assessing and reporting of light sensitivities in children with autism spectrum disorder. *Sensors, 24*(22), 7184.
- Cisco Networking Academy. *IoT Fundamentals: Connecting Things 2.01*.

*ITT569 Internet of Things · Universiti Teknologi MARA*
