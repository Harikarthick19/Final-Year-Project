# LogiCore Voice Connect — Mobile Call & Pickup Verification Setup Guide (MacBook Pro M2 + Mobile Phone)

This guide explains how to pair your **actual mobile phone** with the **LogiCore admin dashboard running on your MacBook Pro M2**, receive a real incoming verification call alert with synthesized audio and keypad input, complete 6-digit pickup verification, and share live GPS location.

---

## Single-Command Local Development Startup (Recommended)

From the project root on your MacBook Pro M2:

```bash
npm run dev:mobile
```

What this single command automatically performs:
1. Runs `alembic -c backend/alembic.ini upgrade head` and verifies demo seed records.
2. Detects your MacBook's active Wi-Fi LAN IP address (for example `192.168.x.x`).
3. Generates a local multi-SAN TLS certificate (using `mkcert` if installed, or `openssl` into `.certs/`).
4. Starts the **FastAPI + WebSocket backend** (`0.0.0.0:8000`).
5. Starts the **Next.js frontend** (`0.0.0.0:3000`).
6. Starts the **single-origin HTTPS/WSS reverse proxy** (`0.0.0.0:3443`) so Service Workers, Web Push notifications, and Mobile GPS work cleanly over HTTPS.

---

## Step-by-Step Setup & First Live Mobile Call

### 1. Start the Backend & Frontend
- **Single command (recommended):** `npm run dev:mobile`
- **Or two separate terminals (HTTP only):**
  - Terminal 1 (Backend):
    ```bash
    .venv/bin/python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
    ```
  - Terminal 2 (Frontend):
    ```bash
    npx next dev --hostname 0.0.0.0 --port 3000
    ```

### 2. Connect MacBook and Phone to the Same Wi-Fi
- Ensure your MacBook Pro M2 and iPhone/Android phone are on the same local Wi-Fi network (disable AP/Client isolation if on public campus Wi-Fi, or use a personal phone hotspot connected to your MacBook).
- Check your MacBook Wi-Fi IP anytime:
  ```bash
  ipconfig getifaddr en0
  ```

### 3. Open the Admin Dashboard on Your MacBook
Open either:
- `http://localhost:3000/admin/drivers`
- or `https://localhost:3443/admin/drivers`

### 4. Configure Trusted HTTPS (Required on Phones for GPS, Service Workers & Web Push)
Browsers allow Geolocation and Service Workers only over **HTTPS** when connecting to a LAN IP like `https://192.168.x.x:3443`.
- **Option A — Built-in Local HTTPS Proxy (Zero external tools):**
  `npm run dev:mobile` starts `https://<YOUR_LAN_IP>:3443`.
  When you scan the pairing QR code on your phone, Safari/Chrome will warn about the local development certificate — tap **Show Details / Advanced -> Visit This Website / Proceed** once to trust it for the session.
- **Option B — Fully Trusted Local CA (`mkcert`, optional):**
  ```bash
  brew install mkcert
  mkcert -install
  ```
  Re-run `npm run dev:mobile`. Share `mkcert -CAROOT` rootCA certificate to iPhone/Android if you want green-lock HTTPS with zero browser prompts.
- **Option C — Free Public HTTPS Tunnel (optional, e.g., campus Wi-Fi blocks LAN):**
  ```bash
  cloudflared tunnel --url http://localhost:3000
  ```
  Paste the printed `https://*.trycloudflare.com` URL into the **Mobile Accessible Origin** box in the **Pair Driver Device** modal on MacBook before clicking **Generate Pairing QR Code**.

### 5. Generate & Scan the Pairing QR Code
1. On MacBook, go to **Fleet (`/admin/drivers`)** (or any **Shipment Details** page).
2. Click **Connect Device** on the driver you want to test.
3. Click **Generate Pairing QR Code**.
4. Confirm the generated URL uses your LAN IP (`https://192.168.x.x:3443/driver/connect/...` — never `localhost`).
5. Point your mobile phone's camera at the QR code and open the link. (You can also open `https://<LAN_IP>:3443/driver/connect` and type the 6-digit single-use pairing code.)

### 6. Pair & Enable Sound (Required by Mobile Browsers)
1. On your phone, choose your preferred voice language (English, Tamil, Hindi, Telugu, Malayalam, or Kannada).
2. Tap **Connect Device & Enable Incoming Calls** (this user gesture unlocks mobile Web Audio & SpeechSynthesis).
3. Tap **Test Ringtone** to verify audible ringing + vibration on your mobile phone.
4. On MacBook, verify the driver's badge immediately updates to **`🟢 Connected`**.

### 7. Enable Notifications (PWA / Web Push)
- **Android (Chrome):** Tap **Enable Notifications** and accept browser permission. Optionally tap Chrome menu → **Install App**.
- **iPhone (Safari iOS 16.4+):** Tap **Share → Add to Home Screen**, open **LogiCore** from the Home Screen icon, then tap **Enable Notifications** and **Enable Sound**.
> **Honest Technical Note:** Mobile operating systems do not allow web apps to ring continuously like cellular/SIM calls while the phone is locked or closed. Keeping the LogiCore Voice Connect screen open gives full audible ringing; when backgrounded/locked (over HTTPS), LogiCore attempts a Web Push alert that opens the active call on tap.

### 8. Initiate the Real Mobile Browser Call from MacBook
1. On MacBook, open any assigned shipment (`/admin/shipments/[id]`), **Verification (`/admin/voice-verification`)**, or click **Initiate Driver Call** next to the `🟢 Connected` driver on `/admin/drivers`.
2. Within ~1 second, your mobile phone displays the full-screen **Incoming Shipment Verification Call** screen and plays the procedural electronic ringtone.

### 9. Answer, Listen, Press Keypad & Enter 6-Digit Pickup Code
1. Tap the green **Answer** button (or **Silent Verification** for no-audio text+keypad mode).
2. Listen to the SpeechSynthesis voice in the selected language.
3. Tap **`1`** on the mobile keypad to accept the shipment (`2` declines, `3` repeats, `4` switches language, `5` requests supervisor assistance).
4. Look at the **Warehouse Demonstration Pickup Verification Code** shown on your **MacBook** modal (the code is never auto-revealed on the phone).
5. Enter that 6-digit code using the phone keypad and tap **Verify Pickup Code** (or `#`).
6. Confirm both your phone and MacBook update immediately to **Verified**.

### 10. Confirm Physical Pickup & Start Live GPS Tracking
1. On your phone, tap **Confirm Pickup** (separate physical cargo confirmation).
2. Tap **Allow Location Sharing & Start Trip** and grant browser location permission.
3. Real coordinates immediately stream to the MacBook backend and update `/admin/live-tracking` and the shipment map.

---

## Troubleshooting

- **Phone cannot open the QR link:**
  - Confirm MacBook firewall isn't blocking incoming ports `3443` / `3000` / `8000` (`System Settings -> Network -> Firewall`), or allow Node/Python when prompted.
  - Ensure MacBook and phone are on the same Wi-Fi (or use `cloudflared` tunnel).
- **No sound plays when call arrives:**
  - Mobile browsers block autoplay audio until you tap **Enable Sound** or **Test Ringtone** inside the active tab. Also turn off silent/ringer mute switch on iPhone.
- **Selected language voice missing on phone:**
  - Web SpeechSynthesis relies on voices installed on your OS (Android Google TTS / iOS Spoken Content). If a regional voice (e.g., `ta-IN`) is absent, LogiCore shows the translated script on screen and lets you pick an installed voice or complete silently.
- **GPS / Notifications disabled warning on phone:**
  - Ensure you opened the **`https://<LAN_IP>:3443/...`** URL rather than `http://<LAN_IP>:3000/...`.
