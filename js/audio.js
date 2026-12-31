// AudioEngine: Procedural Web Audio SFX + Synchronized Meme MP3 Player + Speech Fallback
// Routes ALL audio (SFX + meme MP3s) through a shared masterGain -> speakers + MediaStreamDestination
// so recorded videos capture Manny's voice AND firework booms cleanly!

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.recordDest = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.voiceEnabled = true;
    this.activeMemeAudio = null;
    this.activeMemeSlot = null;
    this.preloaded = new Map();
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1;
      this.masterGain.connect(this.ctx.destination);
      try {
        this.recordDest = this.ctx.createMediaStreamDestination();
        this.masterGain.connect(this.recordDest);
      } catch {
        this.recordDest = null;
      }
      this._buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _out() {
    return this.masterGain || this.ctx?.destination;
  }

  getRecordAudioTracks() {
    this.unlock();
    return this.recordDest?.stream?.getAudioTracks?.() || [];
  }

  _buildNoiseBuffer() {
    const sr = this.ctx.sampleRate;
    const len = sr * 2;
    const buffer = this.ctx.createBuffer(1, len, sr);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  preloadMemeAudio(slotId, memeManager) {
    const slot = memeManager?.getSlot(slotId);
    if (!slot?.audioUrl) return null;
    const cached = this.preloaded.get(slotId);
    if (cached && cached._srcUrl === slot.audioUrl) return cached;
    const audio = new Audio(slot.audioUrl);
    audio.crossOrigin = 'anonymous';
    audio._srcUrl = slot.audioUrl;
    audio.preload = 'auto';
    audio.volume = 0.96;
    try { audio.load(); } catch { /* ignore */ }
    this.preloaded.set(slotId, audio);
    return audio;
  }

  _connectElementToBus(audio) {
    if (!audio || audio._mediaNodeConnected) return;
    const ctx = this.unlock();
    if (!ctx || !this.masterGain) return;
    try {
      const src = ctx.createMediaElementSource(audio);
      src.connect(this.masterGain);
      audio._mediaNodeConnected = true;
    } catch {
      // Fallback: element still plays directly to speakers
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain) {
      this.masterGain.gain.value = muted ? 0 : 1;
    }
    if (muted) {
      this.stopMemeAudio();
      this.stopSpeech();
    }
  }

  setVoiceEnabled(enabled) {
    this.voiceEnabled = enabled;
    if (!enabled) this.stopSpeech();
  }

  stopMemeAudio() {
    if (this.activeMemeAudio) {
      try {
        this.activeMemeAudio.pause();
        this.activeMemeAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.activeMemeAudio = null;
      this.activeMemeSlot = null;
    }
  }

  stopSpeech() {
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  playMemeAudio(slotId, memeManager) {
    this.stopMemeAudio();
    this.stopSpeech();
    if (this.muted) return null;

    const slot = memeManager?.getSlot(slotId);
    if (!slot?.audioUrl) return null;

    const audio = this.preloadMemeAudio(slotId, memeManager) || new Audio(slot.audioUrl);
    if (!audio.crossOrigin) audio.crossOrigin = 'anonymous';
    this._connectElementToBus(audio);

    try {
      audio.currentTime = 0;
    } catch {
      // ignore if metadata not ready yet
    }
    audio.volume = 0.96;
    this.activeMemeAudio = audio;
    this.activeMemeSlot = slotId;

    audio.play().catch(() => {
      // Blocked by browser policy — caller handles visual fallback timer
    });

    return audio;
  }

  speakMemeLine(text, slotId, memeManager) {
    if (this.muted || !this.voiceEnabled) return;
    const slot = memeManager?.getSlot(slotId);
    if (slot?.audioUrl) return;
    if (!('speechSynthesis' in window)) return;

    this.stopSpeech();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.08;
    utter.pitch = 1.05;
    utter.volume = 0.92;
    try {
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore
    }
  }

  // ---- Procedural Web Audio SFX (routed through masterGain + recordDest) ----

  playFuseSizzle(duration = 0.9) {
    if (this.muted) return;
    const ctx = this.unlock();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(4200, now);
    filter.frequency.exponentialRampToValueAtTime(7000, now + duration);
    filter.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.08);
    gain.gain.linearRampToValueAtTime(0.16, now + duration * 0.85);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this._out());
    src.start(now);
    src.stop(now + duration + 0.04);
  }

  playWhistle(duration = 0.75) {
    if (this.muted) return;
    const ctx = this.unlock();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(2450, now + duration * 0.6);
    osc.frequency.exponentialRampToValueAtTime(1400, now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this._out());
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  playLaunchThump(intensity = 0.85) {
    if (this.muted) return;
    const ctx = this.unlock();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const vol = Math.min(1, Math.max(0.2, intensity));

    // Hollow mortar tube thump
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(112, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.16);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28 * vol, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(g);
    g.connect(this._out());
    osc.start(now);
    osc.stop(now + 0.21);

    // Brief propellant whoosh
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.exponentialRampToValueAtTime(1600, now + 0.18);
    bp.Q.value = 1.4;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.11 * vol, now + 0.03);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this._out());
    noise.start(now);
    noise.stop(now + 0.24);
  }

  playBoom(intensity = 1.0) {
    if (this.muted) return;
    const ctx = this.unlock();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const vol = Math.min(1, Math.max(0.25, intensity));

    // Sharp initial crack transient
    const crack = ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1400, now);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.24 * vol, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    crack.connect(hp);
    hp.connect(cg);
    cg.connect(this._out());
    crack.start(now);
    crack.stop(now + 0.075);

    // Resonant low-end chest thump
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145 * vol, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.36);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.46 * vol, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    osc.connect(subGain);
    subGain.connect(this._out());
    osc.start(now);
    osc.stop(now + 0.48);

    // Warm rolling airboom decay
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3400, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.72);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.38 * vol, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.78 * vol);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this._out());
    noise.start(now);
    noise.stop(now + 0.84);

    // Subtle secondary crackle tail on mega blasts
    if (intensity >= 1.1) {
      for (let i = 0; i < 4; i++) {
        const t = now + 0.24 + i * (0.055 + Math.random() * 0.07);
        const cs = ctx.createBufferSource();
        cs.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1800 + Math.random() * 2200;
        const tg = ctx.createGain();
        tg.gain.setValueAtTime(0.09 * vol, t);
        tg.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
        cs.connect(bp);
        bp.connect(tg);
        tg.connect(this._out());
        cs.start(t);
        cs.stop(t + 0.055);
      }
    }
  }

  playCrackleBurst(count = 6) {
    if (this.muted) return;
    const ctx = this.unlock();
    if (!ctx || !this.noiseBuffer) return;

    const base = ctx.currentTime;
    for (let i = 0; i < count; i++) {
      const t = base + i * (0.045 + Math.random() * 0.055);
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1200 + Math.random() * 2400;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      src.connect(bp);
      bp.connect(g);
      g.connect(this._out());
      src.start(t);
      src.stop(t + 0.08);
    }
  }

  playDudPuff() {
    if (this.muted) return;
    const ctx = this.unlock();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(480, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(lp);
    lp.connect(g);
    g.connect(this._out());
    src.start(now);
    src.stop(now + 0.18);
  }

  playQuack() {
    if (this.muted) return;
    const ctx = this.unlock();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.13);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 950;
    bp.Q.value = 2.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this._out());
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playChaChing() {
    if (this.muted) return;
    const ctx = this.unlock();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [1318.5, 1760];
    notes.forEach((freq, i) => {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.13, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(g);
      g.connect(this._out());
      osc.start(t);
      osc.stop(t + 0.35);
    });
  }

  playMicroCrackle() {
    if (this.muted) return;
    const ctx = this.unlock();
    if (!ctx || !this.noiseBuffer) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600 + Math.random() * 1400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.065, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    src.connect(hp);
    hp.connect(g);
    g.connect(this._out());
    src.start(t);
    src.stop(t + 0.05);
  }

  playShutterClick() {
    if (this.muted) return;
    const ctx = this.unlock();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    src.connect(hp);
    hp.connect(g);
    g.connect(this._out());
    src.start(now);
    src.stop(now + 0.06);
  }
}
