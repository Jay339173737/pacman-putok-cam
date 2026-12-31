// FXEngine: 60fps DPI-scaled AR Canvas engine
// - Audio-synced 2D firework shows (PACMAN CAM + BOSSING UNLI RICE)
// - Placed paputok with Gyro 3D world-anchoring (PAPUTOK + BUWAYA AR modes)
// - Pop-out animated meme cards, sparks, shockwaves, smoke, confetti, & roaming Buwaya targets

import { drawBuwaya, drawPesoBill, drawStampBadge, drawRubberDuck, drawRiceBowl } from './memes.js';

export class FXEngine {
  constructor(canvas, gyro, audio, memeManager, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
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

    this.activeCrackers = [];
    this.particles = [];
    this.shockwaves = [];
    this.smoke = [];
    this.props = [];
    this.captions = [];
    this.memeCards = [];
    this.buwayaTargets = [];

    this.shake = 0;
    this.flashAlpha = 0;
    this.buwayaScore = 0;
    this.buwayaSpawnTimer = 0;

    // Active audio-synced show state (PACMAN CAM or meme1)
    this.syncedShow = null;
  }

  resize(width, height, dpr) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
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

  stopSyncedShow() {
    this.syncedShow = null;
  }

  // Start an exact audio-synced 2D firework show (zero drift via audioEl.currentTime!)
  startSyncedShow(timeline, audioEl = null, options = {}) {
    this.syncedShow = {
      timeline,
      audioEl,
      startedAt: performance.now(),
      fired: new Set(),
      bypassGyro: options.bypassGyro !== false,
      slotId: timeline.slotId,
      isPacman: timeline.slotId === 'pacman',
    };
  }

  isSyncedShowPlaying() {
    return Boolean(this.syncedShow);
  }

  // Place & light a virtual paputok at normalized (0..1) viewport coords
  ignitePaputok(def, normX, normY) {
    if (def.type === 'synced' && def.timeline) {
      // Spawn a quick visual opener at tap point + launch full synced audio show
      const audioEl = this.audio.playMemeAudio(def.id, this.memes);
      this.startSyncedShow(def.timeline, audioEl, { bypassGyro: this.mode === 'pacman' });
      this.spawnBurst(normX * this.width, normY * this.height, ['#ff3b30', '#ffd43b', '#22c55e'], 0.8);
      return;
    }

    const anchor = this.gyro.captureAnchor(normX, normY);
    this.audio.playFuseSizzle(def.fuseMs / 1000);
    if (def.type === 'kwitis') {
      this.audio.playWhistle(0.75);
    }

    this.activeCrackers.push({
      def,
      anchor,
      elapsed: 0,
      fuseMs: def.fuseMs,
      phase: 'fuse', // 'fuse' | 'dud_wait' | 'dynasty' | 'pork' | 'rocket'
      subTimer: 0,
      subCount: 0,
      rocketOffsetY: 0,
      rocketVy: 0,
      wobble: 0,
    });
  }

  // Quick 2D celebratory burst on tap (great for Pacman extra pops)
  spawnBurst(x, y, colors = ['#ffd43b', '#ffffff', '#ff4d4d'], power = 1.0) {
    const count = Math.round(34 * power);
    this.shockwaves.push({
      x,
      y,
      r: 8,
      maxR: 95 * power,
      alpha: 0.9,
      color: colors[0] || '#ffd43b',
    });

    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      const spd = (95 + Math.random() * 210) * power;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.5,
        size: 2.2 + Math.random() * 3.0,
        color: colors[i % colors.length],
        gravity: 210,
        drag: 0.96,
      });
    }

    // Smoke puff
    for (let i = 0; i < 4; i++) {
      this.smoke.push({
        x: x + (Math.random() - 0.5) * 28,
        y: y + (Math.random() - 0.5) * 22,
        vx: (Math.random() - 0.5) * 24,
        vy: -22 - Math.random() * 28,
        r: 18 + Math.random() * 18,
        grow: 32,
        life: 0,
        maxLife: 1.4 + Math.random() * 0.8,
        alpha: 0.26,
      });
    }

    this.shake = Math.min(18, this.shake + 5.5 * power);
    if (this.mode === 'buwaya') {
      this._checkBuwayaHits(x, y, 130 * power);
    }
  }

  spawnFountain(x, y, color = '#ffe066', power = 1.0) {
    const count = Math.round(18 * power);
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 0.58;
      const angle = -Math.PI / 2 + spread;
      const spd = (240 + Math.random() * 260) * power;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 14,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.45,
        size: 2.4 + Math.random() * 2.5,
        color: i % 3 === 0 ? '#ffffff' : color,
        gravity: 260,
        drag: 0.985,
      });
    }
    this.smoke.push({
      x,
      y: y - 16,
      vx: (Math.random() - 0.5) * 20,
      vy: -55,
      r: 16,
      grow: 38,
      life: 0,
      maxLife: 1.1,
      alpha: 0.2,
    });
  }

  spawnConfetti(count = 40) {
    const palette = ['#ffd43b', '#ff3b30', '#34d399', '#38bdf8', '#f472b6', '#ffffff'];
    for (let i = 0; i < count; i++) {
      this.props.push({
        kind: 'confetti',
        x: Math.random() * this.width,
        y: -16 - Math.random() * 60,
        vx: (Math.random() - 0.5) * 120,
        vy: 110 + Math.random() * 140,
        angle: Math.random() * Math.PI * 2,
        vAngle: (Math.random() - 0.5) * 8,
        color: palette[i % palette.length],
        size: 6 + Math.random() * 5,
        life: 0,
        maxLife: 2.6 + Math.random() * 1.2,
      });
    }
  }

  spawnCaption(text, x, y, color = '#ffe047', size = 20) {
    this.captions.push({
      text,
      x: Math.max(84, Math.min(this.width - 84, x)),
      y: Math.max(86, Math.min(this.height - 230, y)),
      vy: -34,
      color,
      size,
      life: 0,
      maxLife: 1.65,
    });
  }

  spawnMemeCard(slotId, text, x, y) {
    const img = this.memes.getImage(slotId);
    const slot = this.memes.getSlot(slotId);
    const finalText = slot?.text || text || '';
    this.memeCards.push({
      slotId,
      img,
      emoji: slot?.emoji || '🔥',
      text: finalText,
      x: Math.max(96, Math.min(this.width - 96, x)),
      y: Math.max(130, Math.min(this.height - 270, y)),
      life: 0,
      maxLife: 2.4,
    });
  }

  _triggerFlash(strength = 0.4) {
    if (!this.flashEnabled) return;
    this.flashAlpha = Math.max(this.flashAlpha, strength);
    this.onBlastFlash(strength);
  }

  _detonateCracker(cracker, px, py) {
    const { def } = cracker;
    const slot = this.memes.getSlot(def.id);
    const popText = slot?.text || def.blastText || def.name;

    if (def.type === 'buwaya') {
      this.audio.playBoom(1.1);
      this.audio.playChaChing();
      this.audio.speakMemeLine(popText, def.id, this.memes);
      this._triggerFlash(0.5);
      this.spawnBurst(px, py, def.colors, 1.3);
      for (let i = 0; i < 12; i++) {
        this.props.push({
          kind: i % 4 === 0 ? 'croc' : 'bill',
          x: px,
          y: py,
          vx: (Math.random() - 0.5) * 340,
          vy: -140 - Math.random() * 240,
          angle: Math.random() * Math.PI * 2,
          vAngle: (Math.random() - 0.5) * 10,
          life: 0,
          maxLife: 2.2 + Math.random() * 0.8,
        });
      }
      this.props.push({
        kind: 'stamp',
        text: def.stampText || 'CONFIDENTIAL',
        color: '#ef4444',
        x: px,
        y: py - 24,
        vx: (Math.random() - 0.5) * 30,
        vy: -38,
        angle: -0.18 + (Math.random() - 0.5) * 0.14,
        vAngle: 0,
        life: 0,
        maxLife: 1.9,
      });
      this.spawnMemeCard(def.id, popText, px, py - 70);
      return;
    }

    if (def.type === 'pork') {
      cracker.phase = 'pork';
      cracker.subTimer = 0;
      cracker.subCount = 0;
      this.audio.speakMemeLine(popText, def.id, this.memes);
      return;
    }

    if (def.type === 'dynasty') {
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
        this.spawnCaption(def.dudText, px, py - 30, '#ffd43b', 16);
        this.props.push({
          kind: 'duck',
          x: px,
          y: py,
          vx: (Math.random() - 0.5) * 110,
          vy: -220,
          angle: 0,
          vAngle: 5.5,
          life: 0,
          maxLife: 1.8,
        });
        return;
      }
      // Surprise mega boom!
      this.audio.playBoom(1.3);
      this.audio.speakMemeLine(popText, def.id, this.memes);
      this._triggerFlash(0.62);
      this.spawnBurst(px, py, def.colors, 1.45);
      this.spawnCaption(def.blastText, px, py - 50, '#38bdf8', 22);
      this.spawnMemeCard(def.id, popText, px, py - 84);
      return;
    }

    if (def.type === 'kwitis') {
      cracker.phase = 'rocket';
      cracker.rocketVy = -580;
      this.audio.speakMemeLine(popText, def.id, this.memes);
      this.spawnCaption(def.launchText, px, py - 24, '#f0abfc', 15);
      return;
    }

    if (def.type === 'manoy') {
      this.audio.playBoom(1.2);
      this.audio.playChaChing();
      this.audio.speakMemeLine(popText, def.id, this.memes);
      this._triggerFlash(0.55);
      this.spawnBurst(px, py, def.colors, 1.38);
      this.spawnConfetti(32);
      this.spawnCaption(def.blastText, px, py - 42, '#22d3ee', 21);
      this.spawnMemeCard(def.id, popText, px, py - 86);
    }
  }

  _spawnBuwayaTarget() {
    if (this.buwayaTargets.length >= 4) return;
    const fromLeft = Math.random() < 0.5;
    this.buwayaTargets.push({
      normX: fromLeft ? 0.14 : 0.86,
      normY: 0.25 + Math.random() * 0.38,
      anchor: this.gyro.captureAnchor(fromLeft ? 0.14 : 0.86, 0.25 + Math.random() * 0.38),
      flip: !fromLeft,
      phase: Math.random() * Math.PI * 2,
      state: 'peeking', // 'peeking' | 'blasted'
      vx: 0,
      vy: 0,
      angle: 0,
      life: 0,
      quip: '',
    });
  }

  _checkBuwayaHits(bx, by, radius) {
    const quips = ['NO COMMENT!', 'SECRET!', 'MEDICAL LEAVE!', 'SUB JUDICE!'];
    for (const target of this.buwayaTargets) {
      if (target.state !== 'peeking') continue;
      const p = this.gyro.project(target.anchor, this.width, this.height, false);
      const dist = Math.hypot(p.x - bx, p.y - by);
      if (dist <= radius) {
        target.state = 'blasted';
        target.x = p.x;
        target.y = p.y;
        const dir = p.x >= bx ? 1 : -1;
        target.vx = dir * (280 + Math.random() * 140);
        target.vy = -300 - Math.random() * 140;
        target.quip = quips[Math.floor(Math.random() * quips.length)];
        this.buwayaScore += 1;
        this.onBuwayaScore(this.buwayaScore);
        this.spawnCaption(target.quip, p.x, p.y - 36, '#34d399', 18);
        this.audio.playChaChing();
      }
    }
  }

  _updateSyncedShow() {
    const show = this.syncedShow;
    if (!show) return;

    let elapsedMs = performance.now() - show.startedAt;
    if (show.audioEl && !show.audioEl.paused && Number.isFinite(show.audioEl.currentTime)) {
      elapsedMs = show.audioEl.currentTime * 1000;
    }

    for (let i = 0; i < show.timeline.events.length; i++) {
      if (show.fired.has(i)) continue;
      const ev = show.timeline.events[i];
      if (elapsedMs >= ev.ms) {
        show.fired.add(i);
        const x = ev.x * this.width;
        const y = ev.y * this.height;

        if (ev.type === 'fountain') {
          this.spawnFountain(x, y, ev.color || '#ffe066', ev.power || 1);
          if (!show.audioEl || show.audioEl.paused) this.audio.playCrackleBurst(3);
        } else if (ev.type === 'burst') {
          this.spawnBurst(x, y, ev.colors || ['#ffd43b', '#ffffff'], ev.power || 0.9);
          if (!show.audioEl || show.audioEl.paused) this.audio.playBoom(0.55);
        } else if (ev.type === 'mega') {
          this.spawnBurst(x, y, ev.colors || ['#ffd43b', '#ffffff', '#ff4d4d'], ev.power || 1.3);
          if (!show.audioEl || show.audioEl.paused) this.audio.playBoom(1.0);
        }

        if (ev.flash) this._triggerFlash(ev.flash);
        if (ev.confetti) this.spawnConfetti(show.isPacman ? 42 : 28);
        if (ev.props === 'rice') {
          for (let r = 0; r < 6; r++) {
            this.props.push({
              kind: 'rice',
              x,
              y,
              vx: (Math.random() - 0.5) * 260,
              vy: -130 - Math.random() * 190,
              angle: Math.random() * Math.PI,
              vAngle: (Math.random() - 0.5) * 7,
              life: 0,
              maxLife: 1.8 + Math.random() * 0.6,
            });
          }
        }
        if (ev.caption) {
          this.spawnCaption(ev.caption, x, Math.min(y + 42, this.height * 0.42), '#ffe047', ev.type === 'mega' ? 21 : 17);
        }
        if (ev.stickerPop) {
          if (show.isPacman) {
            this.onPacmanPeak();
          } else {
            this.spawnMemeCard(show.slotId, ev.caption, x, y + 60);
          }
        }
      }
    }

    if (elapsedMs >= show.timeline.durationMs + 400) {
      this.syncedShow = null;
    }
  }

  update(dt) {
    this.gyro.update(dt);
    this._updateSyncedShow();

    this.shake = Math.max(0, this.shake - dt * 32);
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.2);

    // Update active placed paputok
    const remainingCrackers = [];
    for (const c of this.activeCrackers) {
      const pos = this.gyro.project(c.anchor, this.width, this.height, this.mode === 'pacman');
      c.elapsed += dt * 1000;
      c.wobble = Math.sin(c.elapsed * 0.045) * 4;

      if (c.phase === 'fuse') {
        // Sizzling fuse sparks
        if (Math.random() < 0.85) {
          this.particles.push({
            x: pos.x + 18 * pos.scale,
            y: pos.y - 26 * pos.scale,
            vx: (Math.random() - 0.5) * 90,
            vy: -40 - Math.random() * 75,
            life: 0,
            maxLife: 0.24 + Math.random() * 0.16,
            size: 2.2,
            color: Math.random() < 0.5 ? '#ffe066' : '#ff6b35',
            gravity: 240,
            drag: 0.94,
          });
        }
        if (c.elapsed >= c.fuseMs) {
          this._detonateCracker(c, pos.x, pos.y);
          if (c.phase === 'fuse') continue; // single-shot done
        }
        remainingCrackers.push(c);
      } else if (c.phase === 'dud_wait') {
        c.subTimer += dt;
        if (c.subTimer >= 0.85) {
          this._detonateCracker(c, pos.x, pos.y);
          continue;
        }
        remainingCrackers.push(c);
      } else if (c.phase === 'pork') {
        c.subTimer += dt;
        if (c.subTimer >= 0.36) {
          c.subTimer = 0;
          const label = c.def.bursts[c.subCount] || 'APPROVED!';
          const bx = pos.x + (Math.random() - 0.5) * 140;
          const by = pos.y - 110 - c.subCount * 38;
          this.audio.playBoom(0.65);
          this.audio.playChaChing();
          this.spawnBurst(bx, Math.max(90, by), c.def.colors, 0.85);
          this.spawnCaption(label, bx, Math.max(96, by - 24), '#f472b6', 17);
          c.subCount += 1;
          if (c.subCount >= c.def.bursts.length) {
            this.spawnMemeCard(c.def.id, c.def.voiceLine, pos.x, pos.y - 90);
            continue;
          }
        }
        remainingCrackers.push(c);
      } else if (c.phase === 'dynasty') {
        c.subTimer += dt;
        if (c.subTimer >= 0.14) {
          c.subTimer = 0;
          const label = c.def.chainLabels[c.subCount % c.def.chainLabels.length];
          const ox = pos.x + (Math.random() - 0.5) * 120;
          const oy = pos.y + (Math.random() - 0.5) * 34;
          this.audio.playCrackleBurst(3);
          this.spawnBurst(ox, oy, c.def.colors, 0.55);
          if (c.subCount % 4 === 0) {
            this.spawnCaption(label, ox, oy - 26, '#ffd43b', 18);
          }
          c.subCount += 1;
          if (c.subCount >= 22) {
            this._triggerFlash(0.45);
            this.audio.playBoom(1.1);
            this.spawnMemeCard(c.def.id, c.def.voiceLine, pos.x, pos.y - 70);
            continue;
          }
        }
        remainingCrackers.push(c);
      } else if (c.phase === 'rocket') {
        c.rocketOffsetY += c.rocketVy * dt;
        const ry = pos.y + c.rocketOffsetY;
        this.particles.push({
          x: pos.x + (Math.random() - 0.5) * 6,
          y: ry + 14,
          vx: (Math.random() - 0.5) * 35,
          vy: 90,
          life: 0,
          maxLife: 0.35,
          size: 3,
          color: '#ffd43b',
          gravity: 80,
          drag: 0.96,
        });
        if (ry < this.height * 0.22) {
          this.audio.playBoom(1.15);
          this._triggerFlash(0.48);
          this.spawnBurst(pos.x, ry, c.def.colors, 1.35);
          this.spawnMemeCard(c.def.id, c.def.voiceLine, pos.x, Math.max(130, ry + 34));
          continue;
        }
        remainingCrackers.push(c);
      }
    }
    this.activeCrackers = remainingCrackers;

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
          t.x += t.vx * dt;
          t.y += t.vy * dt;
          t.vy += 680 * dt;
          t.angle += 9.5 * dt;
          return t.life < 1.6;
        }
        return true;
      });
    }

    // Particles
    this.particles = this.particles.filter((p) => {
      p.life += dt;
      if (p.life >= p.maxLife) return false;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.vx *= p.drag;
      p.vy *= p.drag;
      return true;
    });

    // Shockwaves
    this.shockwaves = this.shockwaves.filter((s) => {
      s.r += (s.maxR - s.r) * Math.min(1, dt * 11) + 90 * dt;
      s.alpha -= dt * 2.2;
      return s.alpha > 0.02;
    });

    // Smoke
    this.smoke = this.smoke.filter((s) => {
      s.life += dt;
      if (s.life >= s.maxLife) return false;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.r += s.grow * dt;
      return true;
    });

    // Props
    this.props = this.props.filter((p) => {
      p.life += dt;
      if (p.life >= p.maxLife) return false;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.kind === 'confetti' ? 60 : 380) * dt;
      p.angle += p.vAngle * dt;
      return true;
    });

    // Captions
    this.captions = this.captions.filter((c) => {
      c.life += dt;
      c.y += c.vy * dt;
      c.vy *= 0.94;
      return c.life < c.maxLife;
    });

    // Meme pop-out cards
    this.memeCards = this.memeCards.filter((m) => {
      m.life += dt;
      return m.life < m.maxLife;
    });
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    ctx.save();
    if (this.shake > 0.1) {
      const sx = (Math.random() - 0.5) * this.shake;
      const sy = (Math.random() - 0.5) * this.shake;
      ctx.translate(sx, sy);
    }

    // Smoke behind bright sparks
    for (const s of this.smoke) {
      const a = s.alpha * (1 - s.life / s.maxLife);
      ctx.fillStyle = `rgba(220, 224, 235, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Buwaya AR roaming targets
    for (const t of this.buwayaTargets) {
      if (t.state === 'peeking') {
        const p = this.gyro.project(t.anchor, this.width, this.height, false);
        const bob = Math.sin(t.phase) * 7;
        drawBuwaya(ctx, p.x, p.y + bob, 72 * p.scale, {
          flip: t.flip,
          chomp: 0.5 + 0.5 * Math.sin(t.phase * 1.4),
        });
      } else {
        drawBuwaya(ctx, t.x, t.y, 70, { flip: t.flip, angle: t.angle, chomp: 1 });
      }
    }

    // Active placed paputok
    for (const c of this.activeCrackers) {
      const pos = this.gyro.project(c.anchor, this.width, this.height, this.mode === 'pacman');
      this._drawCracker(ctx, c, pos.x, pos.y + (c.rocketOffsetY || 0), pos.scale);
    }

    // Shockwave rings
    for (const s of this.shockwaves) {
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = Math.max(0, s.alpha);
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Sparks / particles
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.particles) {
      const a = 1 - p.life / p.maxLife;
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * a), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Props (bills, crocs, stamps, duckies, rice bowls, confetti)
    for (const p of this.props) {
      const alpha = Math.max(0, Math.min(1, (1 - p.life / p.maxLife) * 2.2));
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.kind === 'bill') {
        drawPesoBill(ctx, p.x, p.y, p.angle, 1.0);
      } else if (p.kind === 'croc') {
        drawBuwaya(ctx, p.x, p.y, 44, { angle: p.angle, briefcase: false });
      } else if (p.kind === 'stamp') {
        drawStampBadge(ctx, p.x, p.y, p.text, p.color, p.angle, 1.12);
      } else if (p.kind === 'duck') {
        drawRubberDuck(ctx, p.x, p.y, 38, p.angle);
      } else if (p.kind === 'rice') {
        drawRiceBowl(ctx, p.x, p.y, 30, p.angle);
      } else if (p.kind === 'confetti') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
      }
      ctx.restore();
    }

    // Pop-out meme cards (shows meme image/sticker + what the firework says!)
    for (const m of this.memeCards) {
      const t = m.life / m.maxLife;
      const popScale = t < 0.14 ? 0.4 + (t / 0.14) * 0.72 : t < 0.25 ? 1.12 - ((t - 0.14) / 0.11) * 0.12 : 1;
      const alpha = t > 0.75 ? (1 - t) / 0.25 : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(m.x, m.y);
      ctx.scale(popScale, popScale);

      // Card container
      const cardW = 190;
      const cardH = m.img ? 104 : 68;
      ctx.fillStyle = 'rgba(14, 14, 24, 0.9)';
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 16);
      ctx.fill();
      ctx.stroke();

      if (m.img && m.img.complete && m.img.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(-cardW / 2 + 8, -cardH / 2 + 8, 62, 62, 12);
        ctx.clip();
        ctx.drawImage(m.img, -cardW / 2 + 8, -cardH / 2 + 8, 62, 62);
        ctx.restore();

        ctx.fillStyle = '#ffe047';
        ctx.font = '800 11px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        this._wrapText(ctx, m.text, -cardW / 2 + 78, -cardH / 2 + 14, cardW - 88, 14);
      } else {
        ctx.font = '24px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(m.emoji, -cardW / 2 + 12, 0);

        ctx.fillStyle = '#ffe047';
        ctx.font = '800 11px system-ui, sans-serif';
        ctx.textBaseline = 'top';
        this._wrapText(ctx, m.text, -cardW / 2 + 44, -cardH / 2 + 16, cardW - 56, 14);
      }
      ctx.restore();
    }

    // Floating kinetic captions
    for (const c of this.captions) {
      const t = c.life / c.maxLife;
      const alpha = t < 0.15 ? t / 0.15 : t > 0.72 ? (1 - t) / 0.28 : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = `900 ${c.size}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.fillStyle = c.color;
      ctx.strokeText(c.text, c.x, c.y);
      ctx.fillText(c.text, c.x, c.y);
      ctx.restore();
    }

    // Subtle blast flash overlay inside FX canvas
    if (this.flashAlpha > 0.01) {
      ctx.fillStyle = `rgba(255, 244, 214, ${(this.flashAlpha * 0.45).toFixed(3)})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    ctx.restore();
  }

  _drawCracker(ctx, c, x, y, scale) {
    ctx.save();
    ctx.translate(x + c.wobble, y);
    ctx.scale(scale, scale);

    // Perspective ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 26, 26, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body wrapper
    ctx.fillStyle = c.def.color;
    ctx.strokeStyle = c.def.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-22, -22, 44, 44, 12);
    ctx.fill();
    ctx.stroke();

    // Burning fuse cord
    ctx.strokeStyle = '#d4a373';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(8, -22);
    ctx.quadraticCurveTo(18, -32, 20, -26);
    ctx.stroke();

    // Emoji icon
    ctx.font = '24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.def.icon, 0, 1);

    // Hype label during fuse countdown
    const label = c.def.hypeText || '';
    if (label && c.phase === 'fuse') {
      ctx.font = '800 11px system-ui, sans-serif';
      ctx.fillStyle = '#ffe047';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3.5;
      ctx.strokeText(label, 0, -40);
      ctx.fillText(label, 0, -40);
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
