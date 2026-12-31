# 🎆 PAPUTOK CAM: Buwaya Edition (2027)

Made by **Jayrold Barreto**

An interactive, **zero-backend, Android Camera–style** virtual *paputok* web app built for the **CLAUDE PRO GIVEAWAY: Online Paputok Edition**.

## Highlights
- **Android-style Live Camera:** Opens rear/front camera (`getUserMedia`), supports instant flip & selfie mirroring, tap-to-place focus reticle, shutter flash, and one-tap **PNG snapshot capture**.
- **Automatic Night Street Fallback:** If no webcam is available or camera access is denied, renders a stylized Philippine New Year barangay night scene automatically.
- **Gyroscope 3D World-Anchoring (`🧭 AR`):** Uses `DeviceOrientationEvent` so placed paputok, smoke, and meme cards stay anchored in space as you tilt/pan your phone.
- **6 Political & Dev-Meme Virtual Paputok:**
  1. `BUWAYA BUSTER 5000` — *Confidential Fund Whistle Bomb*
  2. `PORK BARREL PLAP-LA` — *Budget Insertion Roman Candle*
  3. `JUDAS BELT: DYNASTY` — *Sinturon ng Political Dynasty*
  4. `SUPER LOLO: FLOOD CONTROL` — *Ghost Project Fountain*
  5. `KWITIS NG BAYAN` — *Lipad Presyo Rocket*
  6. `SUPER MANOY.JS` — *Giveaway Dev Special*
- **3 Camera Modes:** `PAPUTOK` • `BUWAYA AR` (blast peeking crocs!) • `PACMAN CAM` (front-cam *"HAPPY NEW YEAR EVERYONE!"* fireworks mode).
- **Talking Meme Pop-Ups + Custom Meme Studio (`🎭`):** Every paputok pops with a comic meme sticker + punchline caption + voice/audio line. Upload custom images/MP3s live or drop them into `assets/memes/`.

## Deploy to GitHub Pages (3 Steps)
1. Push this folder (`e:\Personal\CODE\online-paputok`) to a public GitHub repository (e.g. `online-paputok`).
2. Go to **Repository Settings → Pages → Source: Deploy from a branch** → select `main` and `/ (root)` → **Save**.
3. Open your live HTTPS URL: `https://<your-username>.github.io/online-paputok/` (HTTPS is required on mobile for camera access!).

## Desktop Shortcuts
- `Space` — Ignite selected paputok (or launch Pacman finale)
- `F` — Flip front / back camera
- `M` — Mute / unmute audio
- `1–6` — Switch paputok
