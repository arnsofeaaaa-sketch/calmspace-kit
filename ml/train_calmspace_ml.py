"""
CalmSpace - Random Forest training script (ITT569 IoT mini project)

Classifies the child's sensory state as 0 = calm, 1 = at-risk, 2 = overload
from room readings (sound, light, temperature, humidity) and wristband
readings (heart rate, GSR).

Two data sources:
  1. Real data  : a CSV logged by Node-RED (see COLUMNS below) with a "label"
                  column filled in from the parent's "Tag meltdown" button.
  2. Demo data  : if no CSV is given, a SYNTHETIC dataset is generated so the
                  pipeline can be tested before real sessions are recorded.
                  Synthetic results are NOT evidence that the model works.

Usage:
  python train_calmspace_ml.py                      # synthetic demo data
  python train_calmspace_ml.py --csv sessions.csv   # real logged data

Outputs (in ./out):
  calmspace_rf.joblib   - model used by serve_model.py on the laptop
  model.js              - small forest exported for the web simulator
  metrics.txt           - accuracy, overload recall, confusion matrix
"""

import argparse
import json
import os

import numpy as np

from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, recall_score
from sklearn.model_selection import GroupKFold

FEATURES = [
    "sound_db",     # INMP441, A-weighted estimate in dB
    "light_lux",    # BH1750
    "temp_c",       # SHT31
    "humidity",     # SHT31
    "heart_rate",   # MAX30102, beats per minute
    "gsr",          # Grove GSR, raw ADC 0-4095 (higher = more sweat)
    "d_sound",      # change in sound over the last 10 s
    "d_gsr",        # change in GSR over the last 10 s
]
LABELS = ["calm", "at-risk", "overload"]
COLUMNS = FEATURES + ["label", "session_id"]


# --------------------------------------------------------------------------
# Synthetic demo data
# --------------------------------------------------------------------------
def make_synthetic(n_sessions=40, samples_per_session=300, seed=7):
    """Each session is one simulated child-evening in the bedroom.
    A hidden 'stress' value rises when the room is loud, bright or hot,
    and the wristband readings follow it with some noise and per-child
    baselines. The label is derived from that hidden stress value."""
    rng = np.random.default_rng(seed)
    rows = []
    for s in range(n_sessions):
        base_hr = rng.normal(92, 8)          # children 6-12 have higher resting HR
        base_gsr = rng.normal(1500, 250)
        sens_sound = rng.uniform(0.6, 1.4)   # each child reacts differently
        sens_light = rng.uniform(0.6, 1.4)
        stress = 0.0
        db, lux, temp = 42.0, 180.0, 25.0
        prev = []
        for t in range(samples_per_session):
            # random events: sibling noise, TV, lights switched on, hot afternoon
            if rng.random() < 0.02:
                db += rng.uniform(10, 30)
            if rng.random() < 0.015:
                lux += rng.uniform(150, 500)
            if rng.random() < 0.01:
                temp += rng.uniform(1, 3)
            db += (42 - db) * 0.05 + rng.normal(0, 1.5)
            lux += (180 - lux) * 0.04 + rng.normal(0, 8)
            temp += (25 - temp) * 0.01 + rng.normal(0, 0.05)
            hum = 65 + rng.normal(0, 3)

            drive = (sens_sound * max(0, db - 55) / 18
                     + sens_light * max(0, lux - 350) / 350
                     + max(0, temp - 26.5) / 3)
            stress += (drive - stress) * 0.08 + rng.normal(0, 0.03)
            stress = max(0.0, stress)

            hr = base_hr + 22 * stress + rng.normal(0, 3)
            gsr = base_gsr + 650 * stress + rng.normal(0, 60)

            d_sound = db - prev[-10][0] if len(prev) >= 10 else 0.0
            d_gsr = gsr - prev[-10][1] if len(prev) >= 10 else 0.0
            prev.append((db, gsr))

            label = 0 if stress < 0.45 else (1 if stress < 1.0 else 2)
            rows.append([db, lux, temp, hum, hr, gsr, d_sound, d_gsr, label, s])
    data = np.array(rows, dtype=float)
    return data[:, :len(FEATURES)], data[:, len(FEATURES)].astype(int), data[:, -1].astype(int)


def load_csv(path, lead_s=300):
    """Labels come from the parent's "Tag meltdown" button (written by serve_model.py):
         tagged rows                          -> overload
         untagged rows up to 5 min before one -> at-risk  (the build-up we want to catch early)
         all other rows                       -> calm
    A "label" column that already holds calm / at-risk / overload is used as it is."""
    import csv
    with open(path, newline="") as f:
        rows = list(csv.DictReader(f))
    tagged = {}
    for r in rows:
        if r["label"].strip():
            tagged.setdefault(r["session_id"], []).append(float(r["timestamp"]))
    X, y, g = [], [], []
    for r in rows:
        X.append([float(r[c]) for c in FEATURES])
        lab = r["label"].strip()
        if lab in LABELS:
            y.append(LABELS.index(lab))
        else:
            ts = float(r["timestamp"])
            soon = any(0 < t - ts <= lead_s for t in tagged.get(r["session_id"], []))
            y.append(1 if soon else 0)
        g.append(r["session_id"])
    _, g_idx = np.unique(np.array(g), return_inverse=True)
    return np.array(X), np.array(y), g_idx


# --------------------------------------------------------------------------
# Export a forest to plain JSON so the browser simulator can run it
# --------------------------------------------------------------------------
def export_tree(est):
    t = est.tree_
    nodes = []
    for i in range(t.node_count):
        if t.children_left[i] == -1:
            v = t.value[i][0]
            nodes.append({"leaf": [round(float(x / v.sum()), 4) for x in v]})
        else:
            nodes.append({
                "f": int(t.feature[i]),
                "t": round(float(t.threshold[i]), 3),
                "l": int(t.children_left[i]),
                "r": int(t.children_right[i]),
            })
    return nodes


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv", help="real session CSV logged by Node-RED")
    ap.add_argument("--out", default="out")
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)

    if args.csv:
        X, y, groups = load_csv(args.csv)
        source = f"real data from {args.csv}"
    else:
        X, y, groups = make_synthetic()
        source = "SYNTHETIC demo data (replace with real tagged sessions)"

    # Sessions are kept together in each fold, so the model is always tested
    # on evenings it has never seen (no leakage between train and test).
    gkf = GroupKFold(n_splits=5)
    accs, recalls = [], []
    y_true_all, y_pred_all = [], []
    for tr, te in gkf.split(X, y, groups):
        clf = RandomForestClassifier(
            n_estimators=25, max_depth=7, min_samples_leaf=5,
            class_weight="balanced", random_state=42, n_jobs=-1)
        clf.fit(X[tr], y[tr])
        p = clf.predict(X[te])
        accs.append(accuracy_score(y[te], p))
        recalls.append(recall_score(y[te], p, labels=[2], average="macro", zero_division=0))
        y_true_all += list(y[te])
        y_pred_all += list(p)

    final = RandomForestClassifier(
        n_estimators=25, max_depth=7, min_samples_leaf=5,
        class_weight="balanced", random_state=42, n_jobs=-1).fit(X, y)

    report = [
        f"Data source        : {source}",
        f"Samples / sessions : {len(y)} / {len(set(groups))}",
        f"Class counts       : " + ", ".join(f"{LABELS[i]}={int((y == i).sum())}" for i in range(3)),
        f"GroupKFold accuracy: {np.mean(accs):.3f} (+/- {np.std(accs):.3f})   target >= 0.85",
        f"Overload recall    : {np.mean(recalls):.3f} (+/- {np.std(recalls):.3f})",
        "",
        "Confusion matrix (rows = true, cols = predicted; calm, at-risk, overload):",
        str(confusion_matrix(y_true_all, y_pred_all)),
        "",
        classification_report(y_true_all, y_pred_all, target_names=LABELS, digits=3),
        "Feature importance:",
    ] + [f"  {FEATURES[i]:<11} {final.feature_importances_[i]:.3f}"
         for i in np.argsort(-final.feature_importances_)]
    text = "\n".join(report)
    print(text)
    with open(os.path.join(args.out, "metrics.txt"), "w") as f:
        f.write(text + "\n")

    try:
        import joblib
        joblib.dump(final, os.path.join(args.out, "calmspace_rf.joblib"))
    except ImportError:
        print("joblib not installed; skipped .joblib export")

    model = {
        "features": FEATURES,
        "labels": LABELS,
        "source": source,
        "accuracy": round(float(np.mean(accs)), 3),
        "overload_recall": round(float(np.mean(recalls)), 3),
        "importance": [round(float(v), 3) for v in final.feature_importances_],
        "trees": [export_tree(e) for e in final.estimators_],
    }
    with open(os.path.join(args.out, "model.js"), "w") as f:
        f.write("// Generated by ml/train_calmspace_ml.py - do not edit by hand\n")
        f.write("window.CALMSPACE_MODEL = " + json.dumps(model, separators=(",", ":")) + ";\n")
    print(f"\nSaved model files to {args.out}/")


if __name__ == "__main__":
    main()
