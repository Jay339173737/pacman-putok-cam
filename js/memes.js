// MemeManager + Procedural Cartoon/Vector Meme Renderers
// Loads assets/memes/manifest.json cleanly (zero 404s) + supports live in-app overrides.

export const MEME_SLOTS = [
  { id: 'pacman', label: 'PACMAN CAM', emoji: '🥊', defaultText: 'HAPPY NEW YEAR EVERYONE!' },
  { id: 'daplin', label: 'DAPLIN KOL TRUCK', emoji: '🚚', defaultText: 'daplin kol💔🥀' },
  { id: 'meme1', label: 'BOSSING UNLI RICE', emoji: '🍚', defaultText: 'HOY! MERRY CHRISTMAS BOSSING!' },
  { id: 'buwaya', label: 'BUWAYA BUSTER 5000', emoji: '🐊', defaultText: '₱125M IN 11 DAYS! CONFIDENTIAL \'YAN!' },
  { id: 'pork', label: 'PORK BARREL PLAP-LA', emoji: '🐷', defaultText: 'MAY INSERTION NA NAMAN! APPROVED!' },
  { id: 'dynasty', label: 'JUDAS BELT: DYNASTY', emoji: '👑', defaultText: 'BUONG PAMILYA TATAKBO SA 2027!' },
  { id: 'flood', label: 'SUPER LOLO: FLOOD CONTROL', emoji: '🦆', defaultText: 'GHOST PROJECT PALA! PERO ETO TOTOONG PUTOK!' },
  { id: 'kwitis', label: 'KWITIS NG BAYAN', emoji: '🧅', defaultText: 'LIPAD PRESYO! HAPPY NEW YEAR!' },
  { id: 'manoy', label: 'SUPER MANOY.JS', emoji: '💻', defaultText: 'DEPLOY NA SA PROD! 10/10 DALIRI SAFE!' },
];

export class MemeManager {
  constructor() {
    this.slots = new Map();
    for (const def of MEME_SLOTS) {
      this.slots.set(def.id, {
        ...def,
        imageUrl: null,
        imageEl: null,
        audioUrl: null,
        text: def.defaultText,
        durationMs: null,
        popBeatsMs: [],
        source: 'default', // 'default' | 'manifest' | 'custom'
      });
    }
    this.listeners = new Set();
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    for (const fn of this.listeners) fn(this);
  }

  async loadManifest() {
    try {
      const res = await fetch('assets/memes/manifest.json?v=10', { cache: 'no-cache' });
      if (!res.ok) return;
      const manifest = await res.json();
      if (!manifest || typeof manifest !== 'object') return;

      for (const [slotId, entry] of Object.entries(manifest)) {
        const slot = this.slots.get(slotId);
        if (!slot || !entry || typeof entry !== 'object') continue;
        if (entry.image) {
          const url = `assets/memes/${entry.image}`;
          slot.imageUrl = url;
          slot.imageEl = this._preloadImage(url);
        }
        if (entry.audio) {
          slot.audioUrl = `assets/memes/${entry.audio}`;
        }
        if (typeof entry.text === 'string' && entry.text.trim()) {
          slot.text = entry.text.trim();
        }
        if (typeof entry.durationMs === 'number') {
          slot.durationMs = entry.durationMs;
        }
        if (Array.isArray(entry.popBeatsMs)) {
          slot.popBeatsMs = entry.popBeatsMs;
        }
        slot.source = 'manifest';
      }
      this._emit();
    } catch {
      // Manifest absent or offline — gracefully use built-in procedural memes
    }
  }

  _preloadImage(url) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => this._emit();
    img.src = url;
    return img;
  }

  getSlot(slotId) {
    return this.slots.get(slotId) || null;
  }

  getAllSlots() {
    return MEME_SLOTS.map((s) => this.slots.get(s.id));
  }

  getImage(slotId) {
    const slot = this.slots.get(slotId);
    if (!slot?.imageEl || !slot.imageEl.complete || slot.imageEl.naturalWidth === 0) return null;
    return slot.imageEl;
  }

  setRuntimeOverride(slotId, { imageFile, audioFile, text }) {
    const slot = this.slots.get(slotId);
    if (!slot) return;
    if (imageFile) {
      if (slot._customImageUrl) URL.revokeObjectURL(slot._customImageUrl);
      const url = URL.createObjectURL(imageFile);
      slot._customImageUrl = url;
      slot.imageUrl = url;
      slot.imageEl = this._preloadImage(url);
      slot.source = 'custom';
    }
    if (audioFile) {
      if (slot._customAudioUrl) URL.revokeObjectURL(slot._customAudioUrl);
      const url = URL.createObjectURL(audioFile);
      slot._customAudioUrl = url;
      slot.audioUrl = url;
      slot.source = 'custom';
    }
    if (typeof text === 'string') {
      slot.text = text.trim() || slot.defaultText;
      if (slot.source === 'default' && text.trim() !== slot.defaultText) {
        slot.source = 'custom';
      }
    }
    this._emit();
  }

  resetSlot(slotId) {
    const slot = this.slots.get(slotId);
    if (!slot) return;
    if (slot._customImageUrl) {
      URL.revokeObjectURL(slot._customImageUrl);
      slot._customImageUrl = null;
    }
    if (slot._customAudioUrl) {
      URL.revokeObjectURL(slot._customAudioUrl);
      slot._customAudioUrl = null;
    }
    slot.imageUrl = null;
    slot.imageEl = null;
    slot.audioUrl = null;
    slot.text = slot.defaultText;
    slot.source = 'default';
    this._emit();
    this.loadManifest();
  }
}

// ============================================================
// Procedural Canvas Meme Art (Crisp Retina Vectors, Zero Deps)
// ============================================================

export function drawBuwaya(ctx, x, y, size = 64, opts = {}) {
  const { angle = 0, chomp = 0, flip = false, briefcase = true } = opts;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (flip) ctx.scale(-1, 1);
  const s = size / 64;
  ctx.scale(s, s);

  // Briefcase in hand
  if (briefcase) {
    ctx.fillStyle = '#4a2c15';
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = 1.6;
    ctx.fillRect(-34, 6, 20, 15);
    ctx.strokeRect(-34, 6, 20, 15);
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('₱₱₱', -24, 16);
  }

  // Barong Tagalog torso
  ctx.fillStyle = '#f8f0dc';
  ctx.strokeStyle = '#d4c39d';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-18, 2, 36, 26, 8);
  ctx.fill();
  ctx.stroke();

  // Barong embroidery strip
  ctx.strokeStyle = '#d8b46c';
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.lineTo(0, 26);
  ctx.stroke();

  // Gold chain
  ctx.strokeStyle = '#ffd43b';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 8, 9, 0.25, Math.PI - 0.25);
  ctx.stroke();

  // Crocodile head (upper snout)
  ctx.fillStyle = '#2e8b57';
  ctx.strokeStyle = '#14452b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(-2, -12, 22, 13, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Snout tip
  ctx.beginPath();
  ctx.ellipse(22, -11, 14, 7.5, -0.08 - chomp * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Lower jaw (animated chomp)
  ctx.save();
  ctx.translate(6, -5);
  ctx.rotate(chomp * 0.35);
  ctx.fillStyle = '#3da36b';
  ctx.beginPath();
  ctx.ellipse(12, 3, 15, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Grinning teeth
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(10 + i * 6, -7);
    ctx.lineTo(13 + i * 6, -1);
    ctx.lineTo(16 + i * 6, -7);
    ctx.closePath();
    ctx.fill();
  }

  // Dark politician shades
  ctx.fillStyle = '#0c0d14';
  ctx.strokeStyle = '#ffd43b';
  ctx.lineWidth = 1.5;
  ctx.fillRect(-10, -21, 14, 8);
  ctx.strokeRect(-10, -21, 14, 8);
  ctx.fillRect(6, -21, 13, 8);
  ctx.strokeRect(6, -21, 13, 8);
  ctx.beginPath();
  ctx.moveTo(4, -18);
  ctx.lineTo(6, -18);
  ctx.stroke();

  ctx.restore();
}

export function drawPesoBill(ctx, x, y, angle = 0, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#3b82c4';
  ctx.strokeStyle = '#dbeafe';
  ctx.lineWidth = 1.2;
  ctx.fillRect(-18, -9, 36, 18);
  ctx.strokeRect(-18, -9, 36, 18);
  ctx.fillStyle = '#eff6ff';
  ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('₱1000', 0, 0.5);
  ctx.restore();
}

export function drawStampBadge(ctx, x, y, text, color = '#ef4444', angle = -0.2, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.font = '900 13px system-ui, sans-serif';
  const tw = ctx.measureText(text).width + 18;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.fillRect(-tw / 2, -14, tw, 28);
  ctx.strokeRect(-tw / 2, -14, tw, 28);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 1);
  ctx.restore();
}

export function drawRubberDuck(ctx, x, y, size = 34, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const s = size / 34;
  ctx.scale(s, s);
  ctx.fillStyle = '#ffd43b';
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, 6, 14, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(6, -6, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.ellipse(14, -5, 5, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.arc(9, -8, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawRiceBowl(ctx, x, y, size = 28, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const s = size / 28;
  ctx.scale(s, s);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, -1, 10, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#ef4444';
  ctx.strokeStyle = '#ffd43b';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-12, -1);
  ctx.quadraticCurveTo(-11, 12, 0, 12);
  ctx.quadraticCurveTo(11, 12, 12, -1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// Iconic "Daplin Kol" foreground cargo truck (Green Cab + Yellow Stripe + Huge Stacked Cargo Bed)
// Rolls slowly LEFT -> RIGHT across the camera viewfinder, blocking the fireworks until they end!
export function drawBlockingTruck(ctx, width, height, progress, timeSec = 0) {
  const isLandscape = width > height;
  const cabW = isLandscape ? Math.max(250, width * 0.24) : Math.max(230, width * 0.62);
  const cargoW = isLandscape ? Math.max(width * 1.45, 1180) : Math.max(width * 2.15, 760);
  const totalW = cabW + cargoW;

  // Front of cab starts slightly past left edge and tail clears right edge at progress = 1
  const startFrontX = width * 0.14;
  const endFrontX = width + totalW + 40;
  const frontX = startFrontX + (endFrontX - startFrontX) * progress;
  const cabLeft = frontX - cabW;
  const cargoLeft = cabLeft - cargoW - 8;

  const roadBottom = height * 0.99;
  const bounce = Math.sin(timeSec * 21) * 2.4 + Math.cos(timeSec * 13) * 1.1;
  const wheelR = Math.max(26, Math.min(48, height * 0.068));
  const chassisY = roadBottom - wheelR * 0.85 + bounce;
  const cabH = Math.min(height * 0.54, isLandscape ? height * 0.62 : height * 0.52);
  const cargoH = Math.min(height * 0.66, isLandscape ? height * 0.72 : height * 0.64);

  ctx.save();

  // ---- 1. Sweeping warm headlight beam ahead of the cab ----
  const hlY = chassisY - cabH * 0.22;
  const beam = ctx.createLinearGradient(frontX, hlY, frontX + 260, hlY + 40);
  beam.addColorStop(0, 'rgba(255, 240, 190, 0.52)');
  beam.addColorStop(0.5, 'rgba(255, 214, 130, 0.18)');
  beam.addColorStop(1, 'rgba(255, 214, 130, 0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(frontX - 4, hlY - 16);
  ctx.lineTo(frontX + 260, hlY - 70);
  ctx.lineTo(frontX + 260, hlY + 130);
  ctx.lineTo(frontX - 4, hlY + 18);
  ctx.closePath();
  ctx.fill();

  // ---- 2. Massive Stacked Cargo Bed (sacks / firewood / cargo blocking the view!) ----
  const cargoTop = chassisY - cargoH;
  // Dark solid cargo core so fireworks behind are genuinely blocked
  ctx.fillStyle = '#2b1b12';
  ctx.fillRect(cargoLeft, cargoTop, cargoW, cargoH);

  // Subtle top silhouette edge caught by fireworks glow
  ctx.fillStyle = 'rgba(255, 232, 185, 0.16)';
  ctx.fillRect(cargoLeft, cargoTop, cargoW, 4);

  // Procedural stacked brown sacks / crates pattern (deterministic, fast!)
  const cols = Math.ceil(cargoW / 54);
  const rows = Math.ceil((cargoH * 0.84) / 36);
  for (let r = 0; r < rows; r++) {
    const ry = cargoTop + 6 + r * 36;
    const rowShift = (r % 2) * 24;
    for (let c = -1; c <= cols; c++) {
      const rx = cargoLeft + c * 54 + rowShift;
      if (rx + 56 < -20 || rx > width + 20) continue;
      if (rx + 50 > cabLeft - 4) continue;
      const hash = ((c * 37 + r * 91) & 255) / 255;
      const shade = Math.round(68 + hash * 48);
      const green = Math.round(44 + hash * 30);
      const blue = Math.round(28 + hash * 18);
      ctx.fillStyle = `rgb(${shade}, ${green}, ${blue})`;
      ctx.beginPath();
      ctx.roundRect(rx + 2, ry + 2, 48, 30, 8);
      ctx.fill();
      // Shadow seam between stacked sacks
      ctx.strokeStyle = 'rgba(18, 10, 6, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Subtle highlight edge
      ctx.fillStyle = 'rgba(255, 224, 180, 0.08)';
      ctx.fillRect(rx + 8, ry + 5, 32, 4);
    }
  }

  // Timber side rails & ropes holding the overloaded stack
  ctx.fillStyle = '#4a3525';
  ctx.fillRect(cargoLeft, chassisY - cargoH * 0.24, cargoW, cargoH * 0.24);
  ctx.strokeStyle = 'rgba(255, 210, 120, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = cargoLeft + 80; x < cabLeft - 12; x += 120) {
    ctx.moveTo(x, cargoTop + 6);
    ctx.lineTo(x + 28, chassisY - cargoH * 0.22);
  }
  ctx.stroke();

  // Rear red tail lights at the trailing edge
  ctx.fillStyle = '#ff2a2a';
  ctx.shadowColor = 'rgba(255, 42, 42, 0.9)';
  ctx.shadowBlur = 16;
  ctx.fillRect(cargoLeft + 2, chassisY - 38, 12, 22);
  ctx.shadowBlur = 0;

  // ---- 3. Iconic Green Truck Cab + Yellow/Orange Stripe ----
  const cabTop = chassisY - cabH;
  // White aerodynamic roof spoiler just like the real Reel
  ctx.fillStyle = '#e5e7eb';
  ctx.beginPath();
  ctx.moveTo(cabLeft + cabW * 0.08, cabTop + 2);
  ctx.lineTo(cabLeft + cabW * 0.2, cabTop - cabH * 0.2);
  ctx.lineTo(cabLeft + cabW * 0.78, cabTop + 2);
  ctx.closePath();
  ctx.fill();

  // Main green cab body
  const cabGrad = ctx.createLinearGradient(cabLeft, cabTop, cabLeft, chassisY);
  cabGrad.addColorStop(0, '#2e9e4f');
  cabGrad.addColorStop(0.55, '#1d7a3a');
  cabGrad.addColorStop(1, '#125427');
  ctx.fillStyle = cabGrad;
  ctx.beginPath();
  ctx.roundRect(cabLeft, cabTop, cabW, cabH, [12, 28, 6, 4]);
  ctx.fill();

  // Iconic yellow/orange horizontal stripe
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(cabLeft, chassisY - cabH * 0.34, cabW, cabH * 0.09);

  // Dark cab side window + grinning driver silhouette inside!
  const winX = cabLeft + cabW * 0.38;
  const winY = cabTop + cabH * 0.14;
  const winW = cabW * 0.5;
  const winH = cabH * 0.4;
  ctx.fillStyle = '#11151c';
  ctx.beginPath();
  ctx.roundRect(winX, winY, winW, winH, [8, 18, 6, 6]);
  ctx.fill();

  // Natural driver torso & shoulders leaning at the window + steering wheel
  const drvX = winX + winW * 0.56;
  const drvY = winY + winH * 0.54;
  ctx.fillStyle = '#171717'; // dark shirt + shoulders
  ctx.beginPath();
  ctx.roundRect(drvX - Math.max(24, winW * 0.22), drvY + 6, Math.max(48, winW * 0.44), winH * 0.42, 16);
  ctx.fill();
  ctx.fillStyle = '#b98967'; // neck & head
  ctx.fillRect(drvX - 7, drvY - 2, 14, 14);
  ctx.beginPath();
  ctx.arc(drvX, drvY - 12, Math.max(13, winH * 0.17), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#141414'; // hair
  ctx.beginPath();
  ctx.arc(drvX - 1, drvY - 16, Math.max(13, winH * 0.17), Math.PI * 0.92, Math.PI * 2.08);
  ctx.fill();
  // Cheeky bright white smile!
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(drvX + 3, drvY - 7, 6, 0.15, Math.PI - 0.15);
  ctx.stroke();
  // Steering wheel rim on right side of cab window
  ctx.strokeStyle = '#374151';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(winX + winW * 0.88, winY + winH * 0.92, Math.max(16, winH * 0.22), Math.PI * 1.1, Math.PI * 1.75);
  ctx.stroke();

  // Headlight glow + front door handle + chrome bumper
  ctx.fillStyle = '#fff5cc';
  ctx.shadowColor = 'rgba(255, 240, 175, 0.95)';
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.roundRect(frontX - 16, hlY - 10, 16, 20, 4);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(cabLeft + cabW * 0.42, chassisY - cabH * 0.4, 24, 6);
  ctx.fillStyle = '#9ca3af';
  ctx.fillRect(cabLeft + cabW * 0.85, chassisY - 16, cabW * 0.18, 16);

  // ---- 4. Heavy Undercarriage & Spinning 10-Wheeler Tires ----
  ctx.fillStyle = '#09090b';
  ctx.fillRect(cargoLeft, chassisY - 4, frontX - cargoLeft - 8, wheelR * 0.45);

  const wheelPositions = [
    frontX - cabW * 0.24,
    cargoLeft + cargoW * 0.78,
    cargoLeft + cargoW * 0.66,
    cargoLeft + cargoW * 0.18,
    cargoLeft + cargoW * 0.08,
  ];
  const spin = progress * Math.PI * 16;
  for (const wx of wheelPositions) {
    if (wx + wheelR < -20 || wx - wheelR > width + 20) continue;
    const wy = roadBottom - wheelR * 0.45;
    ctx.fillStyle = '#111214';
    ctx.beginPath();
    ctx.arc(wx, wy, wheelR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#374151';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#6b7280';
    ctx.beginPath();
    ctx.arc(wx, wy, wheelR * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(spin);
    ctx.fillStyle = '#1f2937';
    for (let b = 0; b < 5; b++) {
      const a = (Math.PI * 2 * b) / 5;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * wheelR * 0.26, Math.sin(a) * wheelR * 0.26, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

// Exact Snapchat-style full-width dark translucent bar replicating "daplin kol💔🥀"
export function drawSnapchatCaptionBar(ctx, width, height, text = 'daplin kol💔🥀', alpha = 1) {
  if (alpha <= 0.01) return;
  const barH = Math.max(40, Math.min(54, height * 0.068));
  const barY = Math.round(height * 0.48 - barH / 2);
  const fontSize = Math.max(19, Math.min(27, barH * 0.5));

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
  ctx.fillRect(0, barY, width, barH);

  ctx.fillStyle = '#ffffff';
  ctx.font = `400 ${fontSize}px system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width * 0.5, barY + barH * 0.51);
  ctx.restore();
}
