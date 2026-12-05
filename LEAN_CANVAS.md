# 💼 CalmSpace · Lean Canvas

> One-page business model for CalmSpace, an IoT and AI-based smart sensory room for children with ASD Level 2.
> Items marked *(proposed)* are plans for after the ITT569 prototype and have not been tested yet.

| | |
|---|---|
| **1. Problem** | • Some autistic children have sensory over-responsivity (SOR), so everyday noise or bright light can overwhelm them.<br>• Children with few or no words find it hard to say they are uncomfortable, so caregivers get little warning before a meltdown.<br>• Multisensory rooms are found mainly in clinics and schools and are operated by hand, not in the child's own home.<br><br>**Existing alternatives:** therapy-centre Snoezelen rooms, wearable anxiety alerts (e.g. Reveal), and parents checking on the child manually. |
| **2. Customer segments** | • **Primary:** parents and caregivers of children aged 6 to 12 with ASD Level 2 in Malaysia.<br>• **Early adopters:** families who already use sensory strategies at home, often on the advice of an occupational therapist.<br>• **Secondary:** special-education classrooms and therapy centres that want an automatic, low-cost sensory corner. |
| **3. Unique value proposition** | **"A bedroom that calms itself."** CalmSpace notices rising sensory stress and gently dims the room before a meltdown, while keeping the parent informed.<br><br>**High-level concept:** a smoke detector for sensory overload. |
| **4. Solution** | • Room sensors (sound, light, temperature) plus a wired wristband (heart rate, GSR).<br>• A Random Forest model that predicts calm, at-risk or overload early.<br>• Automatic, gradual responses: warm dim LEDs, fan, and a door light for the family, plus a picture "I need calm" button that works offline.<br>• A Telegram alert with a snapshot after 2 minutes, a live camera that is never recorded, and a weekly report. |
| **5. Channels** | • Occupational therapists and special-education teachers who recommend home sensory strategies.<br>• Autism parent support groups and communities.<br>• YouTube demo video and the live 3D demo (this repository).<br>• University and engineering showcases. *(proposed)* |
| **6. Revenue streams** *(proposed)* | • One-off sale of a ready-to-install kit.<br>• Installation and setup service for families who are not technical.<br>• Optional add-on: a monthly report that the parent can choose to share with the child's therapist. |
| **7. Cost structure** | • Hardware of about **RM 200–280 per kit** (ESP32, sensors, LED strip, ESP32-CAM, fan, button).<br>• A child-safe enclosure and a soft wristband. *(proposed)*<br>• Development, testing with families and therapists, and customer support. |
| **8. Key metrics** | • **Overload recall** of the model (target set in the objectives: accuracy ≥ 85% with high overload recall).<br>• Weekly minutes spent at-risk or overloaded, which should fall over time.<br>• The share of alerts that parents confirm as real (fewer false alarms).<br>• Calm-button response under 1 second, and parent satisfaction. |
| **9. Unfair advantage** | • The only system we reviewed that **combines room and body sensing with automatic action in the child's own home**.<br>• **Privacy-first:** no audio is stored, the camera is never recorded, and all data stays on the home network.<br>• Low-cost, open-source ESP32 design that suits Malaysian households. |

## Why now
In Malaysia, the prevalence of autism among school-age children rose from 6.34 to 9.29 per 1,000 children between 2018 and 2022 (Shair et al., 2024). Most of these children spend much of their time at home, where the family provides daily support.

*See the full report for references. The comparison with existing systems is in Section 2.2.*
