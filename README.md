# 🌙 CalmSpaceKit: 3D Build & Simulate Studio (CalmSpace)

**CalmSpace** is an IoT and AI-based smart sensory room for children aged 6 to 12 with Autism Spectrum Disorder (ASD) Level 2. It turns the child's own bedroom into a sensory room that notices early signs of sensory overload and calms the room down before a meltdown happens.

This repository is our ITT569 (Internet of Things) mini project. Under the theme *Inclusive Smart Home*, it contains:

- **CalmSpaceKit**, an interactive 3D web studio that shows how to build the system and lets you simulate it;
- the **ESP32 firmware** for the room controller and the camera;
- the **Random Forest** training and live-prediction scripts;
- the **Node-RED** parent dashboard and Telegram alert flow.

> **Live studio:** after GitHub Pages is switched on, the studio is available at `https://<github-username>.github.io/<repo-name>/`

---

## ✨ What's inside CalmSpaceKit (8-step 3D workbench and simulator)

| Step | What you see |
|---|---|
| 1. Parts | Every component in a 3D bedroom. Click a part to find out what it does and why it is there. |
| 2. Room sensors | INMP441 microphone (loudness only, no audio stored), BH1750 light sensor and SHT31 temperature sensor. |
| 3. Wristband | MAX30102 heart-rate sensor and Grove GSR sensor on a Velcro strap, wired to the ESP32 with no Bluetooth. |
| 4. Outputs | WS2812B LED strip that fades slowly, relay and fan, and an RGB door light for the family. |
| 5. Calm button & camera | 60 mm "I need calm" button that also works offline, and an ESP32-CAM for the parent's live view only. |
| 6. Wiring | Pin table and wiring diagram for every part. |
| 7. Code & ML | "How the program decides". Each box opens the real code from this repository, together with the model's metrics and feature importance. |
| 8. Simulate | An evening in the room. Trigger noise, bright light or heat, then watch the Random Forest prediction, the signal monitor and the serial monitor while the room responds. |

**Parent dashboard** (top-right button): predicted state and likely trigger, live camera, room modes (Calm, Sleep, Play), *Tag meltdown*, Telegram alerts with a snapshot, a weekly summary, and CSV export of logged data for retraining.

The studio is plain HTML, CSS and JavaScript with its own small 3D renderer. It needs no build step and no external libraries, so it runs directly on GitHub Pages.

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

## 📚 References

- Deng, L., & Rattadilok, P. (2022). A sensor and machine learning-based sensory management recommendation system for children with autism spectrum disorders. *Sensors, 22*(15), 5803. https://doi.org/10.3390/s22155803
- Garzotto, F., & Gelsomini, M. (2018). Magic Room: A smart space for children with neurodevelopmental disorder. *IEEE Pervasive Computing, 17*(1), 38–48.
- Reddy, D. U., et al. (2024). An IoT-based framework for automated assessing and reporting of light sensitivities in children with autism spectrum disorder. *Sensors, 24*(22), 7184.
- Cisco Networking Academy. *IoT Fundamentals: Connecting Things 2.01*.

*ITT569 Internet of Things · Universiti Teknologi MARA*
