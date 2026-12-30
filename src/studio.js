/**
 * Simplified, stage-ready 3D Motivational Speech Studio controller.
 * Plays assets/workshop_speech.mp3 directly through the Web Audio FFT formant
 * analyzer with synced projector subtitles, transcript jumping, and calm cadence.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createModiBust } from './bust-builder.js';
import { AudioVisemeAnalyzer } from './lipsync.js';

const $ = (id) => document.getElementById(id);

// Timestamped transcript matching assets/workshop_speech.mp3 (0:00 – 0:52)
const SPEECH_CUES = [
  {
    start: 0.0,
    end: 7.0,
    text: "Namaste dosto! Welcome to the three days AI tool workshop.",
    emotion: "warm",
  },
  {
    start: 7.0,
    end: 21.0,
    text: "Over the last three days, we have shared ideas, solved problems, learned new things, and built amazing projects.",
    emotion: "proud",
  },
  {
    start: 21.0,
    end: 35.0,
    text: "A special thanks to our mentor, Sai Satish Dhamaraju, for guiding us and teaching us how to use AI tools effectively.",
    emotion: "warm",
  },
  {
    start: 35.0,
    end: 43.0,
    text: "Trust your preparation, support your teammates, and give your best.",
    emotion: "encouraging",
  },
  {
    start: 43.0,
    end: 49.0,
    text: "You have built it. Now it's time to show it.",
    emotion: "proud",
  },
  {
    start: 49.0,
    end: 60.0,
    text: "All the best, everyone!",
    emotion: "energetic",
  },
];

const EMOTION_BIAS = {
  neutral:     { smile: 0.08, brow: 0.0,  pitch: 0.0 },
  warm:        { smile: 0.34, brow: 0.16, pitch: 0.008 },
  proud:       { smile: 0.28, brow: 0.24, pitch: -0.02 },
  encouraging: { smile: 0.40, brow: 0.28, pitch: 0.012 },
  energetic:   { smile: 0.46, brow: 0.34, pitch: -0.012 },
};

const stage = $('stage');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 30);
const controls = new OrbitControls(camera, stage);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 1.65;
controls.maxDistance = 6.2;
controls.maxPolarAngle = Math.PI * 0.60;
controls.minPolarAngle = Math.PI * 0.34;
controls.minAzimuthAngle = -0.62;
controls.maxAzimuthAngle = 0.62;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
stage.appendChild(renderer.domElement);

const floorDisk = new THREE.Mesh(
  new THREE.CircleGeometry(1.55, 64),
  new THREE.MeshBasicMaterial({ color: 0x202733, transparent: true, opacity: 0.38 })
);
floorDisk.rotation.x = -Math.PI / 2;
floorDisk.position.set(0, -0.89, -0.05);
scene.add(floorDisk);

const ring = new THREE.Mesh(
  new THREE.RingGeometry(1.08, 1.12, 72),
  new THREE.MeshBasicMaterial({ color: 0xe58e49, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
);
ring.rotation.x = -Math.PI / 2;
ring.position.set(0, -0.88, -0.05);
scene.add(ring);

function resize() {
  const w = Math.max(1, stage.clientWidth);
  const h = Math.max(1, stage.clientHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
let resizeRaf = 0;
new ResizeObserver(() => {
  cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(resize);
}).observe(stage);
resize();

const CAMERA_VIEWS = {
  front:        { target: [-0.04, 0.05, 0.0],   pos: [0.0, 0.12, 4.15] },
  threeQuarter: { target: [-0.04, 0.05, 0.0],   pos: [1.18, 0.16, 3.85] },
  profile:      { target: [-0.08, 0.08, 0.0],   pos: [-1.45, 0.18, 3.65] },
  closeup:      { target: [-0.14, 0.26, 0.22],  pos: [-0.14, 0.26, 2.05] },
};

let camGoal = null;
function setView(name) {
  const v = CAMERA_VIEWS[name] || CAMERA_VIEWS.front;
  camGoal = { pos: new THREE.Vector3(...v.pos), target: new THREE.Vector3(...v.target) };
  document.querySelectorAll('#view-tabs button').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === name);
  });
}
controls.addEventListener('start', () => { camGoal = null; });
stage.addEventListener('dblclick', () => setView('front'));

const LIGHT_PRESETS = {
  studio: {
    key: 0xfff1dc, keyDir: [-0.28, 0.58, 0.85], fill: 0xf4eadb, rim: 0xffd7a3, ambient: 0.68,
    bg: 'radial-gradient(ellipse at 50% 38%, #36383d 0%, #1c1f26 58%, #0e1116 100%)',
  },
  warm: {
    key: 0xffdeb4, keyDir: [-0.45, 0.48, 0.86], fill: 0xe8d6c0, rim: 0xffa85c, ambient: 0.62,
    bg: 'radial-gradient(ellipse at 50% 42%, #3a2d24 0%, #1d1714 62%, #110d0b 100%)',
  },
  dramatic: {
    key: 0xfff0dd, keyDir: [-0.82, 0.35, 0.58], fill: 0x7b96bf, rim: 0xffb86b, ambient: 0.42,
    bg: 'radial-gradient(ellipse at 50% 40%, #232a36 0%, #0d1117 65%, #07090d 100%)',
  },
};

function applyLighting(name) {
  const p = LIGHT_PRESETS[name] || LIGHT_PRESETS.studio;
  if (bust) {
    bust.uniforms.uKeyColor.value.setHex(p.key);
    bust.uniforms.uKeyDir.value.set(...p.keyDir).normalize();
    bust.uniforms.uFillColor.value.setHex(p.fill);
    bust.uniforms.uRimColor.value.setHex(p.rim);
    bust.uniforms.uAmbient.value = p.ambient;
  }
  stage.style.background = p.bg;
  document.querySelectorAll('#light-tabs button').forEach((b) => {
    b.classList.toggle('active', b.dataset.light === name);
  });
}

function notice(msg, isError = false) {
  const el = $('notice');
  el.textContent = msg;
  el.classList.toggle('error', isError);
}

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

// State
let bust = null;
const analyzer = new AudioVisemeAnalyzer();
analyzer.gain = 1.6;
const audioEl = $('speech-audio');
const greetingEl = $('greeting-audio');
let isAudioReplaced = false;
let activeCueIndex = -1;
let activeEmotion = 'neutral';
let greetUntil = 0;
let smoothness = 15;
let blinkTimer = 3.2;
let blinkProgress = -1;
let seeking = false;

const state = {
  jaw: 0, upperLip: 0, lowerLip: 0, smile: 0.08, pucker: 0, funnel: 0,
  blinkL: 0, blinkR: 0, browUp: 0, breath: 0,
  headYaw: 0, headPitch: 0, headRoll: 0,
};
const manual = {
  jaw: 0, smile: 0.08, pucker: 0, browUp: 0,
  headYaw: 0, headPitch: 0, headRoll: 0,
};

// Build clickable transcript list
const transcriptBox = $('transcript-box');
const cueEls = SPEECH_CUES.map((cue, idx) => {
  const div = document.createElement('button');
  div.className = 'cue-item';
  div.innerHTML = `<span class="cue-time">${fmtTime(cue.start)}</span><span>${cue.text}</span>`;
  div.addEventListener('click', () => {
    audioEl.currentTime = cue.start;
    startPlayback();
  });
  transcriptBox.appendChild(div);
  return div;
});

function setSubtitle() {
  // On-screen subtitles removed as requested for an unobstructed view.
}

function updateCue(currentTime, playing) {
  if (isAudioReplaced) {
    activeEmotion = playing ? 'warm' : 'neutral';
    return;
  }
  const idx = playing ? SPEECH_CUES.findIndex((c) => currentTime >= c.start && currentTime < c.end) : -1;
  if (idx !== activeCueIndex) {
    activeCueIndex = idx;
    cueEls.forEach((el, i) => el.classList.toggle('active', i === idx));
    if (idx >= 0) {
      cueEls[idx].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      activeEmotion = SPEECH_CUES[idx].emotion || 'warm';
      if (activeEmotion === 'proud' || activeEmotion === 'warm') {
        greetUntil = performance.now() / 1000 + 1.0;
      }
    } else {
      activeEmotion = 'neutral';
    }
  }
}

function syncTransportUI(playing) {
  $('btn-play').disabled = playing;
  $('btn-pause').disabled = !playing;
  $('btn-stop').disabled = !playing && audioEl.currentTime < 0.05;
}

async function startPlayback() {
  greetingEl.pause();
  greetingEl.currentTime = 0;
  try {
    analyzer.attachAudioElement(audioEl);
    await audioEl.play();
    analyzer.activeMode = 'file';
    syncTransportUI(true);
    notice('Playing motivational speech with live FFT lip-sync.');
  } catch (err) {
    notice('Click Play Speech again to allow browser audio playback (' + err.message + ').', true);
  }
}

function pausePlayback() {
  audioEl.pause();
  analyzer.activeMode = null;
  syncTransportUI(false);
  notice('Paused.');
}

function stopPlayback() {
  greetingEl.pause();
  greetingEl.currentTime = 0;
  audioEl.pause();
  audioEl.currentTime = 0;
  analyzer.activeMode = null;
  updateCue(0, false);
  $('audio-seek').value = 0;
  $('time-current').textContent = '0:00';
  syncTransportUI(false);
  notice('Stopped.');
  if (voiceEnabled && !recognition) startRecognitionSafely();
}

// Wire audio events
audioEl.addEventListener('loadedmetadata', () => {
  if (Number.isFinite(audioEl.duration)) {
    $('audio-seek').max = audioEl.duration.toFixed(2);
    $('time-total').textContent = fmtTime(audioEl.duration);
  }
});
audioEl.addEventListener('play', () => {
  analyzer.attachAudioElement(audioEl);
  analyzer.activeMode = 'file';
  syncTransportUI(true);
});
audioEl.addEventListener('pause', () => {
  if (!audioEl.ended) analyzer.activeMode = null;
  syncTransportUI(false);
});
audioEl.addEventListener('ended', () => {
  analyzer.activeMode = null;
  updateCue(0, false);
  syncTransportUI(false);
  notice('Speech finished. Click Play Speech to replay.');
  if (voiceEnabled && !recognition) startRecognitionSafely();
});

// ---------------- Hands-Free Voice Trigger (Greeting + Auto-Speech) ----------------
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
let voiceEnabled = false;
let recognition = null;
let micPausedForPlayback = false;
let lastTriggerAt = 0;

function setVoiceUI(text, listening = false) {
  $('voice-status').innerHTML = text;
  $('btn-voice-listen').classList.toggle('listening', listening);
  $('btn-voice-listen').innerHTML = listening
    ? '<span>●</span> Listening… (Click to stop)'
    : '<span>🎤</span> Enable Voice Trigger';
}

async function sayGreetingReply() {
  // Pause speech recognition briefly so speaker output doesn't re-trigger the mic
  if (recognition) {
    micPausedForPlayback = true;
    try { recognition.stop(); } catch {}
  }
  audioEl.pause();
  audioEl.currentTime = 0;
  activeCueIndex = -1;
  activeEmotion = 'warm';
  greetUntil = performance.now() / 1000 + 1.4;
  setVoiceUI('Heard greeting → playing <strong>“Hi Sai Satish Dhamaraju”</strong>', true);
  notice('Voice greeting recognized → playing greeting audio!');

  try {
    greetingEl.volume = parseFloat($('audio-vol').value);
    greetingEl.currentTime = 0;
    analyzer.attachAudioElement(greetingEl);
    await greetingEl.play();
    analyzer.activeMode = 'file';
  } catch (err) {
    notice('Could not play greeting audio: ' + err.message, true);
    if (voiceEnabled) {
      micPausedForPlayback = false;
      startRecognitionSafely();
    }
  }
}

greetingEl.addEventListener('ended', () => {
  analyzer.activeMode = null;
  activeEmotion = 'neutral';
  if (voiceEnabled) {
    micPausedForPlayback = false;
    setVoiceUI('Ready — now say <strong>“give motivation speech”</strong> or <strong>“speech”</strong>.', true);
    startRecognitionSafely();
  }
});

function handleVoiceTranscript(raw) {
  const text = (raw || '').toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return;
  const nowMs = Date.now();
  if (nowMs - lastTriggerAt < 1200) return;

  // 1) Speech trigger: "give motivation speech", "motivational speech", "speech", etc.
  if (/\b(give\s+(a\s+|the\s+)?motivat\w*\s+speech|motivat\w*\s+speech|start\s+(the\s+)?speech|play\s+(the\s+)?speech|speech)\b/.test(text)) {
    lastTriggerAt = nowMs;
    if (recognition) {
      micPausedForPlayback = true;
      try { recognition.stop(); } catch {}
    }
    setVoiceUI(`Heard <strong>“${raw.trim()}”</strong> → starting workshop speech!`, true);
    setView('front');
    startPlayback();
    return;
  }

  // 2) Greeting trigger: "hi", "hi modi", "hi narendra modi", "hello modi"
  if (/^(hi|hello|hey|namaste)(\s+(narendra\s+)?modi)?$/.test(text) || /\b(hi|hello|hey|namaste)\s+(narendra\s+)?modi\b/.test(text)) {
    lastTriggerAt = nowMs;
    sayGreetingReply();
    return;
  }

  setVoiceUI(`Heard: “${raw.trim()}” · Say <strong>“Hi Modi”</strong> or <strong>“Speech”</strong>`, true);
}

function startRecognitionSafely() {
  if (!SpeechRec || !voiceEnabled || micPausedForPlayback || recognition) return;
  try {
    recognition = new SpeechRec();
    recognition.lang = 'en-IN';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (ev) => {
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const transcript = res[0]?.transcript || '';
        if (res.isFinal) {
          handleVoiceTranscript(transcript);
        } else {
          const norm = transcript.toLowerCase().trim();
          if (/\b(hi narendra modi|hi modi|hello modi|give motivation speech|motivational speech)\b/.test(norm)) {
            handleVoiceTranscript(transcript);
          }
        }
      }
    };
    recognition.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        voiceEnabled = false;
        setVoiceUI('Microphone permission blocked. Allow mic access in browser settings.', false);
        notice('Microphone access denied for voice triggers.', true);
      }
    };
    recognition.onend = () => {
      recognition = null;
      if (voiceEnabled && !micPausedForPlayback && audioEl.paused && greetingEl.paused) {
        setTimeout(startRecognitionSafely, 250);
      }
    };
    recognition.start();
  } catch (err) {
    recognition = null;
    notice('Voice recognition error: ' + err.message, true);
  }
}

$('btn-voice-listen').addEventListener('click', () => {
  if (!SpeechRec) {
    return notice('Voice recognition requires Chrome or Edge on desktop.', true);
  }
  voiceEnabled = !voiceEnabled;
  if (voiceEnabled) {
    micPausedForPlayback = false;
    setVoiceUI('Listening for <strong>“Hi Modi”</strong> or <strong>“Speech”</strong>…', true);
    notice('Voice trigger active — speak into your microphone.');
    startRecognitionSafely();
  } else {
    micPausedForPlayback = false;
    if (recognition) {
      try { recognition.stop(); } catch {}
      recognition = null;
    }
    setVoiceUI('Say <strong>“Hi Modi”</strong> → replies “Hi Sai Satish Dhamaraju!” · Say <strong>“Speech”</strong> → starts workshop audio.', false);
    notice('Voice trigger turned off.');
  }
});

$('btn-play').addEventListener('click', startPlayback);
$('btn-pause').addEventListener('click', pausePlayback);
$('btn-stop').addEventListener('click', stopPlayback);

$('audio-seek').addEventListener('input', (e) => {
  seeking = true;
  $('time-current').textContent = fmtTime(parseFloat(e.target.value));
});
$('audio-seek').addEventListener('change', (e) => {
  audioEl.currentTime = parseFloat(e.target.value);
  seeking = false;
});

$('audio-vol').addEventListener('input', (e) => {
  const v = parseFloat(e.target.value);
  audioEl.volume = v;
  greetingEl.volume = v;
  $('audio-vol-val').textContent = Math.round(v * 100) + '%';
});

$('audio-replace').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  stopPlayback();
  audioEl.src = URL.createObjectURL(file);
  isAudioReplaced = true;
  transcriptBox.style.opacity = '0.45';
  notice(`Loaded custom audio: ${file.name}. Click Play Speech.`);
});

// UI controls
document.querySelectorAll('#view-tabs button').forEach((b) => {
  b.addEventListener('click', () => setView(b.dataset.view));
});
document.querySelectorAll('#light-tabs button').forEach((b) => {
  b.addEventListener('click', () => applyLighting(b.dataset.light));
});

function toggleStageMode() {
  document.body.classList.toggle('stage-fullscreen');
  setTimeout(resize, 60);
}
$('btn-stage-mode').addEventListener('click', toggleStageMode);

window.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
  if (e.key.toLowerCase() === 'f') toggleStageMode();
  if (e.code === 'Space') {
    e.preventDefault();
    if (audioEl.paused) startPlayback();
    else pausePlayback();
  }
});

// Quick expression presets
function setManualSliders(values) {
  for (const [k, v] of Object.entries(values)) {
    if (k in manual) {
      manual[k] = v;
      const el = document.querySelector(`input[data-ctrl="${k}"]`);
      if (el) {
        el.value = v;
        const out = el.parentElement.querySelector('output');
        if (out) out.textContent = v.toFixed(2);
      }
    }
  }
}

document.querySelectorAll('[data-expr]').forEach((b) => {
  b.addEventListener('click', () => {
    const n = b.dataset.expr;
    if (n === 'neutral') setManualSliders({ jaw: 0, smile: 0.06, pucker: 0, browUp: 0, headYaw: 0, headPitch: 0 });
    if (n === 'smile') setManualSliders({ jaw: 0.14, smile: 0.88, pucker: 0, browUp: 0.25, headYaw: 0, headPitch: -0.02 });
    if (n === 'talk') setManualSliders({ jaw: 0.56, smile: 0.22, pucker: 0.15, browUp: 0.35, headYaw: 0, headPitch: 0.03 });
    if (n === 'serious') setManualSliders({ jaw: 0, smile: 0.0, pucker: 0.08, browUp: 0.0, headYaw: -0.04, headPitch: 0.04 });
    if (n === 'greet') greetUntil = performance.now() / 1000 + 1.8;
    notice(`Expression: ${n}`);
  });
});
$('btn-blink').addEventListener('click', () => { blinkProgress = 0; });

document.querySelectorAll('input[data-ctrl]').forEach((input) => {
  const out = input.parentElement.querySelector('output');
  input.addEventListener('input', () => {
    const val = parseFloat(input.value);
    manual[input.dataset.ctrl] = val;
    if (out) out.textContent = val.toFixed(2);
  });
});

$('opt-gain').addEventListener('input', (e) => {
  analyzer.gain = parseFloat(e.target.value);
  e.target.parentElement.querySelector('output').textContent = analyzer.gain.toFixed(1);
});
$('opt-warmth').addEventListener('input', (e) => {
  const v = parseFloat(e.target.value);
  e.target.parentElement.querySelector('output').textContent = v.toFixed(2);
  if (bust) bust.uniforms.uWarmth.value = v;
});
$('opt-smooth').addEventListener('input', (e) => {
  smoothness = parseInt(e.target.value, 10);
  e.target.parentElement.querySelector('output').textContent = smoothness;
});
$('opt-glasses').addEventListener('change', (e) => bust?.setGlassesVisible(e.target.checked));
$('opt-wire').addEventListener('change', (e) => bust?.setWireframe(e.target.checked));

// Waveform canvas
const waveCanvas = $('waveform');
const waveCtx = waveCanvas.getContext('2d');
function drawWaveform(timeData, speaking) {
  const w = waveCanvas.width;
  const h = waveCanvas.height;
  waveCtx.clearRect(0, 0, w, h);

  waveCtx.strokeStyle = 'rgba(255,255,255,0.08)';
  waveCtx.beginPath();
  waveCtx.moveTo(0, h / 2);
  waveCtx.lineTo(w, h / 2);
  waveCtx.stroke();

  waveCtx.lineWidth = 2;
  waveCtx.strokeStyle = speaking ? '#e58e49' : '#5f6f82';
  waveCtx.beginPath();

  if (timeData) {
    for (let i = 0; i < timeData.length; i += 4) {
      const x = (i / (timeData.length - 1)) * w;
      const y = ((timeData[i] - 128) / 128) * (h * 0.44) + h / 2;
      if (i === 0) waveCtx.moveTo(x, y);
      else waveCtx.lineTo(x, y);
    }
  } else {
    waveCtx.moveTo(0, h / 2);
    waveCtx.lineTo(w, h / 2);
  }
  waveCtx.stroke();
}

// Animation loop (delta-time exponential damping)
let lastTime = performance.now() / 1000;
let fpsAcc = 0;
let fpsFrames = 0;
let fpsTimer = 0;

function damp(current, target, speed, dt) {
  return current + (target - current) * (1 - Math.exp(-speed * dt));
}

function animate() {
  requestAnimationFrame(animate);
  const now = performance.now() / 1000;
  const dt = Math.min(0.08, Math.max(0.001, now - lastTime));
  lastTime = now;

  fpsAcc += dt;
  fpsFrames++;
  fpsTimer += dt;
  if (fpsTimer > 0.45) {
    $('fps-badge').textContent = `${Math.round(fpsFrames / fpsAcc)} FPS`;
    fpsAcc = 0;
    fpsFrames = 0;
    fpsTimer = 0;
  }

  if (camGoal) {
    const k = 1 - Math.exp(-7.5 * dt);
    camera.position.lerp(camGoal.pos, k);
    controls.target.lerp(camGoal.target, k);
    if (camera.position.distanceTo(camGoal.pos) < 0.015) camGoal = null;
  }
  controls.update();

  const playing = !audioEl.paused && !audioEl.ended;
  const greetingPlaying = !greetingEl.paused && !greetingEl.ended;
  if (playing && !seeking) {
    $('audio-seek').value = audioEl.currentTime;
    $('time-current').textContent = fmtTime(audioEl.currentTime);
  }
  updateCue(audioEl.currentTime, playing);

  const activeRun = playing || greetingPlaying;
  const speech = analyzer.sample();
  const isSpeaking = activeRun && speech.energy > 0.05;
  const idleOn = $('opt-idle').checked;
  const speechBrows = $('opt-speech-brows').checked;

  // Natural relaxed auto-blinks
  if (idleOn && blinkProgress < 0) {
    blinkTimer -= dt;
    if (blinkTimer <= 0) {
      blinkProgress = 0;
      blinkTimer = 3.2 + Math.random() * 2.6;
    }
  }
  let blinkVal = 0;
  if (blinkProgress >= 0) {
    blinkProgress += dt / 0.24;
    blinkVal = blinkProgress <= 1.0 ? Math.pow(Math.sin(blinkProgress * Math.PI), 0.85) : 0;
    if (blinkProgress >= 1.0) blinkProgress = -1;
  }

  const emo = activeRun ? (EMOTION_BIAS[activeEmotion] || EMOTION_BIAS.warm) : EMOTION_BIAS.neutral;
  const tJaw = activeRun ? Math.max(manual.jaw, speech.target.jaw) : manual.jaw;
  const tUpper = activeRun ? speech.target.upperLip : 0;
  const tLower = activeRun ? speech.target.lowerLip : 0;
  const tSmile = activeRun ? Math.max(manual.smile, speech.target.smile, emo.smile) : manual.smile;
  const tPucker = activeRun ? Math.max(manual.pucker, speech.target.pucker) : manual.pucker;
  const tFunnel = activeRun ? speech.target.funnel : 0;
  const tBrow = manual.browUp + (isSpeaking && speechBrows ? Math.max(emo.brow, speech.energy * 0.42) * (0.65 + 0.35 * Math.sin(now * 3.0)) : 0);

  const breath = idleOn ? 0.5 + 0.5 * Math.sin(now * 1.45) : 0;
  let tYaw = manual.headYaw;
  let tPitch = manual.headPitch + emo.pitch;
  let tRoll = manual.headRoll;

  if (idleOn) {
    tYaw += Math.sin(now * 0.46) * 0.020;
    tPitch += Math.sin(now * 0.68) * 0.011;
    tRoll += Math.sin(now * 0.34) * 0.008;
  }
  if (isSpeaking) {
    tPitch += Math.sin(now * 3.2) * speech.energy * 0.030;
    tYaw += Math.sin(now * 1.5) * speech.energy * 0.026;
    tRoll += Math.cos(now * 2.0) * speech.energy * 0.016;
  }
  if (now < greetUntil) {
    const p = 1.0 - (greetUntil - now) / 1.8;
    tPitch += Math.sin(p * Math.PI) * 0.12;
  }

  const lipSpeed = Math.max(12, smoothness * 1.55);
  const headSpeed = Math.max(4, smoothness * 0.46);

  state.jaw = damp(state.jaw, tJaw, lipSpeed, dt);
  state.upperLip = damp(state.upperLip, tUpper, lipSpeed, dt);
  state.lowerLip = damp(state.lowerLip, tLower, lipSpeed, dt);
  state.smile = damp(state.smile, tSmile, lipSpeed * 0.75, dt);
  state.pucker = damp(state.pucker, tPucker, lipSpeed, dt);
  state.funnel = damp(state.funnel, tFunnel, lipSpeed, dt);
  state.blinkL = damp(state.blinkL, blinkVal, 28, dt);
  state.blinkR = damp(state.blinkR, blinkVal, 28, dt);
  state.browUp = damp(state.browUp, Math.min(1, tBrow), headSpeed * 1.4, dt);
  state.breath = damp(state.breath, breath, 3.5, dt);
  state.headYaw = damp(state.headYaw, tYaw, headSpeed, dt);
  state.headPitch = damp(state.headPitch, tPitch, headSpeed, dt);
  state.headRoll = damp(state.headRoll, tRoll, headSpeed, dt);

  if (bust) {
    const u = bust.uniforms;
    u.uJawOpen.value = state.jaw;
    u.uUpperLipUp.value = state.upperLip;
    u.uLowerLipDown.value = state.lowerLip;
    u.uSmile.value = state.smile;
    u.uPucker.value = state.pucker;
    u.uFunnel.value = state.funnel;
    u.uBlinkL.value = state.blinkL;
    u.uBlinkR.value = state.blinkR;
    u.uBrowUp.value = state.browUp;
    u.uBreath.value = state.breath;
    bust.setHeadPose(state.headYaw, state.headPitch, state.headRoll);
  }

  $('speech-dot').classList.toggle('speaking', isSpeaking);
  $('mode-label').textContent = playing
    ? 'Speaking · Workshop Audio'
    : greetingPlaying
      ? 'Replying · Greeting Audio'
      : voiceEnabled && !micPausedForPlayback
        ? 'Listening · Voice Trigger On'
        : 'Ready · Idle Breathing';
  $('viseme-badge').textContent = activeRun ? speech.viseme : 'REST';
  $('hud-jaw').style.width = `${Math.round(state.jaw * 100)}%`;
  $('hud-smile').style.width = `${Math.round(state.smile * 100)}%`;
  $('hud-round').style.width = `${Math.round(state.pucker * 100)}%`;
  $('hud-blink').style.width = `${Math.round(state.blinkL * 100)}%`;

  drawWaveform(speech.timeData, isSpeaking);
  renderer.render(scene, camera);
}

// Load bust
createModiBust()
  .then((result) => {
    bust = result;
    scene.add(bust.root);
    $('vert-count').textContent = bust.vertexCount.toLocaleString();
    $('loading-overlay').style.display = 'none';
    $('status-chip').querySelector('span').textContent = 'Live · Audio Ready';
    applyLighting('studio');
    camera.position.set(...CAMERA_VIEWS.front.pos);
    controls.target.set(...CAMERA_VIEWS.front.target);
    controls.update();
    animate();
  })
  .catch((err) => {
    $('loading-overlay').innerHTML = `<p style="color:#ff9b9b">Failed to load 3D bust: ${err.message}</p>`;
    $('status-chip').querySelector('span').textContent = 'Load Error';
  });
