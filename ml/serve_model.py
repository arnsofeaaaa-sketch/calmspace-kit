"""
CalmSpace - live prediction service (runs on the laptop next to Mosquitto and Node-RED)

  ESP32 --MQTT--> calmspace/telemetry --> [this script: Random Forest] --> calmspace/state
                                                                         --> sessions.csv (for retraining)
  Node-RED dashboard "Tag meltdown" --> calmspace/tag

Usage:
  pip install -r requirements.txt
  python serve_model.py --broker localhost --user calmspace --password <mqtt-password>
"""

import argparse
import csv
import json
import os
import time
from collections import Counter, deque

import joblib
import paho.mqtt.client as mqtt

FEATURES = ["sound_db", "light_lux", "temp_c", "humidity", "heart_rate", "gsr", "d_sound", "d_gsr"]
LABELS = ["calm", "at-risk", "overload"]

# Comfort limits used only to explain WHICH trigger is most likely (shown to the parent).
LIMITS = {"sound_db": 60, "light_lux": 350, "temp_c": 26.5}
TRIGGER_NAMES = {"sound_db": "noise", "light_lux": "bright light", "temp_c": "heat"}


def likely_trigger(sample):
    excess = {k: (sample[k] - v) / v for k, v in LIMITS.items()}
    k = max(excess, key=excess.get)
    return TRIGGER_NAMES[k] if excess[k] > 0 else "unknown (check camera)"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--broker", default="localhost")
    ap.add_argument("--port", type=int, default=1883)
    ap.add_argument("--user")
    ap.add_argument("--password")
    ap.add_argument("--model", default="out/calmspace_rf.joblib")
    ap.add_argument("--log", default="sessions.csv")
    args = ap.parse_args()

    model = joblib.load(args.model)
    history = deque(maxlen=10)          # 10 s of samples at 1 Hz for the delta features
    votes = deque(maxlen=5)             # smooth over 5 predictions to avoid flicker
    session_id = time.strftime("%Y%m%d-%H%M")
    # Rows wait 5 minutes in memory before being written, so a parent who taps
    # "Tag meltdown (last 5 min)" after the event can still label them.
    pending = deque()
    HOLD_S = 300

    new_file = not os.path.exists(args.log)
    log_f = open(args.log, "a", newline="")
    log = csv.writer(log_f)
    if new_file:
        log.writerow(["timestamp"] + FEATURES + ["predicted", "label", "session_id"])

    def flush(older_than):
        while pending and pending[0][0] < older_than:
            log.writerow(pending.popleft())
        log_f.flush()

    def on_connect(client, userdata, flags, rc, props=None):
        print("MQTT connected:", rc)
        client.subscribe([("calmspace/telemetry", 0), ("calmspace/tag", 0)])

    def on_message(client, userdata, msg):
        data = json.loads(msg.payload)
        if msg.topic == "calmspace/tag":
            # {"label": "overload", "minutes": 5}  - sent by the parent's dashboard
            label = data.get("label", "overload")
            since = time.time() - 60 * float(data.get("minutes", 5))
            for row in pending:
                if row[0] >= since:
                    row[-2] = label
            print(f"Tagged last {data.get('minutes', 5)} min as {label}")
            return

        old = history[0] if history else data
        sample = {
            "sound_db": data["sound_db"], "light_lux": data["light_lux"],
            "temp_c": data["temp_c"], "humidity": data["humidity"],
            "heart_rate": data["heart_rate"], "gsr": data["gsr"],
            "d_sound": data["sound_db"] - old["sound_db"],
            "d_gsr": data["gsr"] - old["gsr"],
        }
        history.append(data)

        x = [[sample[f] for f in FEATURES]]
        proba = model.predict_proba(x)[0]
        votes.append(int(proba.argmax()))
        state = Counter(votes).most_common(1)[0][0]

        out = {
            "state": LABELS[state],
            "proba": [round(float(p), 3) for p in proba],
            "trigger": likely_trigger(sample) if state > 0 else None,
            "ts": int(time.time()),
        }
        client.publish("calmspace/state", json.dumps(out), retain=True)

        # default label = model prediction; the parent's tag overrides it
        pending.append([out["ts"]] + [round(sample[f], 2) for f in FEATURES]
                       + [LABELS[state], "", session_id])
        flush(time.time() - HOLD_S)

    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="calmspace-ml")
    if args.user:
        client.username_pw_set(args.user, args.password)
    client.on_connect = on_connect
    client.on_message = on_message
    client.connect(args.broker, args.port, keepalive=30)
    print("CalmSpace ML service running. Ctrl+C to stop.")
    client.loop_forever()


if __name__ == "__main__":
    main()
