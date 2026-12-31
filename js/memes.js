// MemeManager + Procedural Cartoon/Vector Meme Renderers
// Loads assets/memes/manifest.json cleanly (zero 404s) + supports live in-app overrides.

export const MEME_SLOTS = [
  { id: 'pacman', label: 'PACMAN CAM', emoji: '🥊', defaultText: 'HAPPY NEW YEAR EVERYONE!' },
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
      const res = await fetch('assets/memes/manifest.json?v=4', { cache: 'no-cache' });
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
