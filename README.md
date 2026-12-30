# Narendra Modi · 3D Motivational Speech Studio

A standalone, zero-Blender, zero-LFS local 3D bust and real-time FFT lip-sync studio built from the front + left-profile orthographic turnaround, prepared for the **3-Day AI Tool Workshop Finale** (Mentor: **Sai Satish Dhamaraju**).

## Features
- **Dual-View 3D Bust (`src/bust-builder.js`)**: Seamless front/side GLSL projection built from `assets/front.png`, `assets/side.png`, and `assets/contours.json` (`14,578` vertices) with realistic recessed teeth, deep oral cavity shadow, rounded `O`/`U` vowel shapes, subtle rimless glasses glints, relaxed auto-blinks, brow motion, and breathing.
- **Bundled Audio & Real-Time FFT Lip-Sync (`src/lipsync.js`, `src/studio.js`)**:
  - `assets/workshop_speech.mp3` — 52-second motivational speech with clickable timestamped transcript (`0:00` → `0:49`) and HTTP Byte-Range seeking.
  - `assets/greeting_sai.mp3` — greeting reply (*"Hi Sai Satish Dhamaraju"*) triggered hands-free via microphone.
  - Both audio clips run through the shared Web Audio FFT formant-band analyzer (no on-screen subtitles for an unobstructed view).
- **Hands-Free Voice Triggers (Chrome / Edge)**:
  - Click **Enable Voice Trigger** once and allow mic access.
  - Say **`"hi"`**, **`"hi modi"`**, **`"hi narendra modi"`**, **`"hello modi"`**, or **`"namaste modi"`** → plays `greeting_sai.mp3` with lip-sync, pauses mic during playback, then resumes listening automatically.
  - Say **`"give motivation speech"`**, **`"motivational speech"`**, or **`"speech"`** → switches to Front view and automatically plays `workshop_speech.mp3`.
- **Stage Controls**: Press **`Space`** to play/pause, **`F`** for fullscreen **Stage Mode**, drag to orbit, scroll to zoom, and double-click to reset view.

## Live Demo
- **GitHub Pages:** https://manivardhan197.github.io/modi-motion-studio/

## Run Locally

```powershell
cd modi-motion-studio
node server.js
```

Open **http://127.0.0.1:8080** in Chrome or Edge. (Or run `Start Studio.ps1` on Windows. Three.js is vendored in `vendor/three/`, so `npm install` is optional!)

## Project Structure
```text
modi-motion-studio/
├── index.html                  # Clean stage UI & audio elements
├── style.css                   # Responsive dark studio styling
├── server.js                   # Zero-dependency Node server with HTTP Range seeking
├── Start Studio.ps1            # Windows one-click launcher
├── package.json                # Three.js dependency
├── assets/
│   ├── front.png               # Front orthographic view
│   ├── side.png                # Left profile orthographic view
│   ├── reference_turnaround.jpg # Original combined reference image
│   ├── contours.json           # Measured front/side silhouette contours
│   ├── workshop_speech.mp3     # 52 s motivational speech audio
│   └── greeting_sai.mp3        # Greeting reply audio ("Hi Sai Satish Dhamaraju")
└── src/
    ├── bust-builder.js         # Procedural 3D bust geometry & GLSL shaders
    ├── lipsync.js              # Web Audio FFT formant analyzer + WeakMap multi-audio routing
    ├── studio.js               # Main controller, transport, transcript seek & voice triggers
    └── hackathon-ai.js         # Kept as optional backup script/Q&A module
```

## Notes
- `node_modules/` is excluded from the ZIP/Git repo — run `npm install` once after unzipping.
- If deploying to static hosting (GitHub Pages / Netlify / Vercel), update the `importmap` in `index.html` from `/node_modules/three/...` to a CDN URL (such as `https://unpkg.com/three@0.180.0/...`) or copy `three/build` + `three/examples/jsm` into a `vendor/` folder, and use relative paths (`./assets/...`, `./src/...`).
- Keep the educational attribution footer visible when presenting publicly.
