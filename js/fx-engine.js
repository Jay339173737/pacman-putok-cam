// FXEngine: Cinematic, Realistic, Object-Pooled Fireworks Engine
// - Pre-rendered radial glow sprites (zero shadowBlur overhead)
// - Fixed-capacity pools for sparks, mortar shells, bloom halos, smoke, & props (zero GC churn)
// - 8 distinct pyrotechnic personalities (willow, chrysanthemum, peony_ring/crossette,
//   fountain_jet, roman_candle, crackling_chain, bottle_rocket, ghost_salute)
// - Exact audio.currentTime * 1000 sync for PACMAN CAM & BOSSING UNLI RICE
// - Orientation-safe coordinate rescaling on resize/rotation

import { drawBuwaya, drawPesoBill, drawStampBadge, drawRubberDuck, drawRiceBowl, drawBlockingTruck, drawSnapchatCaptionBar } from './memes.js?v=10';

const TRAIL_LEN = 7;

const MAX_SPARKS = 1400;
const MAX_SHELLS = 44;
const MAX_GLOWS = 72;
const MAX_SMOKE = 96;
const MAX_PROPS = 120;

// Pyrotechnic color palette with RGB tuples for smooth lighting & cooling ramps
const PYRO_RGB = {
  '#fff6e5': [255, 246, 229],
  '#ffffff': [255, 252, 244],
  '#ffd43b': [255, 212, 74],
  '#ffcf56': [255, 207, 86],
  '#ffe57f': [255, 226, 128],
  '#ffe066': [255, 220, 102],
  '#fff3c4': [255, 242, 196],
  '#ffae00': [255, 174, 30],
  '#ff9d1a': [255, 157, 40],
  '#ff922b': [255, 146, 43],
  '#ff6b35': [255, 107, 53],
  '#ff3b30': [255, 64, 54],
  '#ff4d4d': [255, 78, 72],
  '#ef4444': [239, 68, 68],
  '#ff9d94': [255, 160, 150],
  '#34d399': [52, 218, 156],
  '#10b981': [22, 196, 134],
  '#22c55e': [40, 206, 102],
  '#38bdf8': [56, 189, 248],
  '#22d3ee': [34, 211, 238],
  '#0ea5e9': [24, 168, 235],
  '#60a5fa': [96, 165, 250],
  '#a855f7': [178, 98, 248],
  '#c084fc': [198, 138, 252],
  '#e879f9': [232, 121, 249],
  '#f472b6': [244, 114, 182],
  '#fb7185': [251, 113, 133],
  '#fb5607': [251, 100, 32],
  '#ffbe0b': [255, 192, 36],
};

function hexToRgb(hex) {
  if (!hex) return [255, 212, 74];
  const cached = PYRO_RGB[hex.toLowerCase()];
  if (cached) return cached;
  const h = hex.replace('#', '');
  if (h.length === 6) {
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  return [255, 212, 74];
}

// Offscreen radial glow sprite atlas (exponential core -> soft optical falloff)
class GlowAtlas {
  constructor() {
    this.cache = new Map();
    this.size = 64;
  }

  get(hex) {
    const key = (hex || '#ffcf56').toLowerCase();
    let sprite = this.cache.get(key);
    if (sprite) return sprite;

    const [r, g, b] = hexToRgb(key);
    const c = document.createElement('canvas');
    c.width = this.size;
    c.height = this.size;
    const ctx = c.getContext('2d');
    const half = this.size / 2;

    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, 'rgba(255, 252, 242, 1)');
    grad.addColorStop(0.14, `rgba(${Math.min(255, r + 45)}, ${Math.min(255, g + 45)}, ${Math.min(255, b + 45)}, 0.92)`);
    grad.addColorStop(0.36, `rgba(${r}, ${g}, ${b}, 0.42)`);
    grad.addColorStop(0.68, `rgba(${r}, ${g}, ${b}, 0.1)`);
    grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0)`);

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.size, this.size);
    this.cache.set(key, c);
    return c;
  }
}

export class FXEngine {
  constructor(canvas, gyro, audio, memeManager, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.gyro = gyro;
    this.audio = audio;
    this.memes = memeManager;
    this.onBlastFlash = callbacks.onBlastFlash || (() => {});
    this.onBuwayaScore = callbacks.onBuwayaScore || (() => {});
    this.onPacmanPeak = callbacks.onPacmanPeak || (() => {});

    this.width = 390;
    this.height = 844;
    this.dpr = 1;
    this.mode = 'pacman';
    this.flashEnabled = true;

    this.glowAtlas = new GlowAtlas();
    // Pre-warm primary pyrotechnic sprites once
    ['#fff6e5', '#ffd43b', '#ff9d1a', '#ff3b30', '#34d399', '#38bdf8', '#f472b6', '#c084fc'].forEach((c) => this.glowAtlas.get(c));

    // Soft feathered smoke sprite (eliminates hard circular edges on volumetric smoke!)
    this.smokeSprite = this._createSmokeSprite();

    // Pre-allocated fixed-capacity pools (support both 2D Pacman Cam and 3D Sky AR)
    this.sparks = Array.from({ length: MAX_SPARKS }, () => ({
      active: false,
      is3D: false,
      x: 0, y: 0, vx: 0, vy: 0,
      wx: 0, wy: 0, wz: 20, wvx: 0, wvy: 0, wvz: 0,
      tx: new Float32Array(TRAIL_LEN),
      ty: new Float32Array(TRAIL_LEN),
      twx: new Float32Array(TRAIL_LEN),
      twy: new Float32Array(TRAIL_LEN),
      twz: new Float32Array(TRAIL_LEN),
      tLen: 0,
      life: 0, maxLife: 1,
      size: 2, brightness: 1,
      color: '#ffd43b', r: 255, g: 212, b: 74,
      gravity: 160, drag: 0.96,
      strobe: false, strobePhase: 0,
      trailMode: true,
      splitAt: 0, splitDone: false,
      kind: 0, // 0=star/spark, 1=willow, 2=micro
    }));
    this.sparkCount = 0;

    this.shells = Array.from({ length: MAX_SHELLS }, () => ({
      active: false,
      is3D: false,
      x: 0, y: 0, vx: 0, vy: 0,
      wx: 0, wy: 0, wz: 6, wvx: 0, wvy: 0, wvz: 0,
      corkscrew: false, corkPhase: 0,
      targetY: 0,
      life: 0, maxLife: 1,
      archetype: 'chrysanthemum',
      colors: ['#ffd43b', '#ffffff'],
      power: 1,
      color: '#fff6e5',
      flash: 0,
      caption: null,
      confetti: false,
      stickerPop: false,
      props: null,
      def: null,
      isDudStage: false,
      trailTimer: 0,
    }));
    this.shellCount = 0;

    this.glows = Array.from({ length: MAX_GLOWS }, () => ({
      active: false,
      is3D: false,
      x: 0, y: 0,
      wx: 0, wy: 0, wz: 20,
      r: 20, maxR: 180,
      color: '#ffd43b',
      life: 0, maxLife: 0.35,
      intensity: 1,
      ring: false,
    }));
    this.glowCount = 0;

    this.smoke = Array.from({ length: MAX_SMOKE }, () => ({
      active: false,
      is3D: false,
      x: 0, y: 0, vx: 0, vy: 0,
      wx: 0, wy: 0, wz: 20, wvx: 0, wvy: 0, wvz: 0,
      r: 20, grow: 28,
      life: 0, maxLife: 2.2,
      alpha: 0.16,
      tintR: 195, tintG: 202, tintB: 218,
    }));
    this.smokeCount = 0;

    this.props = Array.from({ length: MAX_PROPS }, () => ({
      active: false,
      is3D: false,
      kind: 'confetti',
      text: '',
      color: '#ffd43b',
      x: 0, y: 0, vx: 0, vy: 0,
      wx: 0, wy: 0, wz: 20, wvx: 0, wvy: 0, wvz: 0,
      angle: 0, vAngle: 0,
      size: 6,
      wobble: 0,
      life: 0, maxLife: 2,
    }));
    this.propCount = 0;

    // Small dynamic UI lists
    this.activeCrackers = [];
    this.captions = [];
    this.memeCards = [];
    this.buwayaTargets = [];

    this.shake = 0;
    this.flashAlpha = 0;
    this.buwayaScore = 0;
    this.buwayaSpawnTimer = 0;

    // Ambient light bounced from most powerful active glow
    this.ambient = { x: 0.5, y: 0.3, r: 255, g: 200, b: 100, intensity: 0 };

    // Audio-synced timeline show state (PACMAN CAM / meme1 / daplin)
    this.syncedShow = null;
    this.blockingTruck = null;
    this.timeSec = 0;
  }

  resize(width, height, dpr) {
    const newW = Math.max(1, width);
    const newH = Math.max(1, height);
    const oldW = this.width;
    const oldH = this.height;

    if (oldW > 1 && oldH > 1 && (newW !== oldW || newH !== oldH)) {
      const sx = newW / oldW;
      const sy = newH / oldH;

      for (let i = 0; i < this.sparkCount; i++) {
        const s = this.sparks[i];
        s.x *= sx;
        s.y *= sy;
        for (let k = 0; k < s.tLen; k++) {
          s.tx[k] *= sx;
          s.ty[k] *= sy;
        }
      }
      for (let i = 0; i < this.shellCount; i++) {
        const sh = this.shells[i];
        sh.x *= sx;
        sh.y *= sy;
        sh.targetY *= sy;
      }
      for (let i = 0; i < this.glowCount; i++) {
        this.glows[i].x *= sx;
        this.glows[i].y *= sy;
      }
      for (let i = 0; i < this.smokeCount; i++) {
        this.smoke[i].x *= sx;
        this.smoke[i].y *= sy;
      }
      for (let i = 0; i < this.propCount; i++) {
        this.props[i].x *= sx;
        this.props[i].y *= sy;
      }
      for (const c of this.captions) {
        c.x *= sx;
        c.y *= sy;
      }
      for (const m of this.memeCards) {
        m.x *= sx;
        m.y *= sy;
      }
    }

    this.width = newW;
    this.height = newH;
    this.dpr = Math.min(2, dpr || 1);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  setMode(mode) {
    this.mode = mode;
    if (mode !== 'buwaya') {
      this.buwayaTargets = [];
    } else {
      this.buwayaSpawnTimer = 0.25;
      this._spawnBuwayaTarget();
      this._spawnBuwayaTarget();
    }
    this.stopSyncedShow();
  }

  setFlashEnabled(enabled) {
    this.flashEnabled = enabled;
  }

  getFlashIntensity() {
    return this.flashAlpha;
  }

  getAmbientLight() {
    return this.ambient;
  }

  stopSyncedShow() {
    this.syncedShow = null;
    this.blockingTruck = null;
  }

  startSyncedShow(timeline, audioEl = null, options = {}) {
    this.syncedShow = {
      timeline,
      audioEl,
      startedAt: performance.now(),
      fired: new Set(),
      bypassGyro: options.bypassGyro !== false,
      slotId: timeline.slotId,
      isPacman: timeline.slotId === 'pacman',
      cutTriggered: false,
    };
    this.blockingTruck = null;
  }

  isSyncedShowPlaying() {
    return Boolean(this.syncedShow);
  }

  _createSmokeSprite() {
    const size = 96;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, 'rgba(215, 220, 232, 0.72)');
    grad.addColorStop(0.32, 'rgba(205, 212, 226, 0.4)');
    grad.addColorStop(0.68, 'rgba(185, 194, 212, 0.12)');
    grad.addColorStop(1.0, 'rgba(175, 185, 205, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return c;
  }

  // ---- Pool allocation helpers (swap-remove) ----

  _allocSpark(is3D = false) {
    if (this.sparkCount >= MAX_SPARKS) return null;
    const s = this.sparks[this.sparkCount++];
    s.active = true;
    s.is3D = is3D;
    s.tLen = 0;
    s.life = 0;
    s.strobe = false;
    s.splitAt = 0;
    s.splitDone = false;
    s.trailMode = true;
    s.kind = 0;
    return s;
  }

  _allocGlow(is3D = false) {
    if (this.glowCount >= MAX_GLOWS) return null;
    const g = this.glows[this.glowCount++];
    g.active = true;
    g.is3D = is3D;
    g.life = 0;
    g.ring = false;
    return g;
  }

  _allocSmoke(is3D = false) {
    if (this.smokeCount >= MAX_SMOKE) return null;
    const sm = this.smoke[this.smokeCount++];
    sm.active = true;
    sm.is3D = is3D;
    sm.life = 0;
    return sm;
  }

  _allocProp(is3D = false) {
    if (this.propCount >= MAX_PROPS) return null;
    const p = this.props[this.propCount++];
    p.active = true;
    p.is3D = is3D;
    p.life = 0;
    p.wobble = Math.random() * Math.PI * 2;
    return p;
  }

  _allocShell(is3D = false) {
    if (this.shellCount >= MAX_SHELLS) return null;
    const sh = this.shells[this.shellCount++];
    sh.active = true;
    sh.is3D = is3D;
    sh.corkscrew = false;
    sh.corkPhase = 0;
    sh.life = 0;
    sh.trailTimer = 0;
    sh.flash = 0;
    sh.caption = null;
    sh.confetti = false;
    sh.stickerPop = false;
    sh.props = null;
    sh.def = null;
    sh.isDudStage = false;
    return sh;
  }

  // ---- 3D World-Space Sky Launch Helpers (PAPUTOK & BUWAYA AR) ----

  _spawnGlow3D(wx, wy, wz, maxR, color, maxLife = 0.38, intensity = 1, ring = false) {
    const g = this._allocGlow(true);
    if (!g) return;
    g.wx = wx; g.wy = wy; g.wz = wz;
    g.r = maxR * 0.14;
    g.maxR = maxR;
    g.color = color || '#ffd43b';
    g.maxLife = maxLife;
    g.intensity = intensity;
    g.ring = ring;
    this.glowAtlas.get(g.color);

    const p = this.gyro.project3D(wx, wy, wz, this.width, this.height);
    if (p.visible) {
      const [r, gg, b] = hexToRgb(g.color);
      if (intensity >= this.ambient.intensity * 0.8) {
        this.ambient.x = p.x / Math.max(1, this.width);
        this.ambient.y = p.y / Math.max(1, this.height);
        this.ambient.r = r; this.ambient.g = gg; this.ambient.b = b;
        this.ambient.intensity = Math.min(1, Math.max(this.ambient.intensity, intensity * 0.92));
      }
    }
  }

  _spawnSmoke3D(wx, wy, wz, wvx, wvy, wvz, r, grow, colorHex, alpha = 0.16, maxLife = 2.4) {
    const sm = this._allocSmoke(true);
    if (!sm) return;
    const [cr, cg, cb] = hexToRgb(colorHex || '#fff6e5');
    sm.wx = wx; sm.wy = wy; sm.wz = wz;
    sm.wvx = wvx; sm.wvy = wvy; sm.wvz = wvz;
    sm.r = r; sm.grow = grow;
    sm.maxLife = maxLife; sm.alpha = alpha;
    sm.tintR = Math.round(160 * 0.55 + cr * 0.45);
    sm.tintG = Math.round(166 * 0.55 + cg * 0.45);
    sm.tintB = Math.round(182 * 0.55 + cb * 0.45);
  }

  spawnCaption3D(text, wx, wy, wz, color = '#ffe26a', size = 18) {
    this.captions.push({
      is3D: true,
      wx, wy, wz,
      text,
      x: 0, y: 0, vy: 1.6,
      color,
      size,
      life: 0,
      maxLife: 1.75,
    });
  }

  spawnMemeCard3D(slotId, text, wx, wy, wz) {
    const img = this.memes.getImage(slotId);
    const slot = this.memes.getSlot(slotId);
    const finalText = slot?.text || text || '';
    this.memeCards.push({
      is3D: true,
      wx, wy, wz,
      slotId,
      img,
      badge: slot?.label ? slot.label.slice(0, 2).toUpperCase() : 'FX',
      text: finalText,
      x: 0, y: 0,
      life: 0,
      maxLife: 2.55,
    });
  }

  launchSkyRocket(normX, normY, opts = {}) {
    const distance = opts.distance || (24 + Math.random() * 9);
    const target = opts.target || this.gyro.unprojectToSky(normX, Math.min(normY, 0.56), this.width, this.height, distance);
    const origin = this.gyro.getLaunchOrigin(normX, this.width, this.height, 6.2);
    const flightSec = opts.flightSec || 0.72;
    const grav = 8.4; // world-space m/s^2

    // 1. Bright ignition flash + sparks right near bottom of the camera lens!
    this._spawnGlow3D(origin.wx, origin.wy, origin.wz, 62, '#fff6e5', 0.16, 1.0);
    this._spawnGlow3D(origin.wx, origin.wy, origin.wz, 110, '#ffae00', 0.28, 0.75);
    this._spawnSmoke3D(origin.wx, origin.wy, origin.wz, (Math.random() - 0.5) * 0.6, 1.1, 0.2, 22, 24, '#ffd43b', 0.18, 1.2);
    for (let k = 0; k < 14; k++) {
      const s = this._allocSpark(true);
      if (!s) break;
      const [r, g, b] = hexToRgb(k % 2 === 0 ? '#fff6e5' : '#ffae00');
      s.wx = origin.wx; s.wy = origin.wy; s.wz = origin.wz;
      s.wvx = (Math.random() - 0.5) * 5.2;
      s.wvy = 1.6 + Math.random() * 4.5;
      s.wvz = 1.2 + Math.random() * 3.8;
      s.maxLife = 0.26 + Math.random() * 0.22;
      s.size = 1.6; s.brightness = 1;
      s.color = k % 2 === 0 ? '#fff6e5' : '#ffae00';
      s.r = r; s.g = g; s.b = b;
      s.gravity = 9.0; s.drag = 0.92;
    }

    // 2. Launch 3D rocket shell outward & upward into the sky
    const sh = this._allocShell(true);
    if (!sh) {
      this.spawnSkyBurst3D(target.wx, target.wy, target.wz, opts.archetype || 'chrysanthemum', opts.colors, opts.power || 1.0);
      return;
    }
    sh.wx = origin.wx; sh.wy = origin.wy; sh.wz = origin.wz;
    sh.wvx = (target.wx - origin.wx) / flightSec;
    sh.wvy = (target.wy - origin.wy + 0.5 * grav * flightSec * flightSec) / flightSec;
    sh.wvz = (target.wz - origin.wz) / flightSec;
    sh.maxLife = flightSec;
    sh.archetype = opts.archetype || 'chrysanthemum';
    sh.colors = opts.colors || ['#ffd43b', '#fff6e5'];
    sh.power = opts.power || 1.1;
    sh.color = sh.colors[0];
    sh.corkscrew = Boolean(opts.corkscrew);
    sh.corkPhase = Math.random() * Math.PI * 2;
    sh.flash = opts.flash || 0.35;
    sh.caption = opts.caption || null;
    sh.confetti = Boolean(opts.confetti);
    sh.def = opts.def || null;
    sh.isDudStage = Boolean(opts.isDudStage);
  }

  // True 3D spherical pyrotechnic detonation anchored in world space!
  spawnSkyBurst3D(wx, wy, wz, archetype = 'chrysanthemum', colors = ['#ffd43b', '#fff6e5'], power = 1.0) {
    const primary = colors[0] || '#ffd43b';
    const secondary = colors[1] || '#fff6e5';
    const tertiary = colors[2] || secondary;

    // Layered core flash + bloom halo in 3D space
    this._spawnGlow3D(wx, wy, wz, 82 * power, '#fff6e5', 0.16, 1.05);
    this._spawnGlow3D(wx, wy, wz, 240 * power, primary, 0.48, 0.88, archetype === 'peony_ring' || archetype === 'salute');

    const count = Math.round((archetype === 'salute' ? 92 : archetype === 'willow' ? 78 : 66) * Math.min(1.25, power));
    for (let i = 0; i < count; i++) {
      const s = this._allocSpark(true);
      if (!s) break;
      // Uniform 3D sphere distribution (Fibonacci-like + jitter)
      const u = Math.random() * 2 - 1;
      const phi = Math.random() * Math.PI * 2;
      const sinTheta = Math.sqrt(Math.max(0, 1 - u * u));
      let dx = sinTheta * Math.cos(phi);
      let dy = u;
      let dz = sinTheta * Math.sin(phi);

      let speed = (12.5 + Math.random() * 4.5) * power;
      let col = i % 3 === 0 ? tertiary : i % 2 === 0 ? primary : secondary;
      let drag = 0.94;
      let grav = 5.4;
      let life = 1.15 + Math.random() * 0.72;
      let kind = 0;
      let splitAt = 0;

      if (archetype === 'willow') {
        speed = (9.5 + Math.random() * 6.5) * power;
        col = i % 5 === 0 ? '#fff3c4' : primary;
        drag = 0.928;
        grav = 4.6;
        life = 1.75 + Math.random() * 1.0;
        kind = 1;
      } else if (archetype === 'peony_ring') {
        if (i < count * 0.6) {
          const a = (Math.PI * 2 * i) / (count * 0.6);
          dx = Math.cos(a); dy = Math.sin(a) * 0.92; dz = (Math.random() - 0.5) * 0.25;
          speed = (13.8 + (Math.random() - 0.5) * 1.5) * power;
          col = primary;
          splitAt = i % 3 === 0 ? 0.52 + Math.random() * 0.14 : 0;
        } else {
          speed = (4.8 + Math.random() * 4.2) * power;
          col = secondary;
          s.strobe = true;
          s.strobePhase = Math.random() * 24;
        }
      } else if (archetype === 'salute') {
        speed = (9.5 + Math.pow(Math.random(), 0.72) * 14.5) * power;
        col = colors[i % colors.length];
        s.strobe = i % 3 === 0;
        s.strobePhase = Math.random() * 18;
      } else {
        // Chrysanthemum layered shell
        const layer = i % 4 === 0 ? 0.55 + Math.random() * 0.18 : 0.9 + Math.random() * 0.22;
        speed = 13.5 * power * layer;
        s.strobe = Math.random() < 0.2;
        s.strobePhase = Math.random() * 20;
        splitAt = i % 10 === 0 ? 0.58 + Math.random() * 0.16 : 0;
      }

      const [r, g, b] = hexToRgb(col);
      s.wx = wx; s.wy = wy; s.wz = wz;
      s.wvx = dx * speed;
      s.wvy = dy * speed + (archetype === 'willow' ? 1.5 : 0);
      s.wvz = dz * speed;
      s.maxLife = life;
      s.size = archetype === 'willow' ? 2.1 + Math.random() * 1.2 : 2.0 + Math.random() * 1.6;
      s.brightness = 0.84 + Math.random() * 0.3;
      s.color = col; s.r = r; s.g = g; s.b = b;
      s.gravity = grav;
      s.drag = drag;
      s.kind = kind;
      s.splitAt = splitAt;
    }

    // Feathered smoke drifting upward from blast
    this._spawnSmoke3D(wx, wy, wz, (Math.random() - 0.5) * 0.8, 0.9, 0, 30 * power, 42, primary, 0.16, 2.5);
    this._spawnSmoke3D(wx + 1.2, wy - 0.6, wz, 0.5, 1.2, 0.2, 22 * power, 34, '#fff6e5', 0.11, 2.1);

    this.shake = Math.min(12, this.shake + 3.8 * power);
    if (this.mode === 'buwaya') {
      const p = this.gyro.project3D(wx, wy, wz, this.width, this.height);
      if (p.visible) this._checkBuwayaHits(p.x, p.y, 165 * power);
    }
  }

  _detonateShell3D(sh) {
    const { wx, wy, wz, def } = sh;
    if (sh.isDudStage && def) {
      // Ghost Project comical dud puff + tumbling 3D rubber ducky, then delayed MEGA salute!
      this.audio.playDudPuff();
      this.audio.playQuack();
      this._spawnSmoke3D(wx, wy, wz, 0, 1.4, 0, 26, 36, '#cbd5e1', 0.24, 1.5);
      this.spawnCaption3D(def.dudText, wx, wy + 1.5, wz, '#f5c542', 16);
      const duck = this._allocProp(true);
      if (duck) {
        duck.kind = 'duck';
        duck.wx = wx; duck.wy = wy; duck.wz = wz;
        duck.wvx = (Math.random() - 0.5) * 4.5;
        duck.wvy = 5.5;
        duck.wvz = -2.2;
        duck.angle = 0; duck.vAngle = 5.5;
        duck.maxLife = 1.9;
      }
      setTimeout(() => {
        if (this.mode === 'pacman') return;
        const slot = this.memes.getSlot(def.id);
        const popText = slot?.text || def.blastText;
        this.audio.playBoom(1.32);
        this.audio.speakMemeLine(popText, def.id, this.memes);
        this._triggerFlash(0.56);
        this.spawnSkyBurst3D(wx, wy + 1.6, wz, 'salute', def.colors, 1.38);
        this.spawnSkyBurst3D(wx, wy + 2.2, wz, 'willow', ['#ffd43b', '#38bdf8'], 1.0);
        this.spawnCaption3D(def.blastText, wx, wy + 3.4, wz, '#38bdf8', 20);
        this.spawnMemeCard3D(def.id, popText, wx, wy - 0.6, wz);
      }, 820);
      return;
    }

    this.audio.playBoom(sh.power >= 1.2 ? 1.18 : 0.92);
    this.spawnSkyBurst3D(wx, wy, wz, sh.archetype, sh.colors, sh.power);
    if (sh.flash) this._triggerFlash(sh.flash);
    if (sh.caption) this.spawnCaption3D(sh.caption, wx, wy + 2.4, wz, sh.colors[0] || '#ffe26a', 17);
    if (sh.confetti) this.spawnConfetti(30);

    if (def) {
      const slot = this.memes.getSlot(def.id);
      const popText = slot?.text || def.blastText || def.voiceLine;
      if (def.type === 'buwaya') {
        this.audio.playChaChing();
        this.audio.speakMemeLine(popText, def.id, this.memes);
        for (let i = 0; i < 12; i++) {
          const p = this._allocProp(true);
          if (!p) break;
          p.kind = i % 4 === 0 ? 'croc' : 'bill';
          p.wx = wx; p.wy = wy; p.wz = wz;
          p.wvx = (Math.random() - 0.5) * 14;
          p.wvy = 3 + Math.random() * 9;
          p.wvz = (Math.random() - 0.5) * 10;
          p.angle = Math.random() * Math.PI * 2;
          p.vAngle = (Math.random() - 0.5) * 9.5;
          p.maxLife = 2.3 + Math.random() * 0.7;
        }
        const st = this._allocProp(true);
        if (st) {
          st.kind = 'stamp';
          st.text = def.stampText || 'CONFIDENTIAL';
          st.color = '#ef4444';
          st.wx = wx; st.wy = wy + 1.2; st.wz = wz - 1.5;
          st.wvx = 0; st.wvy = 1.2; st.wvz = 0;
          st.angle = -0.15; st.vAngle = 0; st.maxLife = 1.95;
        }
        this.spawnMemeCard3D(def.id, popText, wx, wy - 1.4, wz);
      } else if (def.type === 'kwitis') {
        this.spawnSkyBurst3D(wx, wy, wz, 'willow', ['#ffd43b', '#e879f9'], 0.9);
        this.audio.speakMemeLine(popText, def.id, this.memes);
        this.spawnMemeCard3D(def.id, popText, wx, wy - 1.2, wz);
      } else if (def.type === 'manoy') {
        this.audio.playChaChing();
        this.spawnSkyBurst3D(wx, wy, wz, 'peony_ring', ['#22d3ee', '#fff6e5'], 0.95);
        this.audio.speakMemeLine(popText, def.id, this.memes);
        this.spawnCaption3D(def.blastText, wx, wy + 2.6, wz, '#22d3ee', 20);
        this.spawnMemeCard3D(def.id, popText, wx, wy - 1.2, wz);
      }
    }
  }

  _spawnGlow(x, y, maxR, color, maxLife = 0.36, intensity = 1, ring = false) {
    const g = this._allocGlow();
    if (!g) return;
    g.x = x;
    g.y = y;
    g.r = maxR * 0.14;
    g.maxR = maxR;
    g.color = color || '#ffd43b';
    g.life = 0;
    g.maxLife = maxLife;
    g.intensity = intensity;
    g.ring = ring;
    this.glowAtlas.get(g.color);

    // Feed ambient light bounce
    const [r, gg, b] = hexToRgb(g.color);
    if (intensity >= this.ambient.intensity * 0.85) {
      this.ambient.x = x / Math.max(1, this.width);
      this.ambient.y = y / Math.max(1, this.height);
      this.ambient.r = r;
      this.ambient.g = gg;
      this.ambient.b = b;
      this.ambient.intensity = Math.min(1, Math.max(this.ambient.intensity, intensity * 0.9));
    }
  }

  _spawnSmoke(x, y, vx, vy, r, grow, colorHex, alpha = 0.15, maxLife = 2.0) {
    const sm = this._allocSmoke();
    if (!sm) return;
    const [cr, cg, cb] = hexToRgb(colorHex || '#fff6e5');
    sm.x = x;
    sm.y = y;
    sm.vx = vx;
    sm.vy = vy;
    sm.r = r;
    sm.grow = grow;
    sm.maxLife = maxLife;
    sm.alpha = alpha;
    // Smoke starts warmly tinted by the explosion flash
    sm.tintR = Math.round(160 * 0.55 + cr * 0.45);
    sm.tintG = Math.round(166 * 0.55 + cg * 0.45);
    sm.tintB = Math.round(182 * 0.55 + cb * 0.45);
  }

  launchShell(startX, startY, targetX, targetY, opts = {}) {
    const sh = this._allocShell();
    if (!sh) {
      this.spawnArchetypeBurst(targetX, targetY, opts.archetype || 'chrysanthemum', opts.colors, opts.power || 1);
      return;
    }
    const flightTime = Math.max(0.32, Math.min(0.68, opts.flightSec || 0.46));
    const grav = 380;
    sh.x = startX;
    sh.y = startY;
    sh.vx = (targetX - startX) / flightTime;
    sh.vy = (targetY - startY - 0.5 * grav * flightTime * flightTime) / flightTime;
    sh.targetY = targetY;
    sh.maxLife = flightTime;
    sh.archetype = opts.archetype || 'chrysanthemum';
    sh.colors = opts.colors || ['#ffd43b', '#ffffff'];
    sh.power = opts.power || 1;
    sh.color = sh.colors[0] || '#fff6e5';
    sh.flash = opts.flash || 0;
    sh.caption = opts.caption || null;
    sh.confetti = Boolean(opts.confetti);
    sh.stickerPop = Boolean(opts.stickerPop);
    sh.props = opts.props || null;

    // Launch muzzle flash
    this._spawnGlow(startX, startY, 54 * sh.power, '#ffe57f', 0.16, 0.65);
  }

  // Unified realistic burst dispatcher supporting distinct pyrotechnic personalities
  spawnArchetypeBurst(x, y, archetype = 'chrysanthemum', colors = ['#ffd43b', '#ffffff'], power = 1.0) {
    const scale = Math.min(1.65, Math.max(0.68, Math.min(this.width, this.height) / 480));
    const p = power * scale;
    const primary = colors[0] || '#ffd43b';
    const secondary = colors[1] || '#fff6e5';
    const tertiary = colors[2] || secondary;

    // Incandescent core flash + wide atmospheric bloom halo
    this._spawnGlow(x, y, 92 * p, '#fff6e5', 0.16, 1.05);
    this._spawnGlow(x, y, 270 * p, primary, 0.5, 0.9);

    if (archetype === 'willow') {
      // Golden weeping willow: long graceful arcs with heavy drag & glittering trails
      const count = Math.round(74 * Math.min(1.25, power));
      for (let i = 0; i < count; i++) {
        const s = this._allocSpark();
        if (!s) break;
        const theta = Math.random() * Math.PI * 2;
        const elev = Math.acos(2 * Math.random() - 1);
        const shellSpeed = Math.sin(elev) * 0.68 + 0.32;
        const spd = (155 + Math.random() * 145) * p * shellSpeed;
        const col = i % 5 === 0 ? '#fff3c4' : primary;
        const [r, g, b] = hexToRgb(col);
        s.x = x;
        s.y = y;
        s.vx = Math.cos(theta) * spd * (0.9 + Math.random() * 0.22);
        s.vy = Math.sin(theta) * spd * (0.85 + Math.random() * 0.2) - 24 * p;
        s.maxLife = 1.45 + Math.random() * 0.9;
        s.size = 2.0 + Math.random() * 1.4;
        s.brightness = 0.78 + Math.random() * 0.28;
        s.color = col; s.r = r; s.g = g; s.b = b;
        s.gravity = 135;
        s.drag = 0.945;
        s.strobe = Math.random() < 0.28;
        s.strobePhase = Math.random() * 20;
        s.kind = 1;
      }
      this._spawnSmoke(x, y, (Math.random() - 0.5) * 14, -18, 28 * p, 42, primary, 0.14, 2.4);
      this._spawnSmoke(x + 14, y - 6, 12, -24, 22 * p, 36, '#fff6e5', 0.1, 2.0);
    } else if (archetype === 'peony_ring') {
      // Crisp outer ring with secondary crossette micro-bursts + bright inner pistil
      const outerCount = Math.round(34 * Math.min(1.25, power));
      for (let i = 0; i < outerCount; i++) {
        const s = this._allocSpark();
        if (!s) break;
        const a = (Math.PI * 2 * i) / outerCount + (Math.random() - 0.5) * 0.08;
        const spd = (240 + (Math.random() - 0.5) * 28) * p;
        const [r, g, b] = hexToRgb(primary);
        s.x = x;
        s.y = y;
        s.vx = Math.cos(a) * spd;
        s.vy = Math.sin(a) * spd * 0.94;
        s.maxLife = 0.95 + Math.random() * 0.28;
        s.size = 2.6 + Math.random() * 1.2;
        s.brightness = 1.0;
        s.color = primary; s.r = r; s.g = g; s.b = b;
        s.gravity = 155;
        s.drag = 0.958;
        s.splitAt = i % 3 === 0 ? 0.52 + Math.random() * 0.14 : 0;
      }
      // Inner contrasting pistil
      const innerCount = Math.round(28 * Math.min(1.25, power));
      for (let i = 0; i < innerCount; i++) {
        const s = this._allocSpark();
        if (!s) break;
        const a = Math.random() * Math.PI * 2;
        const spd = (65 + Math.random() * 105) * p;
        const [r, g, b] = hexToRgb(secondary);
        s.x = x;
        s.y = y;
        s.vx = Math.cos(a) * spd;
        s.vy = Math.sin(a) * spd;
        s.maxLife = 0.65 + Math.random() * 0.35;
        s.size = 2.1 + Math.random() * 1.1;
        s.brightness = 0.95;
        s.color = secondary; s.r = r; s.g = g; s.b = b;
        s.gravity = 130;
        s.drag = 0.948;
        s.strobe = true;
        s.strobePhase = Math.random() * 25;
      }
      this._spawnGlow(x, y, 115 * p, secondary, 0.28, 0.72, true);
      this._spawnSmoke(x, y, 0, -16, 26 * p, 38, primary, 0.15, 2.1);
    } else if (archetype === 'salute') {
      // Intense titanium salute crack + glittering brocade crown
      this._spawnGlow(x, y, 290 * p, '#fff6e5', 0.24, 1.15);
      this._spawnGlow(x, y, 195 * p, primary, 0.52, 0.92, true);
      const count = Math.round(88 * Math.min(1.25, power));
      for (let i = 0; i < count; i++) {
        const s = this._allocSpark();
        if (!s) break;
        const a = Math.random() * Math.PI * 2;
        const spd = (110 + Math.pow(Math.random(), 0.72) * 290) * p;
        const col = colors[i % colors.length];
        const [r, g, b] = hexToRgb(col);
        s.x = x;
        s.y = y;
        s.vx = Math.cos(a) * spd;
        s.vy = Math.sin(a) * spd - 12;
        s.maxLife = 0.78 + Math.random() * 0.95;
        s.size = 1.9 + Math.random() * 2.1;
        s.brightness = 0.85 + Math.random() * 0.35;
        s.color = col; s.r = r; s.g = g; s.b = b;
        s.gravity = 165;
        s.drag = 0.952;
        s.strobe = i % 3 === 0;
        s.strobePhase = Math.random() * 18;
      }
      for (let k = 0; k < 3; k++) {
        this._spawnSmoke(
          x + (Math.random() - 0.5) * 34,
          y + (Math.random() - 0.5) * 20,
          (Math.random() - 0.5) * 24,
          -20 - Math.random() * 18,
          28 * p,
          44,
          '#fff6e5',
          0.16,
          2.6,
        );
      }
    } else {
      // Classic layered Chrysanthemum (realistic uneven shell + inner core + strobe tips)
      const count = Math.round(62 * Math.min(1.25, power));
      for (let i = 0; i < count; i++) {
        const s = this._allocSpark();
        if (!s) break;
        const theta = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.16;
        const radialLayer = i % 4 === 0 ? 0.52 + Math.random() * 0.18 : 0.86 + Math.random() * 0.24;
        const spd = 245 * p * radialLayer;
        const col = i % 4 === 0 ? tertiary : i % 2 === 0 ? primary : secondary;
        const [r, g, b] = hexToRgb(col);
        s.x = x;
        s.y = y;
        s.vx = Math.cos(theta) * spd;
        s.vy = Math.sin(theta) * spd * 0.96;
        s.maxLife = 0.85 + Math.random() * 0.6;
        s.size = 1.9 + Math.random() * 1.5;
        s.brightness = 0.82 + Math.random() * 0.26;
        s.color = col; s.r = r; s.g = g; s.b = b;
        s.gravity = 148;
        s.drag = 0.955;
        s.strobe = Math.random() < 0.22;
        s.strobePhase = Math.random() * 20;
        s.splitAt = i % 10 === 0 ? 0.6 + Math.random() * 0.15 : 0;
      }
      this._spawnSmoke(x, y, (Math.random() - 0.5) * 16, -20, 24 * p, 36, primary, 0.13, 2.0);
    }

    // Subtle atmospheric ring + camera shake impulse
    this.shake = Math.min(14, this.shake + 4.2 * power);
    if (this.mode === 'buwaya') {
      this._checkBuwayaHits(x, y, 138 * power);
    }
  }

  // Backward-compatible public burst API
  spawnBurst(x, y, colors = ['#ffd43b', '#ffffff', '#ff4d4d'], power = 1.0) {
    const archetype = power >= 1.25 ? 'salute' : power >= 0.95 ? 'peony_ring' : 'chrysanthemum';
    this.spawnArchetypeBurst(x, y, archetype, colors, power);
  }

  // Realistic Backyard Gerb Fountain (intense white-hot cone + rising ember shower + base flare)
  spawnFountain(x, y, color = '#ffe066', power = 1.0) {
    const count = Math.round(30 * Math.min(1.6, power));
    const p = Math.min(1.55, Math.max(0.75, Math.min(this.width, this.height) / 480)) * power;

    this._spawnGlow(x, y - 10, 88 * p, '#fff6e5', 0.16, 0.72);
    this._spawnGlow(x, y - 38, 120 * p, color, 0.24, 0.48);

    for (let i = 0; i < count; i++) {
      const s = this._allocSpark();
      if (!s) break;
      const spread = (Math.random() - 0.5) * 0.46;
      const angle = -Math.PI / 2 + spread;
      const spd = (240 + Math.random() * 290) * p;
      const col = i % 3 === 0 ? '#fff6e5' : i % 4 === 0 ? '#ffae00' : color;
      const [r, g, b] = hexToRgb(col);
      s.x = x + (Math.random() - 0.5) * 12;
      s.y = y;
      s.vx = Math.cos(angle) * spd;
      s.vy = Math.sin(angle) * spd;
      s.maxLife = 0.52 + Math.random() * 0.58;
      s.size = 1.8 + Math.random() * 1.9;
      s.brightness = 0.85 + Math.random() * 0.3;
      s.color = col; s.r = r; s.g = g; s.b = b;
      s.gravity = 290;
      s.drag = 0.98;
      s.strobe = Math.random() < 0.18;
      s.strobePhase = Math.random() * 15;
    }

    this._spawnSmoke(x, y - 22, (Math.random() - 0.5) * 20, -68, 16 * p, 34, color, 0.12, 1.45);
  }

  spawnConfetti(count = 34) {
    const palette = ['#f5c542', '#ff453a', '#34d399', '#fff6e5', '#38bdf8'];
    for (let i = 0; i < count; i++) {
      const p = this._allocProp();
      if (!p) break;
      p.kind = 'confetti';
      p.x = Math.random() * this.width;
      p.y = -12 - Math.random() * 70;
      p.vx = (Math.random() - 0.5) * 90;
      p.vy = 95 + Math.random() * 135;
      p.angle = Math.random() * Math.PI * 2;
      p.vAngle = (Math.random() - 0.5) * 7.5;
      p.color = palette[i % palette.length];
      p.size = 5 + Math.random() * 4;
      p.maxLife = 2.6 + Math.random() * 1.2;
    }
  }

  spawnCaption(text, x, y, color = '#ffe26a', size = 18) {
    this.captions.push({
      text,
      x: Math.max(88, Math.min(this.width - 88, x)),
      y: Math.max(76, Math.min(this.height - 165, y)),
      vy: -28,
      color,
      size,
      life: 0,
      maxLife: 1.55,
    });
  }

  spawnMemeCard(slotId, text, x, y) {
    const img = this.memes.getImage(slotId);
    const slot = this.memes.getSlot(slotId);
    const finalText = slot?.text || text || '';
    this.memeCards.push({
      slotId,
      img,
      badge: slot?.label ? slot.label.slice(0, 2).toUpperCase() : 'FX',
      text: finalText,
      x: Math.max(106, Math.min(this.width - 106, x)),
      y: Math.max(120, Math.min(this.height - 210, y)),
      life: 0,
      maxLife: 2.35,
    });
  }

  _triggerFlash(strength = 0.35) {
    if (!this.flashEnabled) return;
    this.flashAlpha = Math.max(this.flashAlpha, strength);
    this.onBlastFlash(strength);
  }

  // Place & light a virtual paputok:
  // - In PACMAN CAM: 2D screen-space synced show (preserves selfie framing & exact MP3 beats).
  // - In PAPUTOK & BUWAYA AR: 3D launch OUT OF THE CAMERA into the virtual sky!
  ignitePaputok(def, normX, normY) {
    if (def.type === 'synced' && def.timeline) {
      const audioEl = this.audio.playMemeAudio(def.id, this.memes);
      this.startSyncedShow(def.timeline, audioEl, { bypassGyro: this.mode === 'pacman' || Boolean(def.timeline.truckStartMs) });
      if (def.timeline.truckStartMs) {
        // Immediate opening burst so viewer sees fireworks right before truck blocks them!
        this.spawnArchetypeBurst(this.width * 0.5, this.height * 0.2, 'chrysanthemum', ['#fff6e5', '#ffd43b', '#34d399'], 1.48);
        return;
      }
      if (this.mode !== 'pacman') {
        this.launchSkyRocket(normX, Math.min(normY, 0.44), {
          archetype: 'peony_ring',
          colors: ['#ff3b30', '#f5c542', '#34d399'],
          power: 1.0,
          flightSec: 0.45,
        });
      } else {
        this.spawnArchetypeBurst(normX * this.width, normY * this.height, 'peony_ring', ['#ff3b30', '#f5c542', '#34d399'], 0.85);
      }
      return;
    }

    // 3D Launch-into-the-sky path for PAPUTOK & BUWAYA AR
    if (this.mode === 'paputok' || this.mode === 'buwaya') {
      const skyY = Math.min(0.46, Math.max(0.14, normY * 0.72));
      this.audio.playFuseSizzle(0.28);

      if (def.type === 'buwaya') {
        this.audio.playWhistle(0.55);
        this.launchSkyRocket(normX, skyY, {
          archetype: 'peony_ring',
          colors: def.colors,
          power: 1.25,
          flightSec: 0.68,
          distance: 25 + Math.random() * 5,
          def,
          flash: 0.44,
        });
        return;
      }

      if (def.type === 'kwitis') {
        this.audio.playWhistle(0.95);
        this.launchSkyRocket(normX, Math.min(0.26, skyY), {
          archetype: 'chrysanthemum',
          colors: def.colors,
          power: 1.32,
          flightSec: 0.86,
          distance: 30 + Math.random() * 6,
          corkscrew: true,
          def,
          caption: def.launchText,
          flash: 0.46,
        });
        return;
      }

      if (def.type === 'flood') {
        this.audio.playWhistle(0.6);
        this.launchSkyRocket(normX, skyY, {
          archetype: 'salute',
          colors: def.colors,
          power: 1.0,
          flightSec: 0.66,
          distance: 25,
          def,
          isDudStage: true,
        });
        return;
      }

      if (def.type === 'manoy') {
        this.audio.playWhistle(0.62);
        this.launchSkyRocket(normX, skyY, {
          archetype: 'chrysanthemum',
          colors: def.colors,
          power: 1.28,
          flightSec: 0.72,
          distance: 26,
          def,
          confetti: true,
          flash: 0.48,
        });
        return;
      }

      if (def.type === 'pork') {
        // 5 staggered Roman candle mortar shells launching out of the camera across the sky!
        const popText = this.memes.getSlot(def.id)?.text || def.voiceLine;
        this.audio.speakMemeLine(popText, def.id, this.memes);
        def.bursts.forEach((label, idx) => {
          setTimeout(() => {
            if (this.mode === 'pacman') return;
            const spreadX = Math.max(0.18, Math.min(0.82, normX + (idx - 2) * 0.11));
            const spreadY = Math.max(0.16, Math.min(0.44, skyY - idx * 0.03));
            this.audio.playWhistle(0.32);
            this.launchSkyRocket(spreadX, spreadY, {
              archetype: idx % 2 === 0 ? 'peony_ring' : 'chrysanthemum',
              colors: def.colors,
              power: 0.92,
              flightSec: 0.56,
              distance: 24 + idx * 1.6,
              caption: label,
            });
            if (idx === def.bursts.length - 1) {
              const cardPos = this.gyro.unprojectToSky(normX, 0.34, this.width, this.height, 26);
              this.spawnMemeCard3D(def.id, popText, cardPos.wx, cardPos.wy, cardPos.wz);
            }
          }, idx * 320);
        });
        return;
      }

      if (def.type === 'dynasty') {
        // Judas Belt climbing outward across the sky with crackling magnesium pops!
        const popText = this.memes.getSlot(def.id)?.text || def.voiceLine;
        this.audio.speakMemeLine(popText, def.id, this.memes);
        const total = 14;
        for (let idx = 0; idx < total; idx++) {
          setTimeout(() => {
            if (this.mode === 'pacman') return;
            const cx = Math.max(0.16, Math.min(0.84, normX + (Math.random() - 0.5) * 0.36));
            const cy = Math.max(0.22, Math.min(0.68, normY - idx * 0.025));
            const pt = this.gyro.unprojectToSky(cx, cy, this.width, this.height, 14 + idx * 1.1);
            this.audio.playCrackleBurst(3);
            this.spawnSkyBurst3D(pt.wx, pt.wy, pt.wz, 'chrysanthemum', def.colors, 0.52);
            if (idx % 3 === 0) {
              const label = def.chainLabels[idx % def.chainLabels.length];
              this.spawnCaption3D(label, pt.wx, pt.wy + 1.2, pt.wz, '#ffd43b', 16);
            }
            if (idx === total - 1) {
              this.audio.playBoom(1.12);
              this._triggerFlash(0.4);
              this.spawnSkyBurst3D(pt.wx, pt.wy, pt.wz, 'salute', def.colors, 1.12);
              this.spawnMemeCard3D(def.id, popText, pt.wx, pt.wy - 1.2, pt.wz);
            }
          }, idx * 125);
        }
        return;
      }
    }

    const anchor = this.gyro.captureAnchor(normX, normY);
    this.audio.playFuseSizzle(def.fuseMs / 1000);
    if (def.type === 'kwitis') {
      this.audio.playWhistle(0.78);
    }

    this.activeCrackers.push({
      def,
      anchor,
      elapsed: 0,
      fuseMs: def.fuseMs,
      phase: 'fuse',
      subTimer: 0,
      subCount: 0,
      rocketOffsetY: 0,
      rocketVy: 0,
      rocketTilt: (Math.random() - 0.5) * 0.22,
      wobble: 0,
    });
  }

  _detonateCracker(cracker, px, py) {
    const { def } = cracker;
    const slot = this.memes.getSlot(def.id);
    const popText = slot?.text || def.blastText || def.name;

    if (def.type === 'buwaya') {
      this.audio.playBoom(1.1);
      this.audio.playChaChing();
      this.audio.speakMemeLine(popText, def.id, this.memes);
      this._triggerFlash(0.45);
      this.spawnArchetypeBurst(px, py, 'peony_ring', def.colors, 1.25);
      for (let i = 0; i < 11; i++) {
        const p = this._allocProp();
        if (!p) break;
        p.kind = i % 4 === 0 ? 'croc' : 'bill';
        p.x = px; p.y = py;
        p.vx = (Math.random() - 0.5) * 320;
        p.vy = -150 - Math.random() * 220;
        p.angle = Math.random() * Math.PI * 2;
        p.vAngle = (Math.random() - 0.5) * 9.5;
        p.maxLife = 2.2 + Math.random() * 0.7;
      }
      const st = this._allocProp();
      if (st) {
        st.kind = 'stamp';
        st.text = def.stampText || 'CONFIDENTIAL';
        st.color = '#ef4444';
        st.x = px; st.y = py - 24;
        st.vx = (Math.random() - 0.5) * 28;
        st.vy = -34;
        st.angle = -0.16 + (Math.random() - 0.5) * 0.12;
        st.vAngle = 0;
        st.maxLife = 1.85;
      }
      this.spawnMemeCard(def.id, popText, px, py - 74);
      return;
    }

    if (def.type === 'pork') {
      // Roman candle launches 5 whistling comet shells sequentially!
      cracker.phase = 'pork';
      cracker.subTimer = 0.28;
      cracker.subCount = 0;
      this.audio.speakMemeLine(popText, def.id, this.memes);
      return;
    }

    if (def.type === 'dynasty') {
      // Judas Belt chain rattle
      cracker.phase = 'dynasty';
      cracker.subTimer = 0;
      cracker.subCount = 0;
      this.audio.speakMemeLine(popText, def.id, this.memes);
      return;
    }

    if (def.type === 'flood') {
      if (cracker.phase === 'fuse') {
        cracker.phase = 'dud_wait';
        cracker.subTimer = 0;
        this.audio.playDudPuff();
        this.audio.playQuack();
        this._spawnSmoke(px, py - 10, 0, -45, 18, 28, '#cbd5e1', 0.24, 1.3);
        this.spawnCaption(def.dudText, px, py - 34, '#f5c542', 15);
        const duck = this._allocProp();
        if (duck) {
          duck.kind = 'duck';
          duck.x = px; duck.y = py;
          duck.vx = (Math.random() - 0.5) * 110;
          duck.vy = -210;
          duck.angle = 0;
          duck.vAngle = 5.5;
          duck.maxLife = 1.8;
        }
        return;
      }
      // Surprise titanium salute + weeping willow crown!
      this.audio.playBoom(1.32);
      this.audio.speakMemeLine(popText, def.id, this.memes);
      this._triggerFlash(0.58);
      this.spawnArchetypeBurst(px, py, 'salute', def.colors, 1.35);
      this.spawnArchetypeBurst(px, py - 16, 'willow', ['#ffd43b', '#38bdf8'], 1.0);
      this.spawnCaption(def.blastText, px, py - 52, '#38bdf8', 20);
      this.spawnMemeCard(def.id, popText, px, py - 92);
      return;
    }

    if (def.type === 'kwitis') {
      cracker.phase = 'rocket';
      cracker.rocketVy = -540;
      this.audio.speakMemeLine(popText, def.id, this.memes);
      this.spawnCaption(def.launchText, px, py - 24, '#e879f9', 14);
      return;
    }

    if (def.type === 'manoy') {
      this.audio.playBoom(1.18);
      this.audio.playChaChing();
      this.audio.speakMemeLine(popText, def.id, this.memes);
      this._triggerFlash(0.48);
      this.spawnArchetypeBurst(px, py, 'chrysanthemum', def.colors, 1.25);
      this.spawnArchetypeBurst(px, py, 'peony_ring', ['#22d3ee', '#fff6e5'], 0.9);
      this.spawnConfetti(28);
      this.spawnCaption(def.blastText, px, py - 44, '#22d3ee', 19);
      this.spawnMemeCard(def.id, popText, px, py - 88);
    }
  }

  // ---- Buwaya AR (3D Sky Targets!) ----

  _spawnBuwayaTarget() {
    if (this.buwayaTargets.length >= 4) return;
    const isLandscape = this.width > this.height;
    const fromLeft = Math.random() < 0.5;
    const normX = fromLeft ? (isLandscape ? 0.2 : 0.2) : (isLandscape ? 0.68 : 0.8);
    const normY = 0.26 + Math.random() * 0.28;
    const wz = 18 + Math.random() * 6;
    const wp = this.gyro.unprojectToSky(normX, normY, this.width, this.height, wz);
    this.buwayaTargets.push({
      is3D: true,
      wx: wp.wx, wy: wp.wy, wz: wp.wz,
      flip: !fromLeft,
      phase: Math.random() * Math.PI * 2,
      state: 'peeking',
      wvx: 0, wvy: 0, wvz: 0,
      angle: 0, life: 0, quip: '',
    });
  }

  _checkBuwayaHits(bx, by, radius) {
    const quips = ['NO COMMENT!', 'SECRET!', 'MEDICAL LEAVE!', 'SUB JUDICE!'];
    for (const target of this.buwayaTargets) {
      if (target.state !== 'peeking') continue;
      const p = this.gyro.project3D(target.wx, target.wy, target.wz, this.width, this.height);
      if (p.visible && Math.hypot(p.x - bx, p.y - by) <= radius) {
        target.state = 'blasted';
        const dir = p.x >= bx ? 1 : -1;
        target.wvx = dir * (9 + Math.random() * 5);
        target.wvy = 10 + Math.random() * 5;
        target.wvz = 6;
        target.quip = quips[Math.floor(Math.random() * quips.length)];
        this.buwayaScore += 1;
        this.onBuwayaScore(this.buwayaScore);
        this.spawnCaption3D(target.quip, target.wx, target.wy + 1.8, target.wz, '#34d399', 16);
        this.audio.playChaChing();
      }
    }
  }

  // ---- Audio-Synced Show Runner (Zero Drift via audio.currentTime * 1000) ----

  _updateSyncedShow() {
    const show = this.syncedShow;
    if (!show) return;

    let elapsedMs = performance.now() - show.startedAt;
    if (
      show.audioEl &&
      !show.audioEl.paused &&
      show.audioEl.readyState >= 2 &&
      Number.isFinite(show.audioEl.currentTime) &&
      show.audioEl.currentTime > 0.04
    ) {
      elapsedMs = show.audioEl.currentTime * 1000;
    }

    const events = show.timeline.events;
    for (let i = 0; i < events.length; i++) {
      if (show.fired.has(i)) continue;
      const ev = events[i];
      if (elapsedMs >= ev.ms) {
        show.fired.add(i);
        const x = ev.x * this.width;
        const y = ev.y * this.height;

        if (ev.type === 'shell') {
          this.launchShell(
            (ev.fromX ?? ev.x) * this.width,
            (ev.fromY ?? 0.88) * this.height,
            x,
            y,
            {
              archetype: ev.archetype || 'chrysanthemum',
              colors: ev.colors || ['#ffd43b', '#fff6e5'],
              power: ev.power || 1,
              flightSec: ev.flightSec || 0.45,
            },
          );
        } else if (ev.type === 'fountain') {
          this.spawnFountain(x, y, ev.color || '#ffe066', ev.power || 1);
          if (!show.audioEl || show.audioEl.paused) this.audio.playCrackleBurst(3);
        } else if (ev.type === 'burst') {
          this.spawnArchetypeBurst(x, y, ev.archetype || 'chrysanthemum', ev.colors || ['#ffd43b', '#fff6e5'], ev.power || 0.9);
          if (!show.audioEl || show.audioEl.paused) this.audio.playBoom(0.55);
        } else if (ev.type === 'mega') {
          this.spawnArchetypeBurst(x, y, ev.archetype || 'salute', ev.colors || ['#ffd43b', '#fff6e5', '#ff3b30'], ev.power || 1.3);
          if (ev.archetype !== 'willow') {
            this.spawnArchetypeBurst(x, y, 'willow', [ev.colors?.[0] || '#ffd43b', '#fff6e5'], (ev.power || 1.2) * 0.72);
          }
          if (!show.audioEl || show.audioEl.paused) this.audio.playBoom(1.0);
        }

        if (ev.flash) this._triggerFlash(ev.flash);
        if (ev.confetti) this.spawnConfetti(show.isPacman ? 36 : 24);
        if (ev.props === 'rice') {
          for (let r = 0; r < 6; r++) {
            const p = this._allocProp();
            if (!p) break;
            p.kind = 'rice';
            p.x = x; p.y = y;
            p.vx = (Math.random() - 0.5) * 260;
            p.vy = -130 - Math.random() * 185;
            p.angle = Math.random() * Math.PI;
            p.vAngle = (Math.random() - 0.5) * 7;
            p.maxLife = 1.8 + Math.random() * 0.6;
          }
        }
        if (ev.caption) {
          this.spawnCaption(ev.caption, x, Math.min(y + 38, this.height * 0.36), '#ffe26a', ev.type === 'mega' ? 19 : 16);
        }
        if (ev.stickerPop) {
          if (show.isPacman) {
            this.onPacmanPeak();
          } else {
            this.spawnMemeCard(show.slotId, ev.caption, x, y + 62);
          }
        }
      }
    }

    // Update blocking truck + Snapchat caption bar (for Daplin Kol meme!)
    const tl = show.timeline;
    if (tl.truckStartMs != null && tl.truckEndMs != null) {
      const inTruck = elapsedMs >= tl.truckStartMs && elapsedMs <= tl.truckEndMs;
      const progress = Math.max(0, Math.min(1, (elapsedMs - tl.truckStartMs) / (tl.truckEndMs - tl.truckStartMs)));
      const customText = this.memes.getSlot(show.slotId)?.text || tl.snapchatText || 'daplin kol💔🥀';
      this.blockingTruck = {
        active: inTruck,
        progress,
        showBar: Boolean(tl.snapchatBar),
        text: customText,
        alpha: elapsedMs > tl.durationMs - 900 ? Math.max(0, (tl.durationMs - elapsedMs) / 900) : 1,
      };
      // Comedic payoff: when truck finishes passing, fireworks have ALREADY ENDED!
      if (!show.cutTriggered && elapsedMs >= tl.truckEndMs) {
        show.cutTriggered = true;
        this.shellCount = 0;
        this.glowCount = 0;
        // Fade remaining sparks super quickly into sad lingering grey smoke
        for (let k = 0; k < this.sparkCount; k++) {
          this.sparks[k].life = Math.max(this.sparks[k].life, this.sparks[k].maxLife * 0.88);
        }
        // Soft lingering empty-sky smoke haze
        for (let s = 0; s < 5; s++) {
          this._spawnSmoke(
            this.width * (0.18 + s * 0.16),
            this.height * (0.62 + (Math.random() - 0.5) * 0.16),
            (Math.random() - 0.5) * 14,
            -16 - Math.random() * 12,
            46 + Math.random() * 24,
            20,
            '#cbd5e1',
            0.22,
            4.5,
          );
        }
        // One tiny pathetic dying spark
        const sad = this._allocSpark(false);
        if (sad) {
          sad.x = this.width * 0.52;
          sad.y = this.height * 0.28;
          sad.vx = -6;
          sad.vy = 22;
          sad.maxLife = 1.1;
          sad.size = 1.4;
          sad.brightness = 0.55;
          sad.color = '#ffd43b';
          sad.r = 255; sad.g = 212; sad.b = 74;
          sad.gravity = 28; sad.drag = 0.99;
        }
      }
    }

    if (elapsedMs >= show.timeline.durationMs + 450) {
      this.syncedShow = null;
      this.blockingTruck = null;
    }
  }

  // ---- Simulation Tick ----

  update(dt) {
    this.timeSec += dt;
    this.gyro.update(dt);
    this._updateSyncedShow();

    this.shake = Math.max(0, this.shake - dt * 28);
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.4);
    this.ambient.intensity = Math.max(0, this.ambient.intensity - dt * 1.45);

    // Update placed paputok
    const remaining = [];
    for (const c of this.activeCrackers) {
      const pos = this.gyro.project(c.anchor, this.width, this.height, this.mode === 'pacman');
      c.elapsed += dt * 1000;
      c.wobble = Math.sin(c.elapsed * 0.05) * 2.6;

      if (c.phase === 'fuse') {
        const fuseFrac = Math.max(0, 1 - c.elapsed / c.fuseMs);
        if (Math.random() < 0.85) {
          const s = this._allocSpark();
          if (s) {
            const tipX = pos.x + (12 + 12 * fuseFrac) * pos.scale;
            const tipY = pos.y - (20 + 10 * fuseFrac) * pos.scale;
            const [r, g, b] = hexToRgb('#ffe066');
            s.x = tipX; s.y = tipY;
            s.vx = (Math.random() - 0.5) * 110;
            s.vy = -55 - Math.random() * 85;
            s.maxLife = 0.2 + Math.random() * 0.14;
            s.size = 1.6; s.brightness = 0.95;
            s.color = '#ffe066'; s.r = r; s.g = g; s.b = b;
            s.gravity = 240; s.drag = 0.94;
          }
        }
        if (c.elapsed >= c.fuseMs) {
          this._detonateCracker(c, pos.x, pos.y);
          if (c.phase === 'fuse') continue;
        }
        remaining.push(c);
      } else if (c.phase === 'dud_wait') {
        c.subTimer += dt;
        if (c.subTimer >= 0.85) {
          this._detonateCracker(c, pos.x, pos.y);
          continue;
        }
        remaining.push(c);
      } else if (c.phase === 'pork') {
        c.subTimer += dt;
        if (c.subTimer >= 0.34) {
          c.subTimer = 0;
          const label = c.def.bursts[c.subCount] || 'APPROVED!';
          const targetX = pos.x + (Math.random() - 0.5) * 170;
          const targetY = Math.max(this.height * 0.16, pos.y - 140 - c.subCount * 36);
          this.audio.playWhistle(0.32);
          this.launchShell(pos.x, pos.y - 20, targetX, targetY, {
            archetype: c.subCount % 2 === 0 ? 'peony_ring' : 'chrysanthemum',
            colors: c.def.colors,
            power: 0.86,
            flightSec: 0.36,
            caption: label,
          });
          c.subCount += 1;
          if (c.subCount >= c.def.bursts.length) {
            this.spawnMemeCard(c.def.id, c.def.voiceLine, pos.x, Math.max(130, pos.y - 94));
            continue;
          }
        }
        remaining.push(c);
      } else if (c.phase === 'dynasty') {
        c.subTimer += dt;
        if (c.subTimer >= 0.13) {
          c.subTimer = 0;
          const label = c.def.chainLabels[c.subCount % c.def.chainLabels.length];
          const ox = pos.x + (Math.random() - 0.5) * 110;
          const oy = pos.y + (Math.random() - 0.5) * 26;
          this.audio.playCrackleBurst(3);
          this._spawnGlow(ox, oy, 75, '#fff6e5', 0.12, 0.9);
          for (let k = 0; k < 14; k++) {
            const s = this._allocSpark();
            if (!s) break;
            const a = Math.random() * Math.PI * 2;
            const spd = 80 + Math.random() * 195;
            const col = k % 3 === 0 ? '#fff6e5' : k % 2 === 0 ? '#ff6b35' : '#ffd43b';
            const [r, g, b] = hexToRgb(col);
            s.x = ox; s.y = oy;
            s.vx = Math.cos(a) * spd;
            s.vy = Math.sin(a) * spd - 45;
            s.maxLife = 0.25 + Math.random() * 0.25;
            s.size = 1.8; s.brightness = 1;
            s.color = col; s.r = r; s.g = g; s.b = b;
            s.gravity = 280; s.drag = 0.94;
          }
          if (c.subCount % 3 === 0) {
            this._spawnSmoke(ox, oy - 6, (Math.random() - 0.5) * 18, -32, 18, 28, '#ffae00', 0.18, 1.8);
          }
          this.shake = Math.min(10, this.shake + 2.4);
          if (c.subCount % 4 === 0) {
            this.spawnCaption(label, ox, oy - 30, '#ffd43b', 16);
          }
          c.subCount += 1;
          if (c.subCount >= 22) {
            this._triggerFlash(0.4);
            this.audio.playBoom(1.1);
            this.spawnArchetypeBurst(pos.x, pos.y, 'salute', c.def.colors, 1.05);
            this.spawnMemeCard(c.def.id, c.def.voiceLine, pos.x, pos.y - 76);
            continue;
          }
        }
        remaining.push(c);
      } else if (c.phase === 'rocket') {
        c.rocketOffsetY += c.rocketVy * dt;
        const wobbleX = Math.sin(c.elapsed * 0.03) * 12;
        const ry = pos.y + c.rocketOffsetY;
        const rx = pos.x + wobbleX + c.rocketTilt * (-c.rocketOffsetY);
        for (let k = 0; k < 2; k++) {
          const s = this._allocSpark();
          if (!s) break;
          const [r, g, b] = hexToRgb(k === 0 ? '#fff6e5' : '#ffd43b');
          s.x = rx + (Math.random() - 0.5) * 4;
          s.y = ry + 16;
          s.vx = (Math.random() - 0.5) * 38;
          s.vy = 90 + Math.random() * 60;
          s.maxLife = 0.34; s.size = 2.0; s.brightness = 0.9;
          s.color = k === 0 ? '#fff6e5' : '#ffd43b';
          s.r = r; s.g = g; s.b = b;
          s.gravity = 90; s.drag = 0.96;
        }
        if (ry < this.height * 0.22) {
          this.audio.playBoom(1.18);
          this._triggerFlash(0.46);
          this.spawnArchetypeBurst(rx, ry, 'chrysanthemum', c.def.colors, 1.3);
          this.spawnArchetypeBurst(rx, ry, 'willow', ['#ffd43b', '#e879f9'], 0.85);
          this.spawnMemeCard(c.def.id, c.def.voiceLine, rx, Math.max(130, ry + 40));
          continue;
        }
        remaining.push(c);
      }
    }
    this.activeCrackers = remaining;

    // Update launching mortar shells (both 2D Pacman & 3D Launch-Into-Sky!)
    let i = 0;
    while (i < this.shellCount) {
      const sh = this.shells[i];
      sh.life += dt;

      if (sh.is3D) {
        sh.wx += sh.wvx * dt;
        sh.wy += sh.wvy * dt;
        sh.wz += sh.wvz * dt;
        sh.wvy -= 8.4 * dt;
        if (sh.corkscrew) {
          sh.corkPhase += dt * 16;
          sh.wx += Math.cos(sh.corkPhase) * 3.8 * dt;
        }
        sh.trailTimer += dt;
        if (sh.trailTimer >= 0.008) {
          sh.trailTimer = 0;
          for (let sub = 0; sub < 2; sub++) {
            const frac = sub * 0.5;
            const s = this._allocSpark(true);
            if (!s) break;
            const [r, g, b] = hexToRgb(sh.corkscrew ? '#f0abfc' : '#ffcf56');
            s.wx = sh.wx - sh.wvx * dt * frac;
            s.wy = sh.wy - sh.wvy * dt * frac;
            s.wz = sh.wz - sh.wvz * dt * frac;
            s.wvx = (Math.random() - 0.5) * 0.9;
            s.wvy = -0.6 + Math.random() * 0.8;
            s.wvz = (Math.random() - 0.5) * 0.9;
            s.maxLife = 0.28 + Math.random() * 0.14;
            s.size = 1.65; s.brightness = 0.88;
            s.color = sh.corkscrew ? '#f0abfc' : '#ffcf56';
            s.r = r; s.g = g; s.b = b;
            s.gravity = 2.2; s.drag = 0.93;
          }
        }
        if (sh.life >= sh.maxLife) {
          this._detonateShell3D(sh);
          this.shells[i] = this.shells[--this.shellCount];
          this.shells[this.shellCount] = sh;
          sh.active = false;
          continue;
        }
        i++;
        continue;
      }

      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.vy += 380 * dt;
      sh.trailTimer += dt;

      if (sh.trailTimer >= 0.018) {
        sh.trailTimer = 0;
        const s = this._allocSpark(false);
        if (s) {
          const [r, g, b] = hexToRgb('#ffcf56');
          s.x = sh.x; s.y = sh.y;
          s.vx = (Math.random() - 0.5) * 28;
          s.vy = 32 + Math.random() * 44;
          s.maxLife = 0.26 + Math.random() * 0.14;
          s.size = 1.6; s.brightness = 0.88;
          s.color = '#ffcf56'; s.r = r; s.g = g; s.b = b;
          s.gravity = 85; s.drag = 0.94;
        }
      }

      if (sh.life >= sh.maxLife) {
        this.spawnArchetypeBurst(sh.x, sh.y, sh.archetype, sh.colors, sh.power);
        if (sh.flash) this._triggerFlash(sh.flash);
        if (sh.caption) this.spawnCaption(sh.caption, sh.x, Math.max(76, sh.y - 26), sh.colors[0] || '#ffe26a', 16);
        if (sh.confetti) this.spawnConfetti(32);
        if (sh.stickerPop && this.mode === 'pacman') this.onPacmanPeak();
        // Swap-remove
        this.shells[i] = this.shells[--this.shellCount];
        this.shells[this.shellCount] = sh;
        sh.active = false;
        continue;
      }
      i++;
    }

    // Update sparks (ballistics + 2D/3D trail history + crossette split)
    i = 0;
    while (i < this.sparkCount) {
      const s = this.sparks[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.sparks[i] = this.sparks[--this.sparkCount];
        this.sparks[this.sparkCount] = s;
        s.active = false;
        continue;
      }

      const dragStep = Math.pow(s.drag, dt * 60);

      if (s.is3D) {
        const limit = Math.min(s.tLen, TRAIL_LEN - 1);
        for (let k = limit; k > 0; k--) {
          s.twx[k] = s.twx[k - 1];
          s.twy[k] = s.twy[k - 1];
          s.twz[k] = s.twz[k - 1];
        }
        s.twx[0] = s.wx;
        s.twy[0] = s.wy;
        s.twz[0] = s.wz;
        if (s.tLen < TRAIL_LEN) s.tLen++;

        s.wvx *= dragStep;
        s.wvy = s.wvy * dragStep - s.gravity * dt;
        s.wvz *= dragStep;
        s.wx += s.wvx * dt;
        s.wy += s.wvy * dt;
        s.wz += s.wvz * dt;

        if (s.splitAt > 0 && !s.splitDone && s.life / s.maxLife >= s.splitAt) {
          s.splitDone = true;
          this._spawnGlow3D(s.wx, s.wy, s.wz, 28, s.color, 0.14, 0.55);
          for (let m = 0; m < 5; m++) {
            const ms = this._allocSpark(true);
            if (!ms) break;
            const a = (Math.PI * 2 * m) / 5 + Math.random() * 0.4;
            ms.wx = s.wx; ms.wy = s.wy; ms.wz = s.wz;
            ms.wvx = s.wvx * 0.25 + Math.cos(a) * 3.8;
            ms.wvy = s.wvy * 0.25 + Math.sin(a) * 3.8;
            ms.wvz = s.wvz * 0.25 + (Math.random() - 0.5) * 3.2;
            ms.maxLife = 0.34 + Math.random() * 0.22;
            ms.size = 1.5; ms.brightness = 0.95;
            ms.color = '#fff6e5'; ms.r = 255; ms.g = 246; ms.b = 229;
            ms.gravity = 4.2; ms.drag = 0.92; ms.kind = 2;
          }
          if (this.audio && Math.random() < 0.2 && !this.syncedShow) {
            this.audio.playMicroCrackle?.();
          }
        }
        i++;
        continue;
      }

      // 2D trail path (Pacman Cam)
      const limit = Math.min(s.tLen, TRAIL_LEN - 1);
      for (let k = limit; k > 0; k--) {
        s.tx[k] = s.tx[k - 1];
        s.ty[k] = s.ty[k - 1];
      }
      s.tx[0] = s.x;
      s.ty[0] = s.y;
      if (s.tLen < TRAIL_LEN) s.tLen++;

      s.vx *= dragStep;
      s.vy = s.vy * dragStep + s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;

      // Secondary crossette micro-burst
      if (s.splitAt > 0 && !s.splitDone && s.life / s.maxLife >= s.splitAt) {
        s.splitDone = true;
        this._spawnGlow(s.x, s.y, 26, s.color, 0.14, 0.55);
        for (let m = 0; m < 5; m++) {
          const ms = this._allocSpark(false);
          if (!ms) break;
          const a = (Math.PI * 2 * m) / 5 + Math.random() * 0.4;
          const spd = 48 + Math.random() * 54;
          ms.x = s.x; ms.y = s.y;
          ms.vx = s.vx * 0.3 + Math.cos(a) * spd;
          ms.vy = s.vy * 0.3 + Math.sin(a) * spd;
          ms.maxLife = 0.28 + Math.random() * 0.22;
          ms.size = 1.4; ms.brightness = 0.95;
          ms.color = '#fff6e5'; ms.r = 255; ms.g = 246; ms.b = 229;
          ms.gravity = 120; ms.drag = 0.94;
          ms.kind = 2;
        }
        if (this.audio && Math.random() < 0.22 && !this.syncedShow) {
          this.audio.playMicroCrackle?.();
        }
      }
      i++;
    }

    // Update glow halos
    i = 0;
    while (i < this.glowCount) {
      const g = this.glows[i];
      g.life += dt;
      if (g.life >= g.maxLife) {
        this.glows[i] = this.glows[--this.glowCount];
        this.glows[this.glowCount] = g;
        g.active = false;
        continue;
      }
      const p = g.life / g.maxLife;
      g.r = g.maxR * (0.16 + 0.84 * (1 - Math.pow(1 - p, 2.2)));
      i++;
    }

    // Update smoke
    i = 0;
    while (i < this.smokeCount) {
      const sm = this.smoke[i];
      sm.life += dt;
      if (sm.life >= sm.maxLife) {
        this.smoke[i] = this.smoke[--this.smokeCount];
        this.smoke[this.smokeCount] = sm;
        sm.active = false;
        continue;
      }
      if (sm.is3D) {
        sm.wx += sm.wvx * dt;
        sm.wy += sm.wvy * dt;
        sm.wz += sm.wvz * dt;
      } else {
        sm.x += sm.vx * dt;
        sm.y += sm.vy * dt;
      }
      sm.r += sm.grow * dt;
      i++;
    }

    // Update props
    i = 0;
    while (i < this.propCount) {
      const p = this.props[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.props[i] = this.props[--this.propCount];
        this.props[this.propCount] = p;
        p.active = false;
        continue;
      }
      if (p.is3D) {
        p.wx += p.wvx * dt;
        p.wy += p.wvy * dt;
        p.wz += p.wvz * dt;
        p.wvy -= 7.2 * dt;
      } else {
        p.x += p.vx * dt + (p.kind === 'confetti' ? Math.sin(this.timeSec * 4 + p.wobble) * 18 * dt : 0);
        p.y += p.vy * dt;
        p.vy += (p.kind === 'confetti' ? 52 : 360) * dt;
      }
      p.angle += p.vAngle * dt;
      i++;
    }

    // Buwaya AR targets (3D world space)
    if (this.mode === 'buwaya') {
      this.buwayaSpawnTimer -= dt;
      if (this.buwayaSpawnTimer <= 0) {
        this._spawnBuwayaTarget();
        this.buwayaSpawnTimer = 2.4 + Math.random() * 1.4;
      }
      this.buwayaTargets = this.buwayaTargets.filter((t) => {
        t.phase += dt * 4;
        if (t.state === 'blasted') {
          t.life += dt;
          t.wx += t.wvx * dt;
          t.wy += t.wvy * dt;
          t.wz += t.wvz * dt;
          t.wvy -= 14 * dt;
          t.angle += 9.5 * dt;
          return t.life < 1.65;
        }
        return true;
      });
    }

    // Captions & meme cards
    this.captions = this.captions.filter((c) => {
      c.life += dt;
      if (c.is3D) {
        c.wy += c.vy * dt;
        c.vy *= 0.94;
      } else {
        c.y += c.vy * dt;
        c.vy *= 0.94;
      }
      return c.life < c.maxLife;
    });

    this.memeCards = this.memeCards.filter((m) => {
      m.life += dt;
      return m.life < m.maxLife;
    });
  }

  // ---- Render ----

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    ctx.save();
    if (this.shake > 0.1) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }

    // 1. Soft feathered volumetric smoke haze (2D + 3D perspective)
    for (let i = 0; i < this.smokeCount; i++) {
      const sm = this.smoke[i];
      const t = sm.life / sm.maxLife;
      let sx = sm.x, sy = sm.y, rad = sm.r, bright = 1;
      if (sm.is3D) {
        const pr = this.gyro.project3D(sm.wx, sm.wy, sm.wz, this.width, this.height);
        if (!pr.visible) continue;
        sx = pr.x; sy = pr.y; rad = sm.r * pr.scale; bright = pr.brightness;
      }
      const a = sm.alpha * Math.sin(Math.min(1, t * 4) * (Math.PI / 2)) * (1 - t) * bright;
      if (a <= 0.005) continue;
      const d = rad * 2.5;
      ctx.save();
      ctx.globalAlpha = Math.min(0.42, a * 1.45);
      ctx.drawImage(this.smokeSprite, sx - d / 2, sy - d / 2, d, d);
      ctx.restore();
    }

    // 2. Buwaya AR targets (3D world space!)
    for (const t of this.buwayaTargets) {
      const pr = this.gyro.project3D(t.wx, t.wy, t.wz, this.width, this.height);
      if (!pr.visible) continue;
      if (t.state === 'peeking') {
        const bob = Math.sin(t.phase) * 6 * pr.scale;
        drawBuwaya(ctx, pr.x, pr.y + bob, 68 * pr.scale, {
          flip: t.flip,
          chomp: 0.5 + 0.5 * Math.sin(t.phase * 1.4),
        });
      } else {
        drawBuwaya(ctx, pr.x, pr.y, 68 * pr.scale, { flip: t.flip, angle: t.angle, chomp: 1 });
      }
    }

    // 3. Placed physical paputok
    for (const c of this.activeCrackers) {
      const pos = this.gyro.project(c.anchor, this.width, this.height, this.mode === 'pacman');
      const wobbleX = c.phase === 'rocket' ? Math.sin(c.elapsed * 0.03) * 12 + c.rocketTilt * (-c.rocketOffsetY) : 0;
      this._drawPhysicalCracker(ctx, c, pos.x + wobbleX, pos.y + (c.rocketOffsetY || 0), pos.scale);
    }

    // 4. Additive pyrotechnic light layer (bloom halos, shockwave rings, shells, ribbon trails, spark cores)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Glow bloom halos
    for (let i = 0; i < this.glowCount; i++) {
      const g = this.glows[i];
      let gx = g.x, gy = g.y, gr = g.r, bright = 1;
      if (g.is3D) {
        const pr = this.gyro.project3D(g.wx, g.wy, g.wz, this.width, this.height);
        if (!pr.visible) continue;
        gx = pr.x; gy = pr.y; gr = g.r * pr.scale; bright = pr.brightness;
      }
      const t = g.life / g.maxLife;
      const a = Math.max(0, (1 - t) * (1 - t) * g.intensity * bright);
      if (a <= 0.01) continue;
      const sprite = this.glowAtlas.get(g.color);
      const d = gr * 2;
      ctx.globalAlpha = Math.min(1, a);
      ctx.drawImage(sprite, gx - gr, gy - gr, d, d);

      if (g.ring) {
        ctx.strokeStyle = g.color;
        ctx.globalAlpha = Math.max(0, (1 - t) * 0.55 * bright);
        ctx.lineWidth = Math.max(1, 3.2 * (1 - t));
        ctx.beginPath();
        ctx.arc(gx, gy, gr * 0.72, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Launching shells (3D shells scale naturally smaller as they race into the sky!)
    for (let i = 0; i < this.shellCount; i++) {
      const sh = this.shells[i];
      let sx = sh.x, sy = sh.y, sr = 14, bright = 1;
      if (sh.is3D) {
        const pr = this.gyro.project3D(sh.wx, sh.wy, sh.wz, this.width, this.height);
        if (!pr.visible) continue;
        sx = pr.x; sy = pr.y; sr = Math.max(6, 11 * pr.scale); bright = pr.brightness;
      }
      const sprite = this.glowAtlas.get('#fff6e5');
      ctx.globalAlpha = Math.min(1, 0.96 * bright);
      ctx.drawImage(sprite, sx - sr, sy - sr, sr * 2, sr * 2);
    }

    // Sparks with tapered ribbon trails & cooling color temperature
    ctx.lineCap = 'round';
    for (let i = 0; i < this.sparkCount; i++) {
      const s = this.sparks[i];
      const t = s.life / s.maxLife;
      let fade = t < 0.7 ? 1 - t * 0.35 : (1 - t) / 0.3 * 0.755;
      if (s.strobe && t > 0.36) {
        fade *= 0.25 + 0.75 * (Math.sin(this.timeSec * 36 + s.strobePhase) > 0.15 ? 1 : 0.12);
      }

      if (s.is3D) {
        const pr = this.gyro.project3D(s.wx, s.wy, s.wz, this.width, this.height);
        if (!pr.visible) continue;
        const alpha = Math.max(0, Math.min(1, fade * s.brightness * pr.brightness));
        if (alpha <= 0.02) continue;

        if (s.tLen >= 2) {
          const tailIdx = Math.min(s.tLen - 1, s.kind === 1 ? 6 : 4);
          ctx.strokeStyle = `rgba(${s.r}, ${s.g}, ${s.b}, ${(alpha * 0.65).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.7, s.size * pr.scale * (s.kind === 1 ? 0.95 : 0.78));
          ctx.beginPath();
          ctx.moveTo(pr.x, pr.y);
          for (let k = 0; k <= tailIdx; k++) {
            const tp = this.gyro.project3D(s.twx[k], s.twy[k], s.twz[k], this.width, this.height);
            if (tp.visible) ctx.lineTo(tp.x, tp.y);
          }
          ctx.stroke();
        }
        const sprite = this.glowAtlas.get(t < 0.18 ? '#fff6e5' : s.color);
        const glowR = Math.max(2.2, s.size * pr.scale * (s.kind === 1 ? 3.2 : 3.6));
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprite, pr.x - glowR, pr.y - glowR, glowR * 2, glowR * 2);
        continue;
      }

      const alpha = Math.max(0, Math.min(1, fade * s.brightness));
      if (alpha <= 0.02) continue;

      if (s.tLen >= 2) {
        const tailIdx = Math.min(s.tLen - 1, s.kind === 1 ? 6 : 4);
        ctx.strokeStyle = `rgba(${s.r}, ${s.g}, ${s.b}, ${(alpha * 0.62).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.8, s.size * (s.kind === 1 ? 0.95 : 0.78));
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        for (let k = 0; k <= tailIdx; k++) {
          ctx.lineTo(s.tx[k], s.ty[k]);
        }
        ctx.stroke();
      }

      const sprite = this.glowAtlas.get(t < 0.18 ? '#fff6e5' : s.color);
      const glowR = s.size * (s.kind === 1 ? 3.2 : 3.6);
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, s.x - glowR, s.y - glowR, glowR * 2, glowR * 2);
    }

    ctx.restore();

    // 5. Props (bills, crocs, stamps, duckies, rice bowls, confetti)
    for (let i = 0; i < this.propCount; i++) {
      const p = this.props[i];
      let px = p.x, py = p.y, sc = 1, bright = 1;
      if (p.is3D) {
        const pr = this.gyro.project3D(p.wx, p.wy, p.wz, this.width, this.height);
        if (!pr.visible) continue;
        px = pr.x; py = pr.y; sc = pr.scale; bright = pr.brightness;
      }
      const alpha = Math.max(0, Math.min(1, (1 - p.life / p.maxLife) * 2.1 * bright));
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.kind === 'bill') {
        drawPesoBill(ctx, px, py, p.angle, 0.96 * sc);
      } else if (p.kind === 'croc') {
        drawBuwaya(ctx, px, py, 42 * sc, { angle: p.angle, briefcase: false });
      } else if (p.kind === 'stamp') {
        drawStampBadge(ctx, px, py, p.text, p.color, p.angle, 1.04 * Math.max(0.75, Math.min(1.25, sc)));
      } else if (p.kind === 'duck') {
        drawRubberDuck(ctx, px, py, 36 * sc, p.angle);
      } else if (p.kind === 'rice') {
        drawRiceBowl(ctx, px, py, 28 * sc, p.angle);
      } else if (p.kind === 'confetti') {
        ctx.translate(px, py);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.62);
      }
      ctx.restore();
    }

    // 6. Refined Minimalist Meme Pop-Out Cards (world-anchored in AR modes)
    for (const m of this.memeCards) {
      let mx = m.x, my = m.y, depthScale = 1;
      if (m.is3D) {
        const pr = this.gyro.project3D(m.wx, m.wy, m.wz, this.width, this.height);
        if (!pr.visible) continue;
        mx = Math.max(106, Math.min(this.width - 106, pr.x));
        my = Math.max(110, Math.min(this.height - 175, pr.y));
        depthScale = Math.max(0.78, Math.min(1.12, pr.scale));
      }
      const t = m.life / m.maxLife;
      const enter = Math.min(1, t / 0.12);
      const scale = (0.92 + 0.08 * (1 - Math.pow(1 - enter, 3))) * depthScale;
      const alpha = t < 0.1 ? t / 0.1 : t > 0.78 ? (1 - t) / 0.22 : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(mx, my);
      ctx.scale(scale, scale);

      const cardW = 196;
      const cardH = m.img ? 78 : 56;
      ctx.fillStyle = 'rgba(12, 12, 16, 0.88)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 12);
      ctx.fill();
      ctx.stroke();

      if (m.img && m.img.complete && m.img.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(-cardW / 2 + 8, -cardH / 2 + 8, 62, 62, 8);
        ctx.clip();
        ctx.drawImage(m.img, -cardW / 2 + 8, -cardH / 2 + 8, 62, 62);
        ctx.restore();

        ctx.fillStyle = '#f5f5f7';
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        this._wrapText(ctx, m.text, -cardW / 2 + 78, -cardH / 2 + 12, cardW - 88, 14);
      } else {
        ctx.fillStyle = 'rgba(245, 197, 66, 0.16)';
        ctx.beginPath();
        ctx.roundRect(-cardW / 2 + 8, -cardH / 2 + 10, 36, 36, 8);
        ctx.fill();
        ctx.fillStyle = '#f5c542';
        ctx.font = '800 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(m.badge, -cardW / 2 + 26, 0);

        ctx.fillStyle = '#f5f5f7';
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        this._wrapText(ctx, m.text, -cardW / 2 + 52, -cardH / 2 + 13, cardW - 62, 14);
      }
      ctx.restore();
    }

    // 7. Crisp Floating Kinetic Captions
    for (const c of this.captions) {
      let cx = c.x, cy = c.y, sz = c.size;
      if (c.is3D) {
        const pr = this.gyro.project3D(c.wx, c.wy, c.wz, this.width, this.height);
        if (!pr.visible) continue;
        cx = Math.max(88, Math.min(this.width - 88, pr.x));
        cy = Math.max(76, Math.min(this.height - 140, pr.y));
        sz = Math.max(12, Math.min(24, c.size * pr.scale));
      }
      const t = c.life / c.maxLife;
      const alpha = t < 0.06 ? t / 0.06 : t > 0.72 ? (1 - t) / 0.28 : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = `800 ${sz}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
      ctx.shadowBlur = 10;
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.88)';
      ctx.fillStyle = c.color;
      ctx.strokeText(c.text, cx, cy);
      ctx.fillText(c.text, cx, cy);
      ctx.restore();
    }

    // 8. Subtle screen-edge illumination bounce from bright blasts
    if (this.flashAlpha > 0.01) {
      ctx.fillStyle = `rgba(255, 245, 224, ${(this.flashAlpha * 0.34).toFixed(3)})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // 9. Foreground Blocking Truck ("Daplin Kol") — drawn OVER fireworks so it truly blocks the view!
    if (this.blockingTruck) {
      if (this.blockingTruck.active) {
        drawBlockingTruck(ctx, this.width, this.height, this.blockingTruck.progress, this.timeSec);
      }
      if (this.blockingTruck.showBar) {
        drawSnapchatCaptionBar(ctx, this.width, this.height, this.blockingTruck.text, this.blockingTruck.alpha);
      }
    }

    ctx.restore();
  }

  _drawPhysicalCracker(ctx, c, x, y, scale) {
    ctx.save();
    ctx.translate(x + c.wobble, y);
    ctx.scale(scale, scale);

    const fuseFrac = c.phase === 'fuse' ? Math.max(0, 1 - c.elapsed / c.fuseMs) : 0;

    // Grounded contact shadow + warm ember bounce beneath active fuse
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(0, 22, 24, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (c.phase === 'fuse') {
      const ember = this.glowAtlas.get('#ffae00');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.28 + 0.14 * Math.sin(this.timeSec * 40);
      ctx.drawImage(ember, -34, -14, 68, 52);
      ctx.restore();
    }

    const t = c.def.type;
    if (t === 'manoy') {
      // Classic triangular Super Lolo / Triangulo
      ctx.fillStyle = '#141923';
      ctx.strokeStyle = c.def.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(24, 18);
      ctx.lineTo(-24, 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#22d3ee';
      ctx.font = '800 8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('JS', 0, 10);
    } else if (t === 'kwitis') {
      // Wooden stick + wrapped bottle rocket nosecone
      ctx.strokeStyle = '#c89b66';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.lineTo(0, 32);
      ctx.stroke();
      ctx.fillStyle = c.def.color;
      ctx.beginPath();
      ctx.roundRect(-8, -14, 16, 26, 3);
      ctx.fill();
      ctx.fillStyle = '#f5f5f7';
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.lineTo(10, -13);
      ctx.lineTo(-10, -13);
      ctx.closePath();
      ctx.fill();
    } else if (t === 'dynasty') {
      // Linked zig-zag sinturon / Judas Belt
      for (let k = -2; k <= 2; k++) {
        ctx.save();
        ctx.translate(k * 9, Math.abs(k) * 2 - 2);
        ctx.rotate(k % 2 === 0 ? -0.35 : 0.35);
        ctx.fillStyle = '#c92a2a';
        ctx.fillRect(-4, -11, 8, 22);
        ctx.fillStyle = '#ffd43b';
        ctx.fillRect(-4, -2, 8, 4);
        ctx.restore();
      }
    } else if (t === 'pork' || t === 'flood') {
      // Tapered vertical fountain / Roman candle tube
      ctx.fillStyle = c.def.color;
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-11, -18);
      ctx.lineTo(11, -18);
      ctx.lineTo(15, 20);
      ctx.lineTo(-15, 20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c.def.accent;
      ctx.fillRect(-12.5, -4, 25, 5);
    } else {
      // Wrapped cylindrical firecracker (Buwaya / Bossing Unli Rice)
      ctx.fillStyle = c.def.color;
      ctx.strokeStyle = c.def.accent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-14, -20, 28, 40, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(-14, -6, 28, 8);
    }

    // Dynamic burning fuse wire
    if (c.phase === 'fuse') {
      const tipX = 12 + 12 * fuseFrac;
      const tipY = -20 - 10 * fuseFrac;
      ctx.strokeStyle = '#d4a373';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(4, -19);
      ctx.quadraticCurveTo(10, -28, tipX, tipY);
      ctx.stroke();

      const hot = this.glowAtlas.get('#fff6e5');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(hot, tipX - 9, tipY - 9, 18, 18);
      ctx.restore();

      if (c.def.hypeText) {
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffe26a';
        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        ctx.lineWidth = 3.2;
        ctx.strokeText(c.def.hypeText, 0, -40);
        ctx.fillText(c.def.hypeText, 0, -40);
      }
    }

    ctx.restore();
  }

  _wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = String(text).split(/\s+/);
    let line = '';
    let row = 0;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, y + row * lineHeight);
        line = word;
        row += 1;
        if (row >= 3) break;
      } else {
        line = test;
      }
    }
    if (line && row < 3) ctx.fillText(line, x, y + row * lineHeight);
  }
}
