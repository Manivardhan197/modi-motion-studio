/**
 * Real-time multi-source lip-sync engine:
 *  1) Web Audio FFT formant-band analyzer (audio files, live mic, synth test)
 *  2) English & Hindi text-to-viseme scheduler synced to Web Speech API
 */

export const VISEMES = {
  REST: { jaw: 0.0,  upperLip: 0.0,  lowerLip: 0.0,  smile: 0.08, pucker: 0.0,  funnel: 0.0 },
  AA:   { jaw: 0.88, upperLip: 0.35, lowerLip: 0.55, smile: 0.14, pucker: 0.0,  funnel: 0.10 },
  E:    { jaw: 0.42, upperLip: 0.32, lowerLip: 0.30, smile: 0.58, pucker: 0.0,  funnel: 0.0 },
  I:    { jaw: 0.24, upperLip: 0.22, lowerLip: 0.18, smile: 0.68, pucker: 0.0,  funnel: 0.0 },
  O:    { jaw: 0.56, upperLip: 0.14, lowerLip: 0.22, smile: 0.0,  pucker: 0.92, funnel: 0.72 },
  U:    { jaw: 0.28, upperLip: 0.10, lowerLip: 0.14, smile: 0.0,  pucker: 0.98, funnel: 0.78 },
  MBP:  { jaw: 0.04, upperLip: 0.0,  lowerLip: 0.0,  smile: 0.04, pucker: 0.28, funnel: 0.0 },
  FV:   { jaw: 0.18, upperLip: 0.28, lowerLip: 0.05, smile: 0.18, pucker: 0.12, funnel: 0.18 },
  SZ:   { jaw: 0.22, upperLip: 0.26, lowerLip: 0.24, smile: 0.42, pucker: 0.0,  funnel: 0.0 },
};

/**
 * Classifies an audio FFT spectrum into smooth viseme weights + energy.
 */
export class AudioVisemeAnalyzer {
  constructor() {
    this.ctx = null;
    this.analyser = null;
    this.freqData = null;
    this.timeData = null;
    this.source = null;
    this.mediaElSources = new WeakMap();
    this.micStream = null;
    this.activeMode = null; // 'file' | 'mic' | 'synth' | null
    this.gain = 1.4;
    this.synthTimers = [];
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.52;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
      this.timeData = new Uint8Array(this.analyser.fftSize);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  attachAudioElement(audioEl) {
    this.ensureContext();
    if (!this.mediaElSources.has(audioEl)) {
      const node = this.ctx.createMediaElementSource(audioEl);
      node.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.mediaElSources.set(audioEl, node);
    }
    this.activeMode = 'file';
  }

  async startMic() {
    this.stop();
    this.ensureContext();
    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false,
    });
    this.source = this.ctx.createMediaStreamSource(this.micStream);
    // Connect mic ONLY to analyser (no speaker feedback loop!)
    this.source.connect(this.analyser);
    this.activeMode = 'mic';
  }

  /**
   * Plays a short local formant-synthesized speech-like phrase through Web Audio
   * so users can test the real FFT lip-sync analyzer with zero uploaded files.
   */
  runSynthDemo(onEnded) {
    this.stop();
    this.ensureContext();
    this.activeMode = 'synth';
    const master = this.ctx.createGain();
    master.gain.value = 0.25;
    master.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    // Formant syllables roughly mimicking "Na-ma-ste! Mi-tron, Jai Hind!"
    const syllables = [
      { f1: 720, f2: 1200, dur: 0.20, pitch: 128 }, // na
      { f1: 760, f2: 1320, dur: 0.22, pitch: 134 }, // ma
      { f1: 420, f2: 2150, dur: 0.26, pitch: 142 }, // ste
      { f1: 0,   f2: 0,    dur: 0.14, pitch: 0   }, // pause
      { f1: 310, f2: 2280, dur: 0.18, pitch: 138 }, // mi
      { f1: 480, f2: 920,  dur: 0.26, pitch: 122 }, // tron
      { f1: 0,   f2: 0,    dur: 0.18, pitch: 0   }, // pause
      { f1: 750, f2: 1180, dur: 0.20, pitch: 136 }, // ja
      { f1: 330, f2: 2300, dur: 0.18, pitch: 144 }, // i
      { f1: 360, f2: 2050, dur: 0.30, pitch: 118 }, // hind
    ];

    let t = this.ctx.currentTime + 0.04;
    for (const s of syllables) {
      if (s.pitch > 0) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(s.pitch, t);
        osc.frequency.linearRampToValueAtTime(s.pitch * 0.94, t + s.dur);

        const bp1 = this.ctx.createBiquadFilter();
        bp1.type = 'bandpass';
        bp1.frequency.setValueAtTime(s.f1, t);
        bp1.Q.value = 4.2;

        const bp2 = this.ctx.createBiquadFilter();
        bp2.type = 'bandpass';
        bp2.frequency.setValueAtTime(s.f2, t);
        bp2.Q.value = 5.5;

        const env = this.ctx.createGain();
        env.gain.setValueAtTime(0.001, t);
        env.gain.linearRampToValueAtTime(1.0, t + 0.035);
        env.gain.setValueAtTime(0.85, t + s.dur * 0.65);
        env.gain.exponentialRampToValueAtTime(0.001, t + s.dur);

        osc.connect(bp1);
        osc.connect(bp2);
        bp1.connect(env);
        bp2.connect(env);
        env.connect(master);
        osc.start(t);
        osc.stop(t + s.dur + 0.02);
      }
      t += s.dur;
    }

    const totalMs = Math.ceil((t - this.ctx.currentTime + 0.15) * 1000);
    const id = setTimeout(() => {
      if (this.activeMode === 'synth') this.activeMode = null;
      onEnded?.();
    }, totalMs);
    this.synthTimers.push(id);
  }

  stop() {
    for (const id of this.synthTimers) clearTimeout(id);
    this.synthTimers = [];
    if (this.source) {
      try { this.source.disconnect(); } catch {}
      this.source = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((tr) => tr.stop());
      this.micStream = null;
    }
    this.activeMode = null;
  }

  sample() {
    if (!this.analyser || !this.activeMode) {
      return { active: false, energy: 0, viseme: 'REST', target: VISEMES.REST, timeData: null };
    }
    this.analyser.getByteFrequencyData(this.freqData);
    this.analyser.getByteTimeDomainData(this.timeData);

    const sr = this.ctx.sampleRate || 44100;
    const binHz = sr / this.analyser.fftSize;
    const bandEnergy = (loHz, hiHz) => {
      const lo = Math.max(1, Math.floor(loHz / binHz));
      const hi = Math.min(this.freqData.length - 1, Math.ceil(hiHz / binHz));
      let sum = 0;
      for (let i = lo; i <= hi; i++) sum += this.freqData[i];
      return sum / Math.max(1, (hi - lo + 1) * 255);
    };

    const low = bandEnergy(120, 420);     // Fundamental / U / O F1
    const mid1 = bandEnergy(420, 980);    // AA / O vowel F1
    const mid2 = bandEnergy(980, 2400);   // E / I F2
    const high = bandEnergy(2600, 7200);  // S / Z / F fricatives

    let rms = 0;
    for (let i = 0; i < this.timeData.length; i++) {
      const v = (this.timeData[i] - 128) / 128;
      rms += v * v;
    }
    rms = Math.sqrt(rms / this.timeData.length);
    const energy = Math.min(1.0, Math.max(0, (rms * 4.2 * this.gain) - 0.05));

    if (energy < 0.07) {
      return { active: true, energy: 0, viseme: 'REST', target: VISEMES.REST, timeData: this.timeData };
    }

    // Formant-ratio viseme heuristic
    let viseme = 'AA';
    if (high > mid1 * 0.85 && high > low * 0.9 && high > 0.09) {
      viseme = 'SZ';
    } else if (mid2 > mid1 * 1.15 && mid2 > low * 0.8) {
      viseme = mid2 > low * 1.45 ? 'I' : 'E';
    } else if (low > mid2 * 1.35 && low > mid1 * 1.05) {
      viseme = mid1 > low * 0.65 ? 'O' : 'U';
    } else if (mid1 > 0.08) {
      viseme = 'AA';
    } else {
      viseme = 'MBP';
    }

    const base = VISEMES[viseme];
    const amp = 0.35 + energy * 0.72;
    return {
      active: true,
      energy,
      viseme,
      timeData: this.timeData,
      target: {
        jaw: Math.min(1, base.jaw * amp),
        upperLip: Math.min(1, base.upperLip * amp),
        lowerLip: Math.min(1, base.lowerLip * amp),
        smile: base.smile * (0.65 + energy * 0.35),
        pucker: base.pucker * (0.55 + energy * 0.45),
        funnel: base.funnel * (0.55 + energy * 0.45),
      },
    };
  }
}

/**
 * Converts English or Devanagari Hindi text into a timed sequence of visemes.
 */
function charToViseme(ch, next) {
  const pair = (ch + (next || '')).toLowerCase();
  if ('oo|ou|ow'.includes(pair) && pair.length === 2) return 'O';
  if ('ee|ea|ie'.includes(pair) && pair.length === 2) return 'I';
  if ('th|sh|ch'.includes(pair) && pair.length === 2) return 'SZ';

  const c = ch.toLowerCase();
  if ('aāअआा'.includes(c)) return 'AA';
  if ('eéएऐेै'.includes(c)) return 'E';
  if ('iyइईिी'.includes(c)) return 'I';
  if ('oओऔोौ'.includes(c)) return 'O';
  if ('uwउऊुू'.includes(c)) return 'U';
  if ('mbpमबपभ'.includes(c)) return 'MBP';
  if ('fvफव'.includes(c)) return 'FV';
  if ('szcशषसज'.includes(c)) return 'SZ';
  if (/[.,!?;:।]/.test(c)) return 'REST';
  return 'E';
}

export class TTSSpeechDriver {
  constructor() {
    this.speaking = false;
    this.timeline = [];
    this.startTime = 0;
    this.duration = 0;
  }

  buildTimeline(text, rate = 0.95) {
    const seq = [];
    let t = 0;
    const baseStep = 0.072 / Math.max(0.55, rate);
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (/\s/.test(ch)) {
        t += baseStep * 0.55;
        seq.push({ t, v: 'REST', e: 0.08 });
        continue;
      }
      const v = charToViseme(ch, text[i + 1]);
      const isPause = /[.,!?;:।]/.test(ch);
      const isVowel = 'AA|E|I|O|U'.includes(v);
      const step = isPause ? baseStep * 3.1 : isVowel ? baseStep * 1.28 : baseStep * 0.85;
      seq.push({ t, v, e: isPause ? 0.0 : isVowel ? 0.88 : 0.48 });
      t += step;
    }
    seq.push({ t: t + 0.05, v: 'REST', e: 0 });
    return { seq, duration: t + 0.1 };
  }

  speak(text, { voiceURI = '', rate = 0.95, lang = '', onStart, onEnd } = {}) {
    this.stop();
    const cleaned = (text || '').trim();
    if (!cleaned) return;

    const { seq, duration } = this.buildTimeline(cleaned, rate);
    this.timeline = seq;
    this.duration = duration;
    this.startTime = performance.now() / 1000;
    this.speaking = true;
    onStart?.();

    if ('speechSynthesis' in window) {
      try {
        const voices = window.speechSynthesis.getVoices();
        // If no voices are installed (e.g., headless browser), immediately run smooth timed lip-sync + subtitles!
        if (!voices || voices.length === 0) {
          this._fallbackTimer = setTimeout(() => {
            this.speaking = false;
            onEnd?.();
          }, Math.max(2200, duration * 1000));
          return;
        }
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(cleaned);
        utter.rate = rate;
        utter.pitch = 0.90; // warm statesman cadence
        if (lang) utter.lang = lang;
        if (voiceURI) {
          const found = voices.find((v) => v.voiceURI === voiceURI);
          if (found) utter.voice = found;
        } else if (lang) {
          const match = voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase())
                     || voices.find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
          if (match) utter.voice = match;
        }
        let started = false;
        let finished = false;
        const finish = () => {
          if (finished) return;
          finished = true;
          clearTimeout(this._fallbackTimer);
          this.speaking = false;
          onEnd?.();
        };
        const runTimedFallback = () => {
          if (finished) return;
          clearTimeout(this._fallbackTimer);
          this.startTime = performance.now() / 1000;
          this._fallbackTimer = setTimeout(finish, Math.max(2000, duration * 1000));
        };
        utter.onstart = () => {
          started = true;
          clearTimeout(this._fallbackTimer);
          this.startTime = performance.now() / 1000;
        };
        utter.onend = () => {
          // Guard against Chromium firing immediate onend without ever speaking
          if (!started && (performance.now() / 1000 - this.startTime) < 0.35) {
            runTimedFallback();
          } else {
            finish();
          }
        };
        utter.onerror = () => {
          if (!started && (performance.now() / 1000 - this.startTime) < 0.5) {
            runTimedFallback();
          } else {
            finish();
          }
        };
        this._fallbackTimer = setTimeout(() => {
          if (!started) runTimedFallback();
        }, 420);
        window.speechSynthesis.speak(utter);
        return;
      } catch {
        // Fall through to silent viseme timeline playback
      }
    }

    // Fallback timer if browser has no Web Speech API
    this._fallbackTimer = setTimeout(() => {
      this.speaking = false;
      onEnd?.();
    }, duration * 1000);
  }

  stop() {
    this.speaking = false;
    clearTimeout(this._fallbackTimer);
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
  }

  sample() {
    if (!this.speaking) {
      return { active: false, energy: 0, viseme: 'REST', target: VISEMES.REST };
    }
    const elapsed = performance.now() / 1000 - this.startTime;
    if (elapsed > this.duration + 0.8) {
      this.speaking = false;
      return { active: false, energy: 0, viseme: 'REST', target: VISEMES.REST };
    }
    let cur = this.timeline[0];
    for (let i = 0; i < this.timeline.length; i++) {
      if (this.timeline[i].t <= elapsed) cur = this.timeline[i];
      else break;
    }
    const base = VISEMES[cur?.v] || VISEMES.REST;
    // Slight natural syllable modulation
    const mod = cur?.v === 'REST' ? 0 : 0.72 + 0.28 * Math.sin(elapsed * 22.0);
    return {
      active: true,
      energy: (cur?.e || 0) * Math.max(0.25, mod),
      viseme: cur?.v || 'REST',
      target: {
        jaw: base.jaw * mod,
        upperLip: base.upperLip * mod,
        lowerLip: base.lowerLip * mod,
        smile: base.smile,
        pucker: base.pucker * mod,
        funnel: base.funnel * mod,
      },
    };
  }
}
