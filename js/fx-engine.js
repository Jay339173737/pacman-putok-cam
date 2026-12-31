// FXEngine v11: Cinematic, Reference-Matched, Object-Pooled Fireworks Engine
// Visual reference: Manny Pacquiao's original GenSan New Year video (pacman_raw.mp4):
// - Razor-sharp white-hot incandescent needle streaks (tail -> hot mid -> pure white tip + tight pinpoint head)
// - Multi-lobe organic volumetric smoke dynamically backlit by nearby gold / crimson / emerald explosions
// - 9-stage rocket launch sequence (ignition flare, spark spray, accel boost, elongated head, smoke/spark trail,
//   pre-detonation flash, multi-layer burst, crackling/crossette secondaries, falling embers & lit smoke)
// - 7 distinct pyrotechnic archetypes: chrysanthemum, willow, palm, peony_ring, salute, dahlia, triangulo
// - Exact audio.currentTime * 1000 synchronization for PACMAN CAM / DAPLIN / BOSSING UNLI RICE
// - Zero per-frame gradient allocations & fixed-capacity swap-remove pools for smooth Android performance

import { drawBuwaya, drawPesoBill, drawStampBadge, drawRubberDuck, drawRiceBowl, drawBlockingTruck, drawSnapchatCaptionBar } from './memes.js?v=12';

const TRAIL_LEN = 12;

const MAX_SPARKS = 1800;
const MAX_SHELLS = 52;
const MAX_GLOWS = 96;
const MAX_SMOKE = 128;
const MAX_PROPS = 120;

const PYRO_RGB = {
  '#fffdf5': [255, 253, 245],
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
  '#ff6d00': [255, 109, 0],
  '#ff6b35': [255, 107, 53],
  '#ff3b30': [255, 64, 54],
  '#ff4d4d': [255, 78, 72],
  '#ef4444': [239, 68, 68],
  '#b91c1c': [185, 28, 28],
  '#ff2d55': [255, 45, 85],
  '#ff5c8a': [255, 92, 138],
  '#ff9d94': [255, 160, 150],
  '#34d399': [52, 218, 156],
  '#6ee7b7': [110, 231, 183],
  '#a7f3d0': [167, 243, 208],
  '#10b981': [22, 196, 134],
  '#22c55e': [40, 206, 102],
  '#38bdf8': [56, 189, 248],
  '#22d3ee': [34, 211, 238],
  '#0ea5e9': [24, 168, 235],
  '#60a5fa': [96, 165, 250],
  '#a855f7': [178, 98, 248],
  '#c084fc': [198, 138, 252],
  '#e879f9': [232, 121, 249],
  '#f0abfc': [240, 171, 252],
  '#f472b6': [244, 114, 182],
  '#fb7185': [251, 113, 133],
  '#fb5607': [251, 100, 32],
  '#ffbe0b': [255, 192, 36],
  '#cbd5e1': [203, 213, 225],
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

// Physical color cooling target as incandescent metal/salt stars lose temperature
function coolingTarget(r, g, b) {
  // Warm golds cool to deep ember amber; reds cool to ruby; greens/cyans soften to pale mint/slate
  if (r > g && g > b * 1.15 && b < 140) {
    return [Math.max(150, Math.round(r * 0.96)), Math.round(g * 0.44), Math.round(b * 0.16)];
  }
  if (r > g * 1.4 && r > b * 1.3) {
    return [Math.round(r * 0.72), Math.round(g * 0.25), Math.round(b * 0.35)];
  }
  if (g > r * 1.2) {
    return [Math.round(r * 0.65 + 45), Math.min(240, Math.round(g * 0.85 + 25)), Math.round(b * 0.95 + 18)];
  }
  return [Math.round(r * 0.72), Math.round(g * 0.68), Math.round(b * 0.78)];
}

function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

// Sharp pinpoint star head + tight optical bloom (keeps individual sparks razor-crisp!)
class StarSpriteAtlas {
  constructor() {
    this.cache = new Map();
    this.size = 64;
  }

  get(hex) {
    const key = (hex || '#ffd43b').toLowerCase();
    let sprite = this.cache.get(key);
    if (sprite) return sprite;

    const [r, g, b] = hexToRgb(key);
    const c = document.createElement('canvas');
    c.width = this.size;
    c.height = this.size;
    const ctx = c.getContext('2d');
    const half = this.size / 2;

    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, 'rgba(255, 255, 250, 1)');
    grad.addColorStop(0.11, 'rgba(255, 252, 240, 0.96)');
    grad.addColorStop(0.22, `rgba(${Math.min(255, r + 40)}, ${Math.min(255, g + 40)}, ${Math.min(255, b + 40)}, 0.72)`);
    grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, 0.22)`);
    grad.addColorStop(0.72, `rgba(${r}, ${g}, ${b}, 0.04)`);
    grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0)`);

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.size, this.size);
    this.cache.set(key, c);
    return c;
  }
}

// Wide soft atmospheric bloom (ONLY for explosion core flashes, muzzle flares & backlit smoke scatter)
class SoftHaloAtlas {
  constructor() {
    this.cache = new Map();
    this.size = 96;
  }

  get(hex) {
    const key = (hex || '#ffd43b').toLowerCase();
    let sprite = this.cache.get(key);
    if (sprite) return sprite;

    const [r, g, b] = hexToRgb(key);
    const c = document.createElement('canvas');
    c.width = this.size;
    c.height = this.size;
    const ctx = c.getContext('2d');
    const half = this.size / 2;

    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, `rgba(${Math.min(255, r + 70)}, ${Math.min(255, g + 70)}, ${Math.min(255, b + 70)}, 0.92)`);
    grad.addColorStop(0.18, `rgba(${Math.min(255, r + 35)}, ${Math.min(255, g + 35)}, ${Math.min(255, b + 35)}, 0.56)`);
    grad.addColorStop(0.42, `rgba(${r}, ${g}, ${b}, 0.22)`);
    grad.addColorStop(0.72, `rgba(${r}, ${g}, ${b}, 0.06)`);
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

    this.glowAtlas = new StarSpriteAtlas();
    this.haloAtlas = new SoftHaloAtlas();
    const warmPalette = ['#fffdf5', '#fff6e5', '#ffd43b', '#ff9d1a', '#ff6d00', '#ff3b30', '#ff2d55', '#ff5c8a', '#34d399', '#6ee7b7', '#38bdf8', '#22d3ee', '#f472b6', '#c084fc', '#e879f9'];
    warmPalette.forEach((c) => {
      this.glowAtlas.get(c);
      this.haloAtlas.get(c);
    });

    // Organic multi-lobe cloud puff sprite (zero circular edge artifacts!)
    this.smokeSprite = this._createSmokeSprite();

    // Fixed-capacity pools (zero GC churn)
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
      trailLen: 8,
      life: 0, maxLife: 1,
      size: 2, brightness: 1,
      color: '#ffd43b', r: 255, g: 212, b: 74,
      coolR: 255, coolG: 109, coolB: 0,
      gravity: 150, dragRate: 2.2,
      windPhase: 0,
      strobe: false, strobePhase: 0,
      splitAt: 0, splitDone: false,
      crackleAt: 0, crackleDone: false,
      shedRate: 0, shedTimer: 0,
      kind: 0, // 0=star/needle, 1=willow/palm, 2=micro/ember, 3=comet_streak
    }));
    this.sparkCount = 0;

    this.shells = Array.from({ length: MAX_SHELLS }, () => ({
      active: false,
      is3D: false,
      x: 0, y: 0, prevX: 0, prevY: 0, vx: 0, vy: 0,
      wx: 0, wy: 0, wz: 6, prevWx: 0, prevWy: 0, prevWz: 6, wvx: 0, wvy: 0, wvz: 0,
      accelSec: 0.14,
      corkscrew: false, corkPhase: 0,
      targetY: 0,
      life: 0, maxLife: 1,
      archetype: 'chrysanthemum',
      colors: ['#ffd43b', '#fff6e5'],
      tailColor: '#ffcf56',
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
      smokeTimer: 0,
      gravity: 400,
    }));
    this.shellCount = 0;

    this.glows = Array.from({ length: MAX_GLOWS }, () => ({
      active: false,
      is3D: false,
      x: 0, y: 0,
      wx: 0, wy: 0, wz: 20,
      r: 20, maxR: 180,
      color: '#ffd43b',
      cr: 255, cg: 212, cb: 74,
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
      rot: 0, vRot: 0,
      life: 0, maxLife: 2.2,
      alpha: 0.18,
      litAmt: 0.45,
      litR: 255, litG: 220, litB: 150,
      litHex: '#ffd43b',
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

    this.activeCrackers = [];
    this.captions = [];
    this.memeCards = [];
    this.buwayaTargets = [];

    this.shake = 0;
    this.flashAlpha = 0;
    this.buwayaScore = 0;
    this.buwayaSpawnTimer = 0;
    this.perfLastFrameMs = 0;

    this.ambient = { x: 0.5, y: 0.3, r: 255, g: 200, b: 100, intensity: 0 };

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
        s.x *= sx; s.y *= sy;
        for (let k = 0; k < s.tLen; k++) {
          s.tx[k] *= sx; s.ty[k] *= sy;
        }
      }
      for (let i = 0; i < this.shellCount; i++) {
        const sh = this.shells[i];
        sh.x *= sx; sh.y *= sy;
        sh.prevX *= sx; sh.prevY *= sy;
        sh.targetY *= sy;
      }
      for (let i = 0; i < this.glowCount; i++) {
        this.glows[i].x *= sx; this.glows[i].y *= sy;
      }
      for (let i = 0; i < this.smokeCount; i++) {
        this.smoke[i].x *= sx; this.smoke[i].y *= sy;
      }
      for (let i = 0; i < this.propCount; i++) {
        this.props[i].x *= sx; this.props[i].y *= sy;
      }
      for (const c of this.captions) { c.x *= sx; c.y *= sy; }
      for (const m of this.memeCards) { m.x *= sx; m.y *= sy; }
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

  // Organic 6-lobe cloud puff sprite for natural billowing pyrotechnic smoke
  _createSmokeSprite() {
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');

    const lobes = [
      { x: 64, y: 64, r: 44, a: 0.42 },
      { x: 46, y: 58, r: 34, a: 0.34 },
      { x: 82, y: 56, r: 32, a: 0.32 },
      { x: 56, y: 80, r: 30, a: 0.28 },
      { x: 78, y: 78, r: 30, a: 0.26 },
      { x: 62, y: 42, r: 28, a: 0.26 },
    ];
    for (const l of lobes) {
      const grad = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
      grad.addColorStop(0.0, `rgba(218, 224, 236, ${l.a})`);
      grad.addColorStop(0.45, `rgba(196, 204, 220, ${(l.a * 0.52).toFixed(3)})`);
      grad.addColorStop(1.0, 'rgba(170, 180, 198, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    return c;
  }

  // ---- Pool allocation helpers (swap-remove, zero allocations) ----

  _allocSpark(is3D = false) {
    if (this.sparkCount >= MAX_SPARKS) return null;
    const s = this.sparks[this.sparkCount++];
    s.active = true;
    s.is3D = is3D;
    s.tLen = 0;
    s.trailLen = 8;
    s.life = 0;
    s.windPhase = Math.random() * Math.PI * 2;
    s.strobe = false;
    s.splitAt = 0;
    s.splitDone = false;
    s.crackleAt = 0;
    s.crackleDone = false;
    s.shedRate = 0;
    s.shedTimer = 0;
    s.kind = 0;
    return s;
  }

  _initSparkColor(s, hex) {
    const [r, g, b] = hexToRgb(hex);
    const [cr, cg, cb] = coolingTarget(r, g, b);
    s.color = hex;
    s.r = r; s.g = g; s.b = b;
    s.coolR = cr; s.coolG = cg; s.coolB = cb;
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
    sm.rot = Math.random() * Math.PI * 2;
    sm.vRot = (Math.random() - 0.5) * 0.28;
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
    sh.accelSec = 0.14;
    sh.corkscrew = false;
    sh.corkPhase = 0;
    sh.life = 0;
    sh.trailTimer = 0;
    sh.smokeTimer = 0;
    sh.flash = 0;
    sh.caption = null;
    sh.confetti = false;
    sh.stickerPop = false;
    sh.props = null;
    sh.def = null;
    sh.isDudStage = false;
    sh.tailColor = '#ffcf56';
    sh.gravity = is3D ? 8.4 : 400;
    return sh;
  }

  // ---- Glow & Lit Smoke Spawners ----

  _spawnGlow3D(wx, wy, wz, maxR, color, maxLife = 0.36, intensity = 1, ring = false) {
    const g = this._allocGlow(true);
    if (!g) return;
    const [cr, cg, cb] = hexToRgb(color || '#ffd43b');
    g.wx = wx; g.wy = wy; g.wz = wz;
    g.r = maxR * 0.14;
    g.maxR = maxR;
    g.color = color || '#ffd43b';
    g.cr = cr; g.cg = cg; g.cb = cb;
    g.maxLife = maxLife;
    g.intensity = intensity;
    g.ring = ring;
    this.haloAtlas.get(g.color);

    const p = this.gyro.project3D(wx, wy, wz, this.width, this.height);
    if (p.visible && intensity >= this.ambient.intensity * 0.8) {
      this.ambient.x = p.x / Math.max(1, this.width);
      this.ambient.y = p.y / Math.max(1, this.height);
      this.ambient.r = cr; this.ambient.g = cg; this.ambient.b = cb;
      this.ambient.intensity = Math.min(1, Math.max(this.ambient.intensity, intensity * 0.9));
    }
  }

  _spawnSmoke3D(wx, wy, wz, wvx, wvy, wvz, r, grow, colorHex, alpha = 0.22, maxLife = 2.8) {
    const sm = this._allocSmoke(true);
    if (!sm) return;
    const [cr, cg, cb] = hexToRgb(colorHex || '#fff6e5');
    sm.wx = wx; sm.wy = wy; sm.wz = wz;
    sm.wvx = wvx; sm.wvy = wvy; sm.wvz = wvz;
    sm.r = r; sm.grow = grow;
    sm.maxLife = maxLife; sm.alpha = alpha;
    sm.litR = cr; sm.litG = cg; sm.litB = cb;
    sm.litHex = (colorHex || '#fff6e5').toLowerCase();
    sm.litAmt = 0.56;
    this.haloAtlas.get(sm.litHex);
  }

  _spawnGlow(x, y, maxR, color, maxLife = 0.34, intensity = 1, ring = false) {
    const g = this._allocGlow(false);
    if (!g) return;
    const [cr, cg, cb] = hexToRgb(color || '#ffd43b');
    g.x = x; g.y = y;
    g.r = maxR * 0.14;
    g.maxR = maxR;
    g.color = color || '#ffd43b';
    g.cr = cr; g.cg = cg; g.cb = cb;
    g.life = 0;
    g.maxLife = maxLife;
    g.intensity = intensity;
    g.ring = ring;
    this.haloAtlas.get(g.color);

    if (intensity >= this.ambient.intensity * 0.85) {
      this.ambient.x = x / Math.max(1, this.width);
      this.ambient.y = y / Math.max(1, this.height);
      this.ambient.r = cr; this.ambient.g = cg; this.ambient.b = cb;
      this.ambient.intensity = Math.min(1, Math.max(this.ambient.intensity, intensity * 0.92));
    }
  }

  _spawnSmoke(x, y, vx, vy, r, grow, colorHex, alpha = 0.22, maxLife = 2.6) {
    const sm = this._allocSmoke(false);
    if (!sm) return;
    const [cr, cg, cb] = hexToRgb(colorHex || '#fff6e5');
    sm.x = x; sm.y = y;
    sm.vx = vx; sm.vy = vy;
    sm.r = r; sm.grow = grow;
    sm.maxLife = maxLife; sm.alpha = alpha;
    sm.litR = cr; sm.litG = cg; sm.litB = cb;
    sm.litHex = (colorHex || '#fff6e5').toLowerCase();
    sm.litAmt = 0.62;
    this.haloAtlas.get(sm.litHex);
  }

  spawnCaption3D(text, wx, wy, wz, color = '#ffe26a', size = 18) {
    this.captions.push({ is3D: true, wx, wy, wz, text, x: 0, y: 0, vy: 1.6, color, size, life: 0, maxLife: 1.75 });
  }

  spawnMemeCard3D(slotId, text, wx, wy, wz) {
    const img = this.memes.getImage(slotId);
    const slot = this.memes.getSlot(slotId);
    this.memeCards.push({
      is3D: true, wx, wy, wz, slotId, img,
      badge: slot?.label ? slot.label.slice(0, 2).toUpperCase() : 'FX',
      text: slot?.text || text || '',
      x: 0, y: 0, life: 0, maxLife: 2.55,
    });
  }

  // ---- 3D World-Space Sky Launch (Stages 1–6) ----

  launchSkyRocket(normX, normY, opts = {}) {
    const distance = opts.distance || (24 + Math.random() * 9);
    const target = opts.target || this.gyro.unprojectToSky(normX, Math.min(normY, 0.56), this.width, this.height, distance);
    const origin = this.gyro.getLaunchOrigin(normX, this.width, this.height, 6.2);
    const flightSec = opts.flightSec || 0.72;
    const grav = 8.4;
    const tailHex = opts.tailColor || (opts.colors?.[0] || '#ffcf56');

    // Stage 1–2: Bright ignition muzzle flash + directional spark spray + launch smoke puff
    this._spawnGlow3D(origin.wx, origin.wy, origin.wz, 68, '#fffdf5', 0.14, 1.0);
    this._spawnGlow3D(origin.wx, origin.wy, origin.wz, 130, tailHex, 0.28, 0.78);
    this._spawnSmoke3D(origin.wx, origin.wy, origin.wz, (Math.random() - 0.5) * 0.6, 1.2, 0.2, 26, 26, tailHex, 0.24, 1.8);
    for (let k = 0; k < 20; k++) {
      const s = this._allocSpark(true);
      if (!s) break;
      this._initSparkColor(s, k % 3 === 0 ? '#fffdf5' : k % 2 === 0 ? '#ffae00' : tailHex);
      s.wx = origin.wx; s.wy = origin.wy; s.wz = origin.wz;
      s.wvx = (Math.random() - 0.5) * 6.4;
      s.wvy = 2.0 + Math.random() * 5.2;
      s.wvz = 1.2 + Math.random() * 3.8;
      s.maxLife = 0.24 + Math.random() * 0.24;
      s.size = 1.45; s.brightness = 1;
      s.trailLen = 5;
      s.gravity = 9.2; s.dragRate = 2.8;
      s.kind = 2;
    }

    // Stage 3: Accelerating mortar / rocket shell
    const sh = this._allocShell(true);
    if (!sh) {
      this.spawnSkyBurst3D(target.wx, target.wy, target.wz, opts.archetype || 'chrysanthemum', opts.colors, opts.power || 1.0);
      return;
    }
    sh.wx = origin.wx; sh.wy = origin.wy; sh.wz = origin.wz;
    sh.prevWx = origin.wx; sh.prevWy = origin.wy; sh.prevWz = origin.wz;
    sh.wvx = (target.wx - origin.wx) / flightSec;
    sh.wvy = (target.wy - origin.wy + 0.5 * grav * flightSec * flightSec) / flightSec;
    sh.wvz = (target.wz - origin.wz) / flightSec;
    sh.maxLife = flightSec;
    sh.accelSec = Math.min(0.16, flightSec * 0.24);
    sh.gravity = grav;
    sh.archetype = opts.archetype || 'chrysanthemum';
    sh.colors = opts.colors || ['#ffd43b', '#fff6e5'];
    sh.tailColor = tailHex;
    sh.power = opts.power || 1.1;
    sh.color = sh.colors[0];
    sh.corkscrew = Boolean(opts.corkscrew);
    sh.corkPhase = Math.random() * Math.PI * 2;
    sh.flash = opts.flash || 0.35;
    sh.caption = opts.caption || null;
    sh.confetti = Boolean(opts.confetti);
    sh.def = opts.def || null;
    sh.isDudStage = Boolean(opts.isDudStage);

    if (this.audio && !this.syncedShow) {
      this.audio.playLaunchThump?.(0.85);
    }
  }

  // ---- True 3D Spherical Pyrotechnic Bursts (Stages 7–9) ----

  spawnSkyBurst3D(wx, wy, wz, archetype = 'chrysanthemum', colors = ['#ffd43b', '#fff6e5'], power = 1.0) {
    const primary = colors[0] || '#ffd43b';
    const secondary = colors[1] || '#fff6e5';
    const tertiary = colors[2] || secondary;

    // Soft optical bloom for explosion flash (zero artificial CAD shockwave circles)
    this._spawnGlow3D(wx, wy, wz, 92 * power, '#fffdf5', 0.14, 1.05);
    this._spawnGlow3D(wx, wy, wz, 240 * power, primary, 0.46, 0.74, false);

    const tiltX = (Math.random() - 0.5) * 0.85;
    const tiltZ = (Math.random() - 0.5) * 0.85;
    const cosTX = Math.cos(tiltX), sinTX = Math.sin(tiltX);
    const cosTZ = Math.cos(tiltZ), sinTZ = Math.sin(tiltZ);

    const baseCount = archetype === 'palm' ? 62 : archetype === 'salute' ? 98 : archetype === 'willow' ? 84 : archetype === 'dahlia' ? 44 : archetype === 'triangulo' ? 78 : 74;
    const count = Math.round(baseCount * Math.min(1.25, power));

    for (let i = 0; i < count; i++) {
      const s = this._allocSpark(true);
      if (!s) break;

      const u = Math.random() * 2 - 1;
      const phi = Math.random() * Math.PI * 2;
      const sinTheta = Math.sqrt(Math.max(0, 1 - u * u));
      let dx = sinTheta * Math.cos(phi);
      let dy = u;
      let dz = sinTheta * Math.sin(phi);

      let speed = (13.5 + Math.random() * 4.5) * power;
      let col = i % 3 === 0 ? tertiary : i % 2 === 0 ? primary : secondary;
      let dragRate = 1.95;
      let grav = 5.4;
      let life = 1.18 + Math.random() * 0.72;
      let size = 1.85 + Math.random() * 1.1;
      let kind = 0;
      let trailLen = 9;
      let splitAt = 0;
      let crackleAt = 0;
      let shedRate = 0;

      if (archetype === 'palm') {
        // Thick blazing Pacman finale needle palm with organic length/velocity variation
        const thick = i < count * 0.72;
        speed = (thick ? 11.5 + Math.random() * 12.5 : 4.8 + Math.random() * 6.8) * power;
        col = i % 3 === 0 ? '#fffdf5' : primary;
        dragRate = thick ? 2.0 + Math.random() * 0.55 : 2.5;
        grav = thick ? 4.4 + Math.random() * 1.2 : 5.2;
        life = (thick ? 0.98 : 0.72) + Math.random() * 0.95;
        size = thick ? 1.85 + Math.random() * 0.9 : 1.25;
        trailLen = 12;
        kind = 1;
        crackleAt = i % 4 === 0 ? 0.58 + Math.random() * 0.26 : 0;
        shedRate = thick && i % 2 === 0 ? 0.085 : 0;
      } else if (archetype === 'willow') {
        speed = (10.5 + Math.random() * 6.5) * power;
        col = i % 5 === 0 ? '#fff3c4' : primary;
        dragRate = 2.65;
        grav = 4.6;
        life = 1.85 + Math.random() * 1.05;
        size = 1.85 + Math.random() * 0.85;
        trailLen = 12;
        kind = 1;
        shedRate = i % 3 === 0 ? 0.11 : 0;
        s.strobe = Math.random() < 0.28;
        s.strobePhase = Math.random() * 20;
      } else if (archetype === 'dahlia') {
        speed = (16.5 + Math.random() * 6.0) * power;
        col = i % 3 === 0 ? secondary : primary;
        dragRate = 1.65;
        grav = 5.0;
        life = 1.25 + Math.random() * 0.6;
        size = 2.4 + Math.random() * 1.1;
        trailLen = 10;
        s.strobe = i % 4 === 0;
        s.strobePhase = Math.random() * 22;
      } else if (archetype === 'triangulo') {
        if (i < count * 0.58) {
          const idx = i;
          const total = Math.floor(count * 0.58);
          const edge = Math.floor((idx / total) * 3);
          const segT = ((idx / total) * 3) - edge;
          const a1 = -Math.PI / 2 + (edge * Math.PI * 2) / 3;
          const a2 = -Math.PI / 2 + ((edge + 1) * Math.PI * 2) / 3;
          dx = Math.cos(a1) * (1 - segT) + Math.cos(a2) * segT;
          dy = Math.sin(a1) * (1 - segT) + Math.sin(a2) * segT;
          dz = (Math.random() - 0.5) * 0.14;
          const dl = Math.hypot(dx, dy, dz) || 1;
          dx /= dl; dy /= dl; dz /= dl;
          speed = (14.2 + (Math.random() - 0.5) * 1.2) * power;
          col = edge === 0 ? primary : edge === 1 ? secondary : tertiary;
          trailLen = 9;
          crackleAt = idx % 5 === 0 ? 0.68 + Math.random() * 0.16 : 0;
        } else {
          speed = (4.8 + Math.random() * 5.2) * power;
          col = '#fff6e5';
          trailLen = 6;
          s.strobe = true;
          s.strobePhase = Math.random() * 26;
        }
      } else if (archetype === 'peony_ring') {
        if (i < count * 0.62) {
          const a = (Math.PI * 2 * i) / (count * 0.62) + (Math.random() - 0.5) * 0.14;
          const lx = Math.cos(a);
          const ly = Math.sin(a);
          const lz = (Math.random() - 0.5) * 0.16;
          // Apply random 3D tilt so ring reads naturally in perspective!
          const ty = ly * cosTX - lz * sinTX;
          const tz = ly * sinTX + lz * cosTX;
          dx = lx * cosTZ - ty * sinTZ;
          dy = lx * sinTZ + ty * cosTZ;
          dz = tz;
          speed = (12.8 + (Math.random() - 0.5) * 3.4) * power;
          col = primary;
          trailLen = 9;
          splitAt = i % 2 === 0 ? 0.5 + Math.random() * 0.16 : 0;
        } else {
          speed = (4.6 + Math.random() * 4.4) * power;
          col = secondary;
          trailLen = 6;
          s.strobe = true;
          s.strobePhase = Math.random() * 24;
        }
      } else if (archetype === 'salute') {
        speed = (10.5 + Math.pow(Math.random(), 0.72) * 15.5) * power;
        col = colors[i % colors.length];
        dragRate = 2.1;
        trailLen = 10;
        s.strobe = i % 3 === 0;
        s.strobePhase = Math.random() * 18;
        crackleAt = i % 5 === 0 ? 0.56 + Math.random() * 0.25 : 0;
      } else {
        // Multi-layer chrysanthemum with crackling tips
        const layer = i % 4 === 0 ? 0.52 + Math.random() * 0.18 : 0.92 + Math.random() * 0.22;
        speed = 14.5 * power * layer;
        trailLen = layer > 0.8 ? 10 : 6;
        s.strobe = Math.random() < 0.2;
        s.strobePhase = Math.random() * 20;
        splitAt = i % 10 === 0 ? 0.58 + Math.random() * 0.14 : 0;
        crackleAt = i % 7 === 0 ? 0.68 + Math.random() * 0.16 : 0;
      }

      this._initSparkColor(s, col);
      s.wx = wx; s.wy = wy; s.wz = wz;
      s.wvx = dx * speed;
      s.wvy = dy * speed + (archetype === 'willow' || archetype === 'palm' ? 1.8 : 0);
      s.wvz = dz * speed;
      s.maxLife = life;
      s.size = size;
      s.brightness = 0.86 + Math.random() * 0.28;
      s.gravity = grav;
      s.dragRate = dragRate;
      s.trailLen = trailLen;
      s.kind = kind;
      s.splitAt = splitAt;
      s.crackleAt = crackleAt;
      s.shedRate = shedRate;
    }

    // Offset organic billowing smoke plumes (avoids a single flat sphere)
    for (let smi = 0; smi < 3; smi++) {
      this._spawnSmoke3D(
        wx + (Math.random() - 0.5) * 2.8,
        wy + (Math.random() - 0.5) * 1.8,
        wz + (Math.random() - 0.5) * 1.5,
        (Math.random() - 0.5) * 0.9,
        0.7 + Math.random() * 0.8,
        0,
        (22 + Math.random() * 16) * power,
        36 + Math.random() * 14,
        smi === 0 ? primary : '#fff6e5',
        0.14 + Math.random() * 0.06,
        2.8 + Math.random() * 0.8,
      );
    }

    this.shake = Math.min(12, this.shake + 4.0 * power);
    if (this.mode === 'buwaya') {
      const p = this.gyro.project3D(wx, wy, wz, this.width, this.height);
      if (p.visible) this._checkBuwayaHits(p.x, p.y, 175 * power);
    }
  }

  _detonateShell3D(sh) {
    const { wx, wy, wz, def } = sh;
    if (sh.isDudStage && def) {
      this.audio.playDudPuff();
      this.audio.playQuack();
      this._spawnSmoke3D(wx, wy, wz, 0, 1.4, 0, 30, 38, '#cbd5e1', 0.28, 1.8);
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
        this.audio.playBoom(1.38);
        this.audio.speakMemeLine(popText, def.id, this.memes);
        this._triggerFlash(0.58);
        this.spawnSkyBurst3D(wx, wy + 1.6, wz, 'salute', def.colors, 1.4);
        this.spawnSkyBurst3D(wx, wy + 2.2, wz, 'willow', ['#ffd43b', '#38bdf8'], 1.05);
        this.spawnCaption3D(def.blastText, wx, wy + 3.4, wz, '#38bdf8', 20);
        this.spawnMemeCard3D(def.id, popText, wx, wy - 0.6, wz);
      }, 820);
      return;
    }

    this.audio.playBoom(sh.power >= 1.2 ? 1.22 : 0.94);
    this.spawnSkyBurst3D(wx, wy, wz, sh.archetype, sh.colors, sh.power);
    if (sh.flash) this._triggerFlash(sh.flash);
    if (sh.caption) this.spawnCaption3D(sh.caption, wx, wy + 2.4, wz, sh.colors[0] || '#ffe26a', 17);
    if (sh.confetti) this.spawnConfetti(32);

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
        this.spawnSkyBurst3D(wx, wy, wz, 'willow', ['#ffd43b', '#e879f9'], 0.96);
        this.audio.speakMemeLine(popText, def.id, this.memes);
        this.spawnMemeCard3D(def.id, popText, wx, wy - 1.2, wz);
      } else if (def.type === 'manoy') {
        this.audio.playChaChing();
        this.spawnSkyBurst3D(wx, wy, wz, 'willow', ['#ffd43b', '#22d3ee'], 0.92);
        this.audio.speakMemeLine(popText, def.id, this.memes);
        this.spawnCaption3D(def.blastText, wx, wy + 2.6, wz, '#22d3ee', 20);
        this.spawnMemeCard3D(def.id, popText, wx, wy - 1.2, wz);
      }
    }
  }

  // ---- 2D Launch Shell (PACMAN CAM & synced shows) ----

  launchShell(startX, startY, targetX, targetY, opts = {}) {
    const sh = this._allocShell(false);
    if (!sh) {
      this.spawnArchetypeBurst(targetX, targetY, opts.archetype || 'chrysanthemum', opts.colors, opts.power || 1);
      return;
    }
    const flightTime = Math.max(0.32, Math.min(0.72, opts.flightSec || 0.48));
    const grav = 410;
    sh.x = startX; sh.y = startY;
    sh.prevX = startX; sh.prevY = startY;
    sh.vx = (targetX - startX) / flightTime;
    sh.vy = (targetY - startY - 0.5 * grav * flightTime * flightTime) / flightTime;
    sh.targetY = targetY;
    sh.maxLife = flightTime;
    sh.accelSec = Math.min(0.14, flightTime * 0.25);
    sh.gravity = grav;
    sh.archetype = opts.archetype || 'chrysanthemum';
    sh.colors = opts.colors || ['#ffd43b', '#fff6e5'];
    sh.tailColor = opts.tailColor || sh.colors[0] || '#ffcf56';
    sh.power = opts.power || 1;
    sh.color = sh.colors[0] || '#fff6e5';
    sh.flash = opts.flash || 0;
    sh.caption = opts.caption || null;
    sh.confetti = Boolean(opts.confetti);
    sh.stickerPop = Boolean(opts.stickerPop);
    sh.props = opts.props || null;

    // Launch muzzle flare + backlit smoke puff
    this._spawnGlow(startX, startY, 62 * sh.power, '#fffdf5', 0.14, 0.85);
    this._spawnGlow(startX, startY, 125 * sh.power, sh.tailColor, 0.26, 0.65);
    this._spawnSmoke(startX, startY - 12, (Math.random() - 0.5) * 18, -32, 26 * sh.power, 32, sh.tailColor, 0.22, 2.1);
  }

  // ---- 2D Realistic Archetype Bursts (Needle Streaks + Dynamic Lit Smoke) ----

  spawnArchetypeBurst(x, y, archetype = 'chrysanthemum', colors = ['#ffd43b', '#fff6e5'], power = 1.0) {
    const scale = Math.min(1.65, Math.max(0.72, Math.min(this.width, this.height) / 470));
    const p = power * scale;
    const primary = colors[0] || '#ffd43b';
    const secondary = colors[1] || '#fff6e5';
    const tertiary = colors[2] || secondary;

    // Soft optical bloom for explosion flash (zero artificial CAD shockwave circles)
    this._spawnGlow(x, y, 96 * p, '#fffdf5', 0.14, 1.05);
    this._spawnGlow(x, y, 255 * p, primary, 0.48, 0.72, false);

    if (archetype === 'palm') {
      // Authentic Pacman finale giant blazing needle palm with organic asymmetric lengths
      const count = Math.round(68 * Math.min(1.3, power));
      for (let i = 0; i < count; i++) {
        const s = this._allocSpark(false);
        if (!s) break;
        const thick = i < count * 0.72;
        const theta = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.24;
        const spd = (thick ? 155 + Math.random() * 225 : 65 + Math.random() * 115) * p;
        const col = i % 3 === 0 ? '#fffdf5' : i % 5 === 0 ? secondary : primary;
        this._initSparkColor(s, col);
        s.x = x; s.y = y;
        s.vx = Math.cos(theta) * spd;
        s.vy = Math.sin(theta) * spd * 0.94 - 16 * p;
        s.maxLife = (thick ? 0.92 : 0.68) + Math.random() * 0.95;
        s.size = thick ? 1.85 + Math.random() * 0.9 : 1.3;
        s.brightness = 0.88 + Math.random() * 0.26;
        s.gravity = thick ? 124 + Math.random() * 34 : 155;
        s.dragRate = thick ? 1.95 + Math.random() * 0.55 : 2.55;
        s.trailLen = thick ? 12 : 7;
        s.kind = 1;
        s.crackleAt = i % 4 === 0 ? 0.58 + Math.random() * 0.26 : 0;
        s.shedRate = thick && i % 2 === 0 ? 0.085 : 0;
      }
      for (let smi = 0; smi < 4; smi++) {
        this._spawnSmoke(
          x + (Math.random() - 0.5) * 68 * p,
          y + (Math.random() - 0.5) * 44 * p,
          (Math.random() - 0.5) * 26,
          -14 - Math.random() * 18,
          (24 + Math.random() * 20) * p,
          38 + Math.random() * 14,
          smi % 2 === 0 ? primary : secondary,
          0.14 + Math.random() * 0.07,
          3.0 + Math.random() * 0.7,
        );
      }
    } else if (archetype === 'willow') {
      const count = Math.round(78 * Math.min(1.25, power));
      for (let i = 0; i < count; i++) {
        const s = this._allocSpark(false);
        if (!s) break;
        const theta = Math.random() * Math.PI * 2;
        const elev = Math.acos(2 * Math.random() - 1);
        const shellSpeed = Math.sin(elev) * 0.68 + 0.32;
        const spd = (170 + Math.random() * 145) * p * shellSpeed;
        const col = i % 5 === 0 ? '#fff3c4' : primary;
        this._initSparkColor(s, col);
        s.x = x; s.y = y;
        s.vx = Math.cos(theta) * spd * (0.9 + Math.random() * 0.2);
        s.vy = Math.sin(theta) * spd * 0.85 - 28 * p;
        s.maxLife = 1.55 + Math.random() * 0.95;
        s.size = 1.9 + Math.random() * 0.95;
        s.brightness = 0.82 + Math.random() * 0.25;
        s.gravity = 132;
        s.dragRate = 2.65;
        s.trailLen = 12;
        s.shedRate = i % 3 === 0 ? 0.11 : 0;
        s.strobe = Math.random() < 0.26;
        s.strobePhase = Math.random() * 20;
        s.kind = 1;
      }
      this._spawnSmoke(x, y, (Math.random() - 0.5) * 14, -18, 34 * p, 44, primary, 0.22, 2.8);
      this._spawnSmoke(x + 14, y - 6, 12, -24, 26 * p, 38, '#fff6e5', 0.14, 2.4);
    } else if (archetype === 'dahlia') {
      const count = Math.round(42 * Math.min(1.25, power));
      for (let i = 0; i < count; i++) {
        const s = this._allocSpark(false);
        if (!s) break;
        const theta = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
        const spd = (240 + Math.random() * 105) * p;
        this._initSparkColor(s, i % 3 === 0 ? secondary : primary);
        s.x = x; s.y = y;
        s.vx = Math.cos(theta) * spd;
        s.vy = Math.sin(theta) * spd * 0.95;
        s.maxLife = 1.15 + Math.random() * 0.45;
        s.size = 2.4 + Math.random() * 1.1;
        s.brightness = 1.0;
        s.gravity = 140;
        s.dragRate = 1.68;
        s.trailLen = 10;
        s.strobe = i % 4 === 0;
        s.strobePhase = Math.random() * 22;
      }
      this._spawnSmoke(x, y, 0, -16, 28 * p, 36, primary, 0.18, 2.3);
    } else if (archetype === 'triangulo') {
      const outer = Math.round(42 * Math.min(1.25, power));
      for (let i = 0; i < outer; i++) {
        const s = this._allocSpark(false);
        if (!s) break;
        const edge = Math.floor((i / outer) * 3);
        const segT = ((i / outer) * 3) - edge;
        const a1 = -Math.PI / 2 + (edge * Math.PI * 2) / 3;
        const a2 = -Math.PI / 2 + ((edge + 1) * Math.PI * 2) / 3;
        const dx = Math.cos(a1) * (1 - segT) + Math.cos(a2) * segT;
        const dy = Math.sin(a1) * (1 - segT) + Math.sin(a2) * segT;
        const spd = (235 + (Math.random() - 0.5) * 18) * p;
        this._initSparkColor(s, edge === 0 ? primary : edge === 1 ? secondary : tertiary);
        s.x = x; s.y = y;
        s.vx = dx * spd;
        s.vy = dy * spd;
        s.maxLife = 1.05 + Math.random() * 0.28;
        s.size = 2.2; s.brightness = 1.0;
        s.gravity = 145; s.dragRate = 1.9;
        s.trailLen = 9;
        s.crackleAt = i % 5 === 0 ? 0.68 : 0;
      }
      const inner = Math.round(24 * Math.min(1.25, power));
      for (let i = 0; i < inner; i++) {
        const s = this._allocSpark(false);
        if (!s) break;
        const a = Math.random() * Math.PI * 2;
        const spd = (70 + Math.random() * 85) * p;
        this._initSparkColor(s, '#fff6e5');
        s.x = x; s.y = y;
        s.vx = Math.cos(a) * spd; s.vy = Math.sin(a) * spd;
        s.maxLife = 0.65 + Math.random() * 0.35;
        s.size = 1.75; s.brightness = 0.95;
        s.gravity = 125; s.dragRate = 2.3;
        s.trailLen = 6; s.strobe = true; s.strobePhase = Math.random() * 25;
      }
      this._spawnSmoke(x, y, 0, -16, 28 * p, 38, primary, 0.2, 2.3);
    } else if (archetype === 'peony_ring') {
      const outerCount = Math.round(38 * Math.min(1.25, power));
      for (let i = 0; i < outerCount; i++) {
        const s = this._allocSpark(false);
        if (!s) break;
        const a = (Math.PI * 2 * i) / outerCount + (Math.random() - 0.5) * 0.16;
        const spd = (232 + (Math.random() - 0.5) * 62) * p;
        this._initSparkColor(s, primary);
        s.x = x; s.y = y;
        s.vx = Math.cos(a) * spd;
        s.vy = Math.sin(a) * spd * 0.94;
        s.maxLife = 0.88 + Math.random() * 0.42;
        s.size = 1.9 + Math.random() * 0.8;
        s.brightness = 0.96;
        s.gravity = 152; s.dragRate = 1.9;
        s.trailLen = 9;
        s.splitAt = i % 2 === 0 ? 0.5 + Math.random() * 0.16 : 0;
      }
      const innerCount = Math.round(30 * Math.min(1.25, power));
      for (let i = 0; i < innerCount; i++) {
        const s = this._allocSpark(false);
        if (!s) break;
        const a = Math.random() * Math.PI * 2;
        const spd = (65 + Math.random() * 110) * p;
        this._initSparkColor(s, secondary);
        s.x = x; s.y = y;
        s.vx = Math.cos(a) * spd; s.vy = Math.sin(a) * spd;
        s.maxLife = 0.68 + Math.random() * 0.35;
        s.size = 1.85 + Math.random() * 0.9;
        s.brightness = 0.95;
        s.gravity = 130; s.dragRate = 2.25;
        s.trailLen = 6; s.strobe = true; s.strobePhase = Math.random() * 25;
      }
      this._spawnGlow(x, y, 128 * p, secondary, 0.28, 0.58, false);
      this._spawnSmoke(x, y, 0, -16, 26 * p, 38, primary, 0.15, 2.5);
    } else if (archetype === 'salute') {
      this._spawnGlow(x, y, 270 * p, '#fffdf5', 0.2, 1.02);
      this._spawnGlow(x, y, 200 * p, primary, 0.46, 0.72, false);
      const count = Math.round(96 * Math.min(1.25, power));
      for (let i = 0; i < count; i++) {
        const s = this._allocSpark(false);
        if (!s) break;
        const a = Math.random() * Math.PI * 2;
        const spd = (120 + Math.pow(Math.random(), 0.72) * 310) * p;
        this._initSparkColor(s, colors[i % colors.length]);
        s.x = x; s.y = y;
        s.vx = Math.cos(a) * spd;
        s.vy = Math.sin(a) * spd - 14;
        s.maxLife = 0.82 + Math.random() * 0.98;
        s.size = 1.75 + Math.random() * 1.4;
        s.brightness = 0.88 + Math.random() * 0.3;
        s.gravity = 162; s.dragRate = 2.15;
        s.trailLen = 10;
        s.strobe = i % 3 === 0;
        s.strobePhase = Math.random() * 18;
        s.crackleAt = i % 5 === 0 ? 0.56 + Math.random() * 0.25 : 0;
      }
      for (let k = 0; k < 3; k++) {
        this._spawnSmoke(
          x + (Math.random() - 0.5) * 42,
          y + (Math.random() - 0.5) * 24,
          (Math.random() - 0.5) * 24,
          -20 - Math.random() * 18,
          36 * p, 48, primary, 0.24, 3.0,
        );
      }
    } else {
      // Classic layered chrysanthemum with razor-sharp needles + crackling tips
      const count = Math.round(70 * Math.min(1.25, power));
      for (let i = 0; i < count; i++) {
        const s = this._allocSpark(false);
        if (!s) break;
        const theta = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.16;
        const radialLayer = i % 4 === 0 ? 0.5 + Math.random() * 0.18 : 0.88 + Math.random() * 0.24;
        const spd = 258 * p * radialLayer;
        const col = i % 4 === 0 ? tertiary : i % 2 === 0 ? primary : secondary;
        this._initSparkColor(s, col);
        s.x = x; s.y = y;
        s.vx = Math.cos(theta) * spd;
        s.vy = Math.sin(theta) * spd * 0.96;
        s.maxLife = 0.9 + Math.random() * 0.62;
        s.size = 1.75 + Math.random() * 1.1;
        s.brightness = 0.86 + Math.random() * 0.24;
        s.gravity = 148; s.dragRate = 1.98;
        s.trailLen = radialLayer > 0.8 ? 10 : 6;
        s.strobe = Math.random() < 0.22;
        s.strobePhase = Math.random() * 20;
        s.splitAt = i % 10 === 0 ? 0.58 + Math.random() * 0.14 : 0;
        s.crackleAt = i % 7 === 0 ? 0.68 + Math.random() * 0.16 : 0;
      }
      this._spawnSmoke(x, y, (Math.random() - 0.5) * 16, -20, 30 * p, 40, primary, 0.2, 2.5);
    }

    this.shake = Math.min(14, this.shake + 4.4 * power);
    if (this.mode === 'buwaya') {
      this._checkBuwayaHits(x, y, 142 * power);
    }
  }

  spawnBurst(x, y, colors = ['#ffd43b', '#fff6e5', '#ff4d4d'], power = 1.0) {
    const archetype = power >= 1.25 ? 'salute' : power >= 0.95 ? 'peony_ring' : 'chrysanthemum';
    this.spawnArchetypeBurst(x, y, archetype, colors, power);
  }

  // Realistic angled backyard titanium fountain (matches peak_02200ms.jpg & mid_10000ms.jpg!)
  spawnFountain(x, y, color = '#ffe066', power = 1.0, angleDeg = 0) {
    const count = Math.round(42 * Math.min(1.5, power));
    const p = Math.min(1.55, Math.max(0.75, Math.min(this.width, this.height) / 480)) * power;
    const tiltRad = (angleDeg * Math.PI) / 180;
    const baseAngle = -Math.PI / 2 + tiltRad;

    this._spawnGlow(x, y - 10, 96 * p, '#fffdf5', 0.16, 0.85);
    this._spawnGlow(x, y - 48, 150 * p, color, 0.26, 0.62);

    for (let i = 0; i < count; i++) {
      const s = this._allocSpark(false);
      if (!s) break;
      const spread = (Math.random() - 0.5) * 0.42;
      const a = baseAngle + spread;
      const fast = i % 3 !== 0;
      const spd = (fast ? 290 + Math.random() * 340 : 120 + Math.random() * 190) * p;
      const col = i % 3 === 0 ? '#fffdf5' : i % 4 === 0 ? '#ffae00' : color;
      this._initSparkColor(s, col);
      s.x = x + (Math.random() - 0.5) * 10;
      s.y = y;
      s.vx = Math.cos(a) * spd;
      s.vy = Math.sin(a) * spd;
      s.maxLife = (fast ? 0.58 : 0.44) + Math.random() * 0.54;
      s.size = fast ? 1.7 + Math.random() * 1.1 : 1.35 + Math.random() * 0.8;
      s.brightness = 0.88 + Math.random() * 0.28;
      s.gravity = fast ? 275 : 320;
      s.dragRate = fast ? 1.15 : 1.75;
      s.trailLen = fast ? 10 : 6;
      s.strobe = Math.random() < 0.2;
      s.strobePhase = Math.random() * 16;
      s.crackleAt = i % 9 === 0 ? 0.72 + Math.random() * 0.16 : 0;
    }

    const driftX = Math.sin(tiltRad) * 48;
    this._spawnSmoke(x + driftX * 0.35, y - 26, driftX + (Math.random() - 0.5) * 18, -76, 22 * p, 42, color, 0.2, 2.1);
    this._spawnSmoke(x + driftX * 0.7, y - 62, driftX * 0.8 + (Math.random() - 0.5) * 20, -64, 30 * p, 46, '#fff6e5', 0.16, 2.4);
  }

  spawnConfetti(count = 34) {
    const palette = ['#f5c542', '#ff453a', '#34d399', '#fff6e5', '#38bdf8'];
    for (let i = 0; i < count; i++) {
      const p = this._allocProp(false);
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
      vy: -28, color, size, life: 0, maxLife: 1.55,
    });
  }

  spawnMemeCard(slotId, text, x, y) {
    const img = this.memes.getImage(slotId);
    const slot = this.memes.getSlot(slotId);
    this.memeCards.push({
      slotId, img,
      badge: slot?.label ? slot.label.slice(0, 2).toUpperCase() : 'FX',
      text: slot?.text || text || '',
      x: Math.max(106, Math.min(this.width - 106, x)),
      y: Math.max(120, Math.min(this.height - 210, y)),
      life: 0, maxLife: 2.35,
    });
  }

  _triggerFlash(strength = 0.35) {
    if (!this.flashEnabled) return;
    this.flashAlpha = Math.max(this.flashAlpha, strength);
    this.onBlastFlash(strength);
  }

  // ---- Distinct 8-Paputok Personalities ----

  ignitePaputok(def, normX, normY) {
    if (def.type === 'synced' && def.timeline) {
      const audioEl = this.audio.playMemeAudio(def.id, this.memes);
      this.startSyncedShow(def.timeline, audioEl, { bypassGyro: this.mode === 'pacman' || Boolean(def.timeline.truckStartMs) });
      if (def.timeline.truckStartMs) {
        this.spawnArchetypeBurst(this.width * 0.5, this.height * 0.2, 'palm', ['#fff6e5', '#ffd43b', '#34d399'], 1.5);
        return;
      }
      if (this.mode !== 'pacman') {
        this.launchSkyRocket(normX, Math.min(normY, 0.44), {
          archetype: 'peony_ring', colors: ['#ff3b30', '#f5c542', '#34d399'], power: 1.05, flightSec: 0.48,
        });
      } else {
        this.spawnArchetypeBurst(normX * this.width, normY * this.height, 'peony_ring', ['#ff3b30', '#f5c542', '#34d399'], 0.9);
      }
      return;
    }

    if (this.mode === 'paputok' || this.mode === 'buwaya') {
      const skyY = Math.min(0.46, Math.max(0.14, normY * 0.72));
      this.audio.playFuseSizzle(0.28);

      if (def.type === 'buwaya') {
        this.audio.playWhistle(0.55);
        this.launchSkyRocket(normX, skyY, {
          archetype: 'peony_ring', colors: def.colors, tailColor: '#34d399', power: 1.3, flightSec: 0.68, distance: 25 + Math.random() * 5, def, flash: 0.46,
        });
        return;
      }
      if (def.type === 'kwitis') {
        this.audio.playWhistle(0.95);
        this.launchSkyRocket(normX, Math.min(0.26, skyY), {
          archetype: 'dahlia', colors: def.colors, tailColor: '#e879f9', power: 1.35, flightSec: 0.88, distance: 30 + Math.random() * 6, corkscrew: true, def, caption: def.launchText, flash: 0.48,
        });
        return;
      }
      if (def.type === 'flood') {
        this.audio.playWhistle(0.6);
        this.launchSkyRocket(normX, skyY, {
          archetype: 'salute', colors: def.colors, tailColor: '#38bdf8', power: 1.05, flightSec: 0.68, distance: 25, def, isDudStage: true,
        });
        return;
      }
      if (def.type === 'manoy') {
        this.audio.playWhistle(0.62);
        this.launchSkyRocket(normX, skyY, {
          archetype: 'triangulo', colors: def.colors, tailColor: '#22d3ee', power: 1.3, flightSec: 0.74, distance: 26, def, confetti: true, flash: 0.48,
        });
        return;
      }
      if (def.type === 'pork') {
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
              colors: def.colors, tailColor: idx % 2 === 0 ? '#f472b6' : '#ffd43b',
              power: 0.96, flightSec: 0.56, distance: 24 + idx * 1.6, caption: label,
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
        const popText = this.memes.getSlot(def.id)?.text || def.voiceLine;
        this.audio.speakMemeLine(popText, def.id, this.memes);
        const total = 16;
        for (let idx = 0; idx < total; idx++) {
          setTimeout(() => {
            if (this.mode === 'pacman') return;
            const cx = Math.max(0.16, Math.min(0.84, normX + (Math.random() - 0.5) * 0.36));
            const cy = Math.max(0.22, Math.min(0.68, normY - idx * 0.022));
            const pt = this.gyro.unprojectToSky(cx, cy, this.width, this.height, 14 + idx * 1.0);
            this.audio.playCrackleBurst(3);
            this.spawnSkyBurst3D(pt.wx, pt.wy, pt.wz, idx % 3 === 0 ? 'palm' : 'chrysanthemum', def.colors, 0.56);
            if (idx % 3 === 0) {
              this.spawnCaption3D(def.chainLabels[idx % def.chainLabels.length], pt.wx, pt.wy + 1.2, pt.wz, '#ffd43b', 16);
            }
            if (idx === total - 1) {
              this.audio.playBoom(1.18);
              this._triggerFlash(0.42);
              this.spawnSkyBurst3D(pt.wx, pt.wy, pt.wz, 'salute', def.colors, 1.18);
              this.spawnMemeCard3D(def.id, popText, pt.wx, pt.wy - 1.2, pt.wz);
            }
          }, idx * 115);
        }
        return;
      }
    }

    const anchor = this.gyro.captureAnchor(normX, normY);
    this.audio.playFuseSizzle(def.fuseMs / 1000);
    if (def.type === 'kwitis') this.audio.playWhistle(0.78);

    this.activeCrackers.push({
      def, anchor, elapsed: 0, fuseMs: def.fuseMs, phase: 'fuse', subTimer: 0, subCount: 0,
      rocketOffsetY: 0, rocketVy: 0, rocketTilt: (Math.random() - 0.5) * 0.22, wobble: 0,
    });
  }

  _detonateCracker(cracker, px, py) {
    const { def } = cracker;
    const slot = this.memes.getSlot(def.id);
    const popText = slot?.text || def.blastText || def.name;

    if (def.type === 'buwaya') {
      this.audio.playBoom(1.1); this.audio.playChaChing(); this.audio.speakMemeLine(popText, def.id, this.memes);
      this._triggerFlash(0.45);
      this.spawnArchetypeBurst(px, py, 'peony_ring', def.colors, 1.25);
      for (let i = 0; i < 11; i++) {
        const p = this._allocProp();
        if (!p) break;
        p.kind = i % 4 === 0 ? 'croc' : 'bill';
        p.x = px; p.y = py; p.vx = (Math.random() - 0.5) * 320; p.vy = -150 - Math.random() * 220;
        p.angle = Math.random() * Math.PI * 2; p.vAngle = (Math.random() - 0.5) * 9.5; p.maxLife = 2.2 + Math.random() * 0.7;
      }
      const st = this._allocProp();
      if (st) {
        st.kind = 'stamp'; st.text = def.stampText || 'CONFIDENTIAL'; st.color = '#ef4444';
        st.x = px; st.y = py - 24; st.vx = (Math.random() - 0.5) * 28; st.vy = -34;
        st.angle = -0.16 + (Math.random() - 0.5) * 0.12; st.vAngle = 0; st.maxLife = 1.85;
      }
      this.spawnMemeCard(def.id, popText, px, py - 74);
      return;
    }
    if (def.type === 'pork') { cracker.phase = 'pork'; cracker.subTimer = 0.28; cracker.subCount = 0; this.audio.speakMemeLine(popText, def.id, this.memes); return; }
    if (def.type === 'dynasty') { cracker.phase = 'dynasty'; cracker.subTimer = 0; cracker.subCount = 0; this.audio.speakMemeLine(popText, def.id, this.memes); return; }
    if (def.type === 'flood') {
      if (cracker.phase === 'fuse') {
        cracker.phase = 'dud_wait'; cracker.subTimer = 0;
        this.audio.playDudPuff(); this.audio.playQuack();
        this._spawnSmoke(px, py - 10, 0, -45, 22, 32, '#cbd5e1', 0.26, 1.6);
        this.spawnCaption(def.dudText, px, py - 34, '#f5c542', 15);
        const duck = this._allocProp();
        if (duck) { duck.kind = 'duck'; duck.x = px; duck.y = py; duck.vx = (Math.random() - 0.5) * 110; duck.vy = -210; duck.angle = 0; duck.vAngle = 5.5; duck.maxLife = 1.8; }
        return;
      }
      this.audio.playBoom(1.35); this.audio.speakMemeLine(popText, def.id, this.memes);
      this._triggerFlash(0.58);
      this.spawnArchetypeBurst(px, py, 'salute', def.colors, 1.38);
      this.spawnArchetypeBurst(px, py - 16, 'willow', ['#ffd43b', '#38bdf8'], 1.05);
      this.spawnCaption(def.blastText, px, py - 52, '#38bdf8', 20);
      this.spawnMemeCard(def.id, popText, px, py - 92);
      return;
    }
    if (def.type === 'kwitis') { cracker.phase = 'rocket'; cracker.rocketVy = -540; this.audio.speakMemeLine(popText, def.id, this.memes); this.spawnCaption(def.launchText, px, py - 24, '#e879f9', 14); return; }
    if (def.type === 'manoy') {
      this.audio.playBoom(1.2); this.audio.playChaChing(); this.audio.speakMemeLine(popText, def.id, this.memes);
      this._triggerFlash(0.48);
      this.spawnArchetypeBurst(px, py, 'triangulo', def.colors, 1.28);
      this.spawnArchetypeBurst(px, py, 'willow', ['#ffd43b', '#22d3ee'], 0.88);
      this.spawnConfetti(28);
      this.spawnCaption(def.blastText, px, py - 44, '#22d3ee', 19);
      this.spawnMemeCard(def.id, popText, px, py - 88);
    }
  }

  // ---- Buwaya AR ----

  _spawnBuwayaTarget() {
    if (this.buwayaTargets.length >= 4) return;
    const isLandscape = this.width > this.height;
    const fromLeft = Math.random() < 0.5;
    const normX = fromLeft ? 0.2 : (isLandscape ? 0.68 : 0.8);
    const normY = 0.26 + Math.random() * 0.28;
    const wz = 18 + Math.random() * 6;
    const wp = this.gyro.unprojectToSky(normX, normY, this.width, this.height, wz);
    this.buwayaTargets.push({
      is3D: true, wx: wp.wx, wy: wp.wy, wz: wp.wz, flip: !fromLeft, phase: Math.random() * Math.PI * 2,
      state: 'peeking', wvx: 0, wvy: 0, wvz: 0, angle: 0, life: 0, quip: '',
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

  // ---- Audio-Synced Show Runner (Exact audio.currentTime * 1000 master clock) ----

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
            x, y,
            {
              archetype: ev.archetype || 'chrysanthemum',
              colors: ev.colors || ['#ffd43b', '#fff6e5'],
              tailColor: ev.tailColor || ev.colors?.[0] || '#ffcf56',
              power: ev.power || 1,
              flightSec: ev.flightSec || 0.48,
              flash: ev.flash || 0,
              caption: ev.caption || null,
            },
          );
        } else if (ev.type === 'fountain') {
          this.spawnFountain(x, y, ev.color || '#ffe066', ev.power || 1, ev.angleDeg || 0);
          if (!show.audioEl || show.audioEl.paused) this.audio.playCrackleBurst(3);
        } else if (ev.type === 'burst') {
          this.spawnArchetypeBurst(x, y, ev.archetype || 'chrysanthemum', ev.colors || ['#ffd43b', '#fff6e5'], ev.power || 0.9);
          if (!show.audioEl || show.audioEl.paused) this.audio.playBoom(0.55);
        } else if (ev.type === 'mega') {
          this.spawnArchetypeBurst(x, y, ev.archetype || 'palm', ev.colors || ['#ffd43b', '#fff6e5', '#ff3b30'], ev.power || 1.35);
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
          if (show.isPacman) this.onPacmanPeak();
          else this.spawnMemeCard(show.slotId, ev.caption, x, y + 62);
        }
      }
    }

    // Blocking truck ("Daplin Kol")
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
      if (!show.cutTriggered && elapsedMs >= tl.truckEndMs) {
        show.cutTriggered = true;
        this.shellCount = 0;
        this.glowCount = 0;
        for (let k = 0; k < this.sparkCount; k++) {
          this.sparks[k].life = Math.max(this.sparks[k].life, this.sparks[k].maxLife * 0.88);
        }
        for (let s = 0; s < 5; s++) {
          this._spawnSmoke(
            this.width * (0.18 + s * 0.16),
            this.height * (0.62 + (Math.random() - 0.5) * 0.16),
            (Math.random() - 0.5) * 14,
            -16 - Math.random() * 12,
            46 + Math.random() * 24, 20, '#cbd5e1', 0.22, 4.5,
          );
        }
        const sad = this._allocSpark(false);
        if (sad) {
          this._initSparkColor(sad, '#ffd43b');
          sad.x = this.width * 0.52; sad.y = this.height * 0.28;
          sad.vx = -6; sad.vy = 22;
          sad.maxLife = 1.1; sad.size = 1.4; sad.brightness = 0.55;
          sad.gravity = 28; sad.dragRate = 0.5; sad.trailLen = 4;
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
    const t0 = performance.now();
    this.timeSec += dt;
    this.gyro.update(dt);
    this._updateSyncedShow();

    this.shake = Math.max(0, this.shake - dt * 28);
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.5);
    this.ambient.intensity = Math.max(0, this.ambient.intensity - dt * 1.35);

    // Placed physical crackers
    const remaining = [];
    for (const c of this.activeCrackers) {
      const pos = this.gyro.project(c.anchor, this.width, this.height, this.mode === 'pacman');
      c.elapsed += dt * 1000;
      c.wobble = Math.sin(c.elapsed * 0.05) * 2.6;

      if (c.phase === 'fuse') {
        const fuseFrac = Math.max(0, 1 - c.elapsed / c.fuseMs);
        if (Math.random() < 0.88) {
          const s = this._allocSpark(false);
          if (s) {
            this._initSparkColor(s, Math.random() < 0.4 ? '#fffdf5' : '#ffe066');
            s.x = pos.x + (12 + 12 * fuseFrac) * pos.scale;
            s.y = pos.y - (20 + 10 * fuseFrac) * pos.scale;
            s.vx = (Math.random() - 0.5) * 125;
            s.vy = -65 - Math.random() * 95;
            s.maxLife = 0.18 + Math.random() * 0.14;
            s.size = 1.45; s.brightness = 1;
            s.gravity = 240; s.dragRate = 2.4; s.trailLen = 5; s.kind = 2;
          }
        }
        if (c.elapsed >= c.fuseMs) {
          this._detonateCracker(c, pos.x, pos.y);
          if (c.phase === 'fuse') continue;
        }
        remaining.push(c);
      } else if (c.phase === 'dud_wait') {
        c.subTimer += dt;
        if (c.subTimer >= 0.85) { this._detonateCracker(c, pos.x, pos.y); continue; }
        remaining.push(c);
      } else if (c.phase === 'pork') {
        c.subTimer += dt;
        if (c.subTimer >= 0.34) {
          c.subTimer = 0;
          const label = c.def.bursts[c.subCount] || 'APPROVED!';
          this.audio.playWhistle(0.32);
          this.launchShell(pos.x, pos.y - 20, pos.x + (Math.random() - 0.5) * 170, Math.max(this.height * 0.16, pos.y - 140 - c.subCount * 36), {
            archetype: c.subCount % 2 === 0 ? 'peony_ring' : 'chrysanthemum',
            colors: c.def.colors, power: 0.9, flightSec: 0.38, caption: label,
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
        if (c.subTimer >= 0.12) {
          c.subTimer = 0;
          const ox = pos.x + (Math.random() - 0.5) * 110;
          const oy = pos.y + (Math.random() - 0.5) * 26;
          this.audio.playCrackleBurst(3);
          this._spawnGlow(ox, oy, 82, '#fffdf5', 0.12, 0.95);
          for (let k = 0; k < 16; k++) {
            const s = this._allocSpark(false);
            if (!s) break;
            const a = Math.random() * Math.PI * 2;
            const spd = 90 + Math.random() * 210;
            this._initSparkColor(s, k % 3 === 0 ? '#fffdf5' : k % 2 === 0 ? '#ff6b35' : '#ffd43b');
            s.x = ox; s.y = oy; s.vx = Math.cos(a) * spd; s.vy = Math.sin(a) * spd - 45;
            s.maxLife = 0.24 + Math.random() * 0.26; s.size = 1.6; s.brightness = 1;
            s.gravity = 280; s.dragRate = 2.6; s.trailLen = 6; s.kind = 2;
          }
          if (c.subCount % 3 === 0) this._spawnSmoke(ox, oy - 6, (Math.random() - 0.5) * 18, -32, 22, 32, '#ffae00', 0.22, 2.0);
          this.shake = Math.min(10, this.shake + 2.4);
          if (c.subCount % 4 === 0) this.spawnCaption(c.def.chainLabels[c.subCount % c.def.chainLabels.length], ox, oy - 30, '#ffd43b', 16);
          c.subCount += 1;
          if (c.subCount >= 22) {
            this._triggerFlash(0.42);
            this.audio.playBoom(1.15);
            this.spawnArchetypeBurst(pos.x, pos.y, 'salute', c.def.colors, 1.12);
            this.spawnMemeCard(c.def.id, c.def.voiceLine, pos.x, pos.y - 76);
            continue;
          }
        }
        remaining.push(c);
      } else if (c.phase === 'rocket') {
        c.rocketOffsetY += c.rocketVy * dt;
        const rx = pos.x + Math.sin(c.elapsed * 0.03) * 12 + c.rocketTilt * (-c.rocketOffsetY);
        const ry = pos.y + c.rocketOffsetY;
        for (let k = 0; k < 3; k++) {
          const s = this._allocSpark(false);
          if (!s) break;
          this._initSparkColor(s, k === 0 ? '#fffdf5' : '#e879f9');
          s.x = rx + (Math.random() - 0.5) * 4; s.y = ry + 16;
          s.vx = (Math.random() - 0.5) * 42; s.vy = 95 + Math.random() * 65;
          s.maxLife = 0.34; s.size = 1.75; s.brightness = 0.94;
          s.gravity = 95; s.dragRate = 2.1; s.trailLen = 7;
        }
        if (ry < this.height * 0.22) {
          this.audio.playBoom(1.22); this._triggerFlash(0.48);
          this.spawnArchetypeBurst(rx, ry, 'dahlia', c.def.colors, 1.32);
          this.spawnArchetypeBurst(rx, ry, 'willow', ['#ffd43b', '#e879f9'], 0.88);
          this.spawnMemeCard(c.def.id, c.def.voiceLine, rx, Math.max(130, ry + 40));
          continue;
        }
        remaining.push(c);
      }
    }
    this.activeCrackers = remaining;

    // Launching mortar / rocket shells (Stages 3–6: boost accel + continuous comet/smoke trail)
    let i = 0;
    while (i < this.shellCount) {
      const sh = this.shells[i];
      sh.life += dt;
      const boost = sh.life < sh.accelSec ? 0.65 + 0.55 * (sh.life / sh.accelSec) : 1.0;

      if (sh.is3D) {
        sh.prevWx = sh.wx; sh.prevWy = sh.wy; sh.prevWz = sh.wz;
        sh.wx += sh.wvx * boost * dt;
        sh.wy += sh.wvy * boost * dt;
        sh.wz += sh.wvz * boost * dt;
        sh.wvy -= sh.gravity * dt;
        if (sh.corkscrew) {
          sh.corkPhase += dt * 16;
          sh.wx += Math.cos(sh.corkPhase) * 4.2 * dt;
        }
        sh.trailTimer += dt;
        if (sh.trailTimer >= 0.006) {
          sh.trailTimer = 0;
          for (let sub = 0; sub < 3; sub++) {
            const frac = sub * 0.33;
            const s = this._allocSpark(true);
            if (!s) break;
            this._initSparkColor(s, sub === 0 ? '#fffdf5' : sh.tailColor);
            s.wx = sh.wx - sh.wvx * dt * frac;
            s.wy = sh.wy - sh.wvy * dt * frac;
            s.wz = sh.wz - sh.wvz * dt * frac;
            s.wvx = (Math.random() - 0.5) * 0.45;
            s.wvy = -0.3 + Math.random() * 0.4;
            s.wvz = (Math.random() - 0.5) * 0.45;
            s.maxLife = 0.26 + Math.random() * 0.14;
            s.size = 1.45; s.brightness = 0.92;
            s.gravity = 1.8; s.dragRate = 2.6; s.trailLen = 8; s.kind = 3;
          }
        }
        sh.smokeTimer += dt;
        if (sh.smokeTimer >= 0.065) {
          sh.smokeTimer = 0;
          this._spawnSmoke3D(sh.wx, sh.wy, sh.wz, (Math.random() - 0.5) * 0.4, 0.5, 0, 14, 18, sh.tailColor, 0.18, 1.8);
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

      // 2D shell
      sh.prevX = sh.x; sh.prevY = sh.y;
      sh.x += sh.vx * boost * dt;
      sh.y += sh.vy * boost * dt;
      sh.vy += sh.gravity * dt;

      sh.trailTimer += dt;
      if (sh.trailTimer >= 0.011) {
        sh.trailTimer = 0;
        for (let sub = 0; sub < 2; sub++) {
          const s = this._allocSpark(false);
          if (!s) break;
          this._initSparkColor(s, sub === 0 ? '#fffdf5' : sh.tailColor);
          const frac = sub * 0.45;
          s.x = sh.x - sh.vx * dt * frac + (Math.random() - 0.5) * 2.5;
          s.y = sh.y - sh.vy * dt * frac;
          s.vx = (Math.random() - 0.5) * 34;
          s.vy = 34 + Math.random() * 48;
          s.maxLife = 0.28 + Math.random() * 0.16;
          s.size = 1.6; s.brightness = 0.94;
          s.gravity = 92; s.dragRate = 2.6; s.trailLen = 7; s.kind = 3;
        }
      }
      sh.smokeTimer += dt;
      if (sh.smokeTimer >= 0.055) {
        sh.smokeTimer = 0;
        this._spawnSmoke(sh.x, sh.y + 8, (Math.random() - 0.5) * 14, -18, 18, 26, sh.tailColor, 0.2, 2.2);
      }

      if (sh.life >= sh.maxLife) {
        this.spawnArchetypeBurst(sh.x, sh.y, sh.archetype, sh.colors, sh.power);
        if (sh.flash) this._triggerFlash(sh.flash);
        if (sh.caption) this.spawnCaption(sh.caption, sh.x, Math.max(76, sh.y - 26), sh.colors[0] || '#ffe26a', 16);
        if (sh.confetti) this.spawnConfetti(32);
        if (sh.stickerPop && this.mode === 'pacman') this.onPacmanPeak();
        this.shells[i] = this.shells[--this.shellCount];
        this.shells[this.shellCount] = sh;
        sh.active = false;
        continue;
      }
      i++;
    }

    // Sparks (exponential drag, gravity, flutter, willow charcoal shedding, crossette & crackle!)
    const canShed = this.sparkCount < MAX_SPARKS * 0.72;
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

      const lifeFrac = s.life / s.maxLife;
      const dragStep = Math.exp(-s.dragRate * dt);

      if (s.is3D) {
        const limit = Math.min(s.tLen, s.trailLen - 1);
        for (let k = limit; k > 0; k--) {
          s.twx[k] = s.twx[k - 1]; s.twy[k] = s.twy[k - 1]; s.twz[k] = s.twz[k - 1];
        }
        s.twx[0] = s.wx; s.twy[0] = s.wy; s.twz[0] = s.wz;
        if (s.tLen < s.trailLen) s.tLen++;

        const flutter = Math.sin(this.timeSec * 9 + s.windPhase) * 0.65 * lifeFrac;
        s.wvx = s.wvx * dragStep + flutter * dt;
        s.wvy = s.wvy * dragStep - s.gravity * dt;
        s.wvz *= dragStep;
        s.wx += s.wvx * dt; s.wy += s.wvy * dt; s.wz += s.wvz * dt;

        if (canShed && s.shedRate > 0 && lifeFrac < 0.75) {
          s.shedTimer += dt;
          if (s.shedTimer >= s.shedRate) {
            s.shedTimer = 0;
            const em = this._allocSpark(true);
            if (em) {
              this._initSparkColor(em, '#ffae00');
              em.wx = s.wx; em.wy = s.wy; em.wz = s.wz;
              em.wvx = (Math.random() - 0.5) * 1.4;
              em.wvy = -0.6 + Math.random() * 0.6;
              em.wvz = (Math.random() - 0.5) * 1.4;
              em.maxLife = 0.24 + Math.random() * 0.16;
              em.size = 1.05; em.brightness = 0.68;
              em.gravity = 3.2; em.dragRate = 3.4; em.trailLen = 4; em.kind = 2;
            }
          }
        }
        if (s.splitAt > 0 && !s.splitDone && lifeFrac >= s.splitAt) {
          s.splitDone = true;
          this._spawnGlow3D(s.wx, s.wy, s.wz, 28, s.color, 0.14, 0.6);
          for (let m = 0; m < 4; m++) {
            const ms = this._allocSpark(true);
            if (!ms) break;
            const a = (Math.PI * 2 * m) / 4 + Math.random() * 0.35;
            this._initSparkColor(ms, '#fffdf5');
            ms.wx = s.wx; ms.wy = s.wy; ms.wz = s.wz;
            ms.wvx = s.wvx * 0.2 + Math.cos(a) * 4.4;
            ms.wvy = s.wvy * 0.2 + Math.sin(a) * 4.4;
            ms.wvz = s.wvz * 0.2 + (Math.random() - 0.5) * 3.0;
            ms.maxLife = 0.34 + Math.random() * 0.22;
            ms.size = 1.45; ms.brightness = 1.0;
            ms.gravity = 4.2; ms.dragRate = 2.6; ms.trailLen = 6; ms.kind = 2;
          }
          if (this.audio && Math.random() < 0.2 && !this.syncedShow) this.audio.playMicroCrackle?.();
        }
        if (s.crackleAt > 0 && !s.crackleDone && lifeFrac >= s.crackleAt) {
          s.crackleDone = true;
          this._spawnGlow3D(s.wx, s.wy, s.wz, 22, '#fffdf5', 0.08, 0.72);
          for (let m = 0; m < 3; m++) {
            const ms = this._allocSpark(true);
            if (!ms) break;
            this._initSparkColor(ms, '#fff6e5');
            ms.wx = s.wx; ms.wy = s.wy; ms.wz = s.wz;
            ms.wvx = (Math.random() - 0.5) * 5.2;
            ms.wvy = (Math.random() - 0.5) * 5.2;
            ms.wvz = (Math.random() - 0.5) * 5.2;
            ms.maxLife = 0.14 + Math.random() * 0.1;
            ms.size = 1.25; ms.brightness = 1.0;
            ms.gravity = 4.0; ms.dragRate = 3.2; ms.trailLen = 4; ms.kind = 2;
          }
        }
        i++;
        continue;
      }

      // 2D spark physics
      const limit = Math.min(s.tLen, s.trailLen - 1);
      for (let k = limit; k > 0; k--) {
        s.tx[k] = s.tx[k - 1]; s.ty[k] = s.ty[k - 1];
      }
      s.tx[0] = s.x; s.ty[0] = s.y;
      if (s.tLen < s.trailLen) s.tLen++;

      const flutter = Math.sin(this.timeSec * 9 + s.windPhase) * 16 * lifeFrac;
      s.vx = s.vx * dragStep + flutter * dt;
      s.vy = s.vy * dragStep + s.gravity * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;

      if (canShed && s.shedRate > 0 && lifeFrac < 0.76) {
        s.shedTimer += dt;
        if (s.shedTimer >= s.shedRate) {
          s.shedTimer = 0;
          const em = this._allocSpark(false);
          if (em) {
            this._initSparkColor(em, '#ffae00');
            em.x = s.x; em.y = s.y;
            em.vx = (Math.random() - 0.5) * 28;
            em.vy = 18 + Math.random() * 24;
            em.maxLife = 0.24 + Math.random() * 0.16;
            em.size = 1.05; em.brightness = 0.7;
            em.gravity = 90; em.dragRate = 3.2; em.trailLen = 4; em.kind = 2;
          }
        }
      }
      if (s.splitAt > 0 && !s.splitDone && lifeFrac >= s.splitAt) {
        s.splitDone = true;
        this._spawnGlow(s.x, s.y, 28, s.color, 0.14, 0.6);
        for (let m = 0; m < 4; m++) {
          const ms = this._allocSpark(false);
          if (!ms) break;
          const a = (Math.PI * 2 * m) / 4 + Math.random() * 0.35;
          const spd = 56 + Math.random() * 54;
          this._initSparkColor(ms, '#fffdf5');
          ms.x = s.x; ms.y = s.y;
          ms.vx = s.vx * 0.24 + Math.cos(a) * spd;
          ms.vy = s.vy * 0.24 + Math.sin(a) * spd;
          ms.maxLife = 0.28 + Math.random() * 0.22;
          ms.size = 1.4; ms.brightness = 1.0;
          ms.gravity = 120; ms.dragRate = 2.6; ms.trailLen = 6; ms.kind = 2;
        }
        if (this.audio && Math.random() < 0.2 && !this.syncedShow) this.audio.playMicroCrackle?.();
      }
      if (s.crackleAt > 0 && !s.crackleDone && lifeFrac >= s.crackleAt) {
        s.crackleDone = true;
        this._spawnGlow(s.x, s.y, 22, '#fffdf5', 0.08, 0.75);
        for (let m = 0; m < 3; m++) {
          const ms = this._allocSpark(false);
          if (!ms) break;
          this._initSparkColor(ms, '#fff6e5');
          ms.x = s.x; ms.y = s.y;
          ms.vx = (Math.random() - 0.5) * 90;
          ms.vy = (Math.random() - 0.5) * 90;
          ms.maxLife = 0.14 + Math.random() * 0.1;
          ms.size = 1.25; ms.brightness = 1.0;
          ms.gravity = 110; ms.dragRate = 3.2; ms.trailLen = 4; ms.kind = 2;
        }
      }
      i++;
    }

    // Glow halos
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
      g.r = g.maxR * (0.14 + 0.86 * (1 - Math.pow(1 - p, 2.3)));
      i++;
    }

    // Volumetric smoke + dynamic backlighting from nearby active explosions
    const lightDecay = Math.exp(-1.15 * dt);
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
        sm.wx += sm.wvx * dt; sm.wy += sm.wvy * dt; sm.wz += sm.wvz * dt;
      } else {
        sm.x += sm.vx * dt; sm.y += sm.vy * dt;
      }
      sm.r += sm.grow * dt;
      sm.rot += sm.vRot * dt;
      sm.litAmt *= lightDecay;

      // Sample nearest strong glow to dynamically illuminate smoke clouds in real time!
      for (let j = 0; j < this.glowCount; j++) {
        const g = this.glows[j];
        if (g.is3D !== sm.is3D) continue;
        const gStrength = (1 - g.life / g.maxLife) * g.intensity;
        if (gStrength < 0.14) continue;
        let influence = 0;
        if (sm.is3D) {
          const dist = Math.hypot(g.wx - sm.wx, g.wy - sm.wy, g.wz - sm.wz);
          const reach = g.maxR * 0.12;
          if (dist < reach) influence = (1 - dist / reach) * gStrength * 0.72;
        } else {
          const dist = Math.hypot(g.x - sm.x, g.y - sm.y);
          const reach = g.maxR * 1.45;
          if (dist < reach) influence = (1 - dist / reach) * gStrength * 0.78;
        }
        if (influence > sm.litAmt) {
          sm.litAmt = Math.min(0.88, influence);
          sm.litR = g.cr; sm.litG = g.cg; sm.litB = g.cb;
          sm.litHex = g.color.toLowerCase();
        }
      }
      i++;
    }

    // Props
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
        p.wx += p.wvx * dt; p.wy += p.wvy * dt; p.wz += p.wvz * dt; p.wvy -= 7.2 * dt;
      } else {
        p.x += p.vx * dt + (p.kind === 'confetti' ? Math.sin(this.timeSec * 4 + p.wobble) * 18 * dt : 0);
        p.y += p.vy * dt;
        p.vy += (p.kind === 'confetti' ? 52 : 360) * dt;
      }
      p.angle += p.vAngle * dt;
      i++;
    }

    // Buwaya AR targets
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
          t.wx += t.wvx * dt; t.wy += t.wvy * dt; t.wz += t.wvz * dt;
          t.wvy -= 14 * dt; t.angle += 9.5 * dt;
          return t.life < 1.65;
        }
        return true;
      });
    }

    this.captions = this.captions.filter((c) => {
      c.life += dt;
      if (c.is3D) { c.wy += c.vy * dt; c.vy *= 0.94; }
      else { c.y += c.vy * dt; c.vy *= 0.94; }
      return c.life < c.maxLife;
    });
    this.memeCards = this.memeCards.filter((m) => { m.life += dt; return m.life < m.maxLife; });
    this._updateMs = performance.now() - t0;
  }

  // ---- Render ----

  render() {
    const t0 = performance.now();
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    ctx.save();
    if (this.shake > 0.1) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }

    // 1. Multi-lobe volumetric smoke haze (soft base + dynamic colored backlighting!)
    for (let i = 0; i < this.smokeCount; i++) {
      const sm = this.smoke[i];
      const t = sm.life / sm.maxLife;
      let sx = sm.x, sy = sm.y, rad = sm.r, bright = 1;
      if (sm.is3D) {
        const pr = this.gyro.project3D(sm.wx, sm.wy, sm.wz, this.width, this.height);
        if (!pr.visible) continue;
        sx = pr.x; sy = pr.y; rad = sm.r * pr.scale; bright = pr.brightness;
      }
      const env = Math.sin(Math.min(1, t * 4.5) * (Math.PI / 2)) * (1 - t);
      const a = sm.alpha * env * bright;
      if (a <= 0.005) continue;
      const d = rad * 2.75;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(sm.rot);
      ctx.globalAlpha = Math.min(0.46, a * 1.45);
      ctx.drawImage(this.smokeSprite, -d / 2, -d / 2, d, d);
      ctx.restore();

      if (sm.litAmt > 0.04) {
        const litSprite = this.haloAtlas.get(sm.litHex || rgbToHex(sm.litR, sm.litG, sm.litB));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(0.46, sm.litAmt * env * 0.72 * bright);
        ctx.drawImage(litSprite, sx - d * 0.56, sy - d * 0.56, d * 1.12, d * 1.12);
        ctx.restore();
      }
    }

    // 2. Buwaya AR targets
    for (const t of this.buwayaTargets) {
      const pr = this.gyro.project3D(t.wx, t.wy, t.wz, this.width, this.height);
      if (!pr.visible) continue;
      if (t.state === 'peeking') {
        const bob = Math.sin(t.phase) * 6 * pr.scale;
        drawBuwaya(ctx, pr.x, pr.y + bob, 68 * pr.scale, { flip: t.flip, chomp: 0.5 + 0.5 * Math.sin(t.phase * 1.4) });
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

    // 4. Additive pyrotechnic light layer
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Wide atmospheric explosion bloom halos + shockwave rings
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
      const sprite = this.haloAtlas.get(g.color);
      ctx.globalAlpha = Math.min(1, a);
      ctx.drawImage(sprite, gx - gr, gy - gr, gr * 2, gr * 2);

      if (g.ring) {
        ctx.strokeStyle = g.color;
        ctx.globalAlpha = Math.max(0, (1 - t) * 0.5 * bright);
        ctx.lineWidth = Math.max(1, 2.8 * (1 - t));
        ctx.beginPath();
        ctx.arc(gx, gy, gr * 0.72, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Elongated velocity-aligned incandescent rocket heads
    ctx.lineCap = 'round';
    for (let i = 0; i < this.shellCount; i++) {
      const sh = this.shells[i];
      let sx = sh.x, sy = sh.y, px = sh.prevX, py = sh.prevY, sr = 10, bright = 1;
      if (sh.is3D) {
        const pr = this.gyro.project3D(sh.wx, sh.wy, sh.wz, this.width, this.height);
        if (!pr.visible) continue;
        const ppr = this.gyro.project3D(sh.prevWx, sh.prevWy, sh.prevWz, this.width, this.height);
        sx = pr.x; sy = pr.y;
        px = ppr.visible ? ppr.x : sx; py = ppr.visible ? ppr.y : sy + 12 * pr.scale;
        sr = Math.max(5, 9 * pr.scale); bright = pr.brightness;
      }
      ctx.strokeStyle = `rgba(255, 250, 232, ${(0.95 * bright).toFixed(3)})`;
      ctx.lineWidth = Math.max(2, sr * 0.42);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(sx, sy);
      ctx.stroke();

      const head = this.glowAtlas.get('#fffdf5');
      ctx.globalAlpha = Math.min(1, 0.98 * bright);
      ctx.drawImage(head, sx - sr, sy - sr, sr * 2, sr * 2);
    }

    // Razor-sharp tapered needle streaks (tail cooled -> mid hot -> pure white-hot tip + tight pinpoint head)
    for (let i = 0; i < this.sparkCount; i++) {
      const s = this.sparks[i];
      const t = s.life / s.maxLife;
      let fade = t < 0.68 ? 1 - t * 0.3 : ((1 - t) / 0.32) * 0.796;
      if (s.strobe && t > 0.32) {
        fade *= 0.22 + 0.78 * (Math.sin(this.timeSec * 38 + s.strobePhase) > 0.12 ? 1 : 0.1);
      }

      if (s.is3D) {
        const pr = this.gyro.project3D(s.wx, s.wy, s.wz, this.width, this.height);
        if (!pr.visible) continue;
        const alpha = Math.max(0, Math.min(1, fade * s.brightness * pr.brightness));
        if (alpha <= 0.025) continue;
        const lw = Math.max(0.7, s.size * pr.scale * (s.kind === 1 ? 0.95 : 0.8));

        if (s.tLen >= 2) {
          const midIdx = Math.min(s.tLen - 1, Math.max(1, Math.floor(s.tLen * 0.45)));
          const endIdx = s.tLen - 1;
          const mp = this.gyro.project3D(s.twx[midIdx], s.twy[midIdx], s.twz[midIdx], this.width, this.height);
          const ep = this.gyro.project3D(s.twx[endIdx], s.twy[endIdx], s.twz[endIdx], this.width, this.height);

          // Tail (thin cooled color)
          if (mp.visible && ep.visible && endIdx > midIdx) {
            ctx.strokeStyle = `rgba(${s.coolR}, ${s.coolG}, ${s.coolB}, ${(alpha * 0.34).toFixed(3)})`;
            ctx.lineWidth = Math.max(0.45, lw * 0.34);
            ctx.beginPath();
            ctx.moveTo(mp.x, mp.y);
            ctx.lineTo(ep.x, ep.y);
            ctx.stroke();
          }
          // Mid (saturated hot color, tapered)
          if (mp.visible) {
            ctx.strokeStyle = `rgba(${s.r}, ${s.g}, ${s.b}, ${(alpha * 0.78).toFixed(3)})`;
            ctx.lineWidth = Math.max(0.6, lw * 0.72);
            ctx.beginPath();
            ctx.moveTo(pr.x, pr.y);
            ctx.lineTo(mp.x, mp.y);
            ctx.stroke();
          }
          // White-hot leading needle tip
          const tipP = this.gyro.project3D(s.twx[1], s.twy[1], s.twz[1], this.width, this.height);
          if (tipP.visible) {
            ctx.strokeStyle = `rgba(255, 253, 245, ${(alpha * 0.94).toFixed(3)})`;
            ctx.lineWidth = Math.max(0.55, lw * 0.62);
            ctx.beginPath();
            ctx.moveTo(pr.x, pr.y);
            ctx.lineTo(tipP.x, tipP.y);
            ctx.stroke();
          }
        }
        const sprite = this.glowAtlas.get(t < 0.28 ? '#fffdf5' : s.color);
        const glowR = Math.max(1.6, s.size * pr.scale * (s.kind === 1 ? 1.85 : 1.95));
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprite, pr.x - glowR, pr.y - glowR, glowR * 2, glowR * 2);
        continue;
      }

      // 2D needle streaks (natural taper: thin cooled tail -> hot mid -> crisp white tip)
      const alpha = Math.max(0, Math.min(1, fade * s.brightness));
      if (alpha <= 0.025) continue;
      const lw = Math.max(0.7, s.size * (s.kind === 1 ? 0.92 : 0.76));

      if (s.tLen >= 2) {
        const midIdx = Math.min(s.tLen - 1, Math.max(1, Math.floor(s.tLen * 0.45)));
        const endIdx = s.tLen - 1;

        if (endIdx > midIdx) {
          ctx.strokeStyle = `rgba(${s.coolR}, ${s.coolG}, ${s.coolB}, ${(alpha * 0.34).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.45, lw * 0.34);
          ctx.beginPath();
          ctx.moveTo(s.tx[midIdx], s.ty[midIdx]);
          for (let k = midIdx + 1; k <= endIdx; k++) ctx.lineTo(s.tx[k], s.ty[k]);
          ctx.stroke();
        }
        ctx.strokeStyle = `rgba(${s.r}, ${s.g}, ${s.b}, ${(alpha * 0.78).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.65, lw * 0.72);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        for (let k = 0; k <= midIdx; k++) ctx.lineTo(s.tx[k], s.ty[k]);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 253, 245, ${(alpha * 0.95).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.6, lw * 0.6);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.tx[1], s.ty[1]);
        ctx.stroke();
      }

      const sprite = this.glowAtlas.get(t < 0.28 ? '#fffdf5' : s.color);
      const glowR = s.size * (s.kind === 1 ? 1.85 : 1.95);
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, s.x - glowR, s.y - glowR, glowR * 2, glowR * 2);
    }

    ctx.restore();

    // 5. Props
    for (let i = 0; i < this.propCount; i++) {
      const p = this.props[i];
      let px = p.x, py = p.y, sc = 1, bright = 1;
      if (p.is3D) {
        const pr = this.gyro.project3D(p.wx, p.wy, p.wz, this.width, this.height);
        if (!pr.visible) continue;
        px = pr.x; py = pr.y; sc = pr.scale; bright = pr.brightness;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, (1 - p.life / p.maxLife) * 2.1 * bright));
      if (p.kind === 'bill') drawPesoBill(ctx, px, py, p.angle, 0.96 * sc);
      else if (p.kind === 'croc') drawBuwaya(ctx, px, py, 42 * sc, { angle: p.angle, briefcase: false });
      else if (p.kind === 'stamp') drawStampBadge(ctx, px, py, p.text, p.color, p.angle, 1.04 * Math.max(0.75, Math.min(1.25, sc)));
      else if (p.kind === 'duck') drawRubberDuck(ctx, px, py, 36 * sc, p.angle);
      else if (p.kind === 'rice') drawRiceBowl(ctx, px, py, 28 * sc, p.angle);
      else if (p.kind === 'confetti') {
        ctx.translate(px, py); ctx.rotate(p.angle); ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.62);
      }
      ctx.restore();
    }

    // 6. Minimalist meme cards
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
      ctx.fill(); ctx.stroke();

      if (m.img && m.img.complete && m.img.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath(); ctx.roundRect(-cardW / 2 + 8, -cardH / 2 + 8, 62, 62, 8); ctx.clip();
        ctx.drawImage(m.img, -cardW / 2 + 8, -cardH / 2 + 8, 62, 62);
        ctx.restore();
        ctx.fillStyle = '#f5f5f7'; ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        this._wrapText(ctx, m.text, -cardW / 2 + 78, -cardH / 2 + 12, cardW - 88, 14);
      } else {
        ctx.fillStyle = 'rgba(245, 197, 66, 0.16)';
        ctx.beginPath(); ctx.roundRect(-cardW / 2 + 8, -cardH / 2 + 10, 36, 36, 8); ctx.fill();
        ctx.fillStyle = '#f5c542'; ctx.font = '800 11px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(m.badge, -cardW / 2 + 26, 0);
        ctx.fillStyle = '#f5f5f7'; ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        this._wrapText(ctx, m.text, -cardW / 2 + 52, -cardH / 2 + 13, cardW - 62, 14);
      }
      ctx.restore();
    }

    // 7. Kinetic captions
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
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.9)'; ctx.shadowBlur = 10;
      ctx.lineWidth = 4.5; ctx.strokeStyle = 'rgba(0, 0, 0, 0.88)';
      ctx.fillStyle = c.color;
      ctx.strokeText(c.text, cx, cy); ctx.fillText(c.text, cx, cy);
      ctx.restore();
    }

    // 8. Subtle bright explosion wash
    if (this.flashAlpha > 0.01) {
      ctx.fillStyle = `rgba(255, 248, 230, ${(this.flashAlpha * 0.34).toFixed(3)})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // 9. Foreground Blocking Truck ("Daplin Kol")
    if (this.blockingTruck) {
      if (this.blockingTruck.active) drawBlockingTruck(ctx, this.width, this.height, this.blockingTruck.progress, this.timeSec);
      if (this.blockingTruck.showBar) drawSnapchatCaptionBar(ctx, this.width, this.height, this.blockingTruck.text, this.blockingTruck.alpha);
    }

    ctx.restore();
    this.perfLastFrameMs = (this._updateMs || 0) + (performance.now() - t0);
  }

  _drawPhysicalCracker(ctx, c, x, y, scale) {
    ctx.save();
    ctx.translate(x + c.wobble, y);
    ctx.scale(scale, scale);

    const fuseFrac = c.phase === 'fuse' ? Math.max(0, 1 - c.elapsed / c.fuseMs) : 0;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath(); ctx.ellipse(0, 22, 24, 6.5, 0, 0, Math.PI * 2); ctx.fill();

    if (c.phase === 'fuse') {
      const ember = this.haloAtlas.get('#ffae00');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.3 + 0.14 * Math.sin(this.timeSec * 40);
      ctx.drawImage(ember, -34, -14, 68, 52);
      ctx.restore();
    }

    const t = c.def.type;
    if (t === 'manoy') {
      ctx.fillStyle = '#141923'; ctx.strokeStyle = c.def.accent; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(24, 18); ctx.lineTo(-24, 18); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#22d3ee'; ctx.font = '800 8px monospace'; ctx.textAlign = 'center';
      ctx.fillText('JS', 0, 10);
    } else if (t === 'kwitis') {
      ctx.strokeStyle = '#c89b66'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(0, 32); ctx.stroke();
      ctx.fillStyle = c.def.color;
      ctx.beginPath(); ctx.roundRect(-8, -14, 16, 26, 3); ctx.fill();
      ctx.fillStyle = '#f5f5f7';
      ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(10, -13); ctx.lineTo(-10, -13); ctx.closePath(); ctx.fill();
    } else if (t === 'dynasty') {
      for (let k = -2; k <= 2; k++) {
        ctx.save(); ctx.translate(k * 9, Math.abs(k) * 2 - 2); ctx.rotate(k % 2 === 0 ? -0.35 : 0.35);
        ctx.fillStyle = '#c92a2a'; ctx.fillRect(-4, -11, 8, 22);
        ctx.fillStyle = '#ffd43b'; ctx.fillRect(-4, -2, 8, 4);
        ctx.restore();
      }
    } else if (t === 'pork' || t === 'flood') {
      ctx.fillStyle = c.def.color; ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-11, -18); ctx.lineTo(11, -18); ctx.lineTo(15, 20); ctx.lineTo(-15, 20); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = c.def.accent; ctx.fillRect(-12.5, -4, 25, 5);
    } else {
      ctx.fillStyle = c.def.color; ctx.strokeStyle = c.def.accent; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.roundRect(-14, -20, 28, 40, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(-14, -6, 28, 8);
    }

    if (c.phase === 'fuse') {
      const tipX = 12 + 12 * fuseFrac;
      const tipY = -20 - 10 * fuseFrac;
      ctx.strokeStyle = '#d4a373'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(4, -19); ctx.quadraticCurveTo(10, -28, tipX, tipY); ctx.stroke();
      const hot = this.glowAtlas.get('#fffdf5');
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(hot, tipX - 9, tipY - 9, 18, 18); ctx.restore();
      if (c.def.hypeText) {
        ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#ffe26a'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 3.2;
        ctx.strokeText(c.def.hypeText, 0, -40); ctx.fillText(c.def.hypeText, 0, -40);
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
