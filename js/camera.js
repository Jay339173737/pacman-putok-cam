// CameraEngine: Android-style front/back getUserMedia + Night Street fallback + PNG snapshot compositor

export class CameraEngine {
  constructor(videoEl, bgCanvas) {
    this.video = videoEl;
    this.bgCanvas = bgCanvas;
    this.bgCtx = bgCanvas.getContext('2d');
    this.stream = null;
    this.facingMode = 'environment'; // 'environment' (back) or 'user' (front)
    this.isLive = false;
    this.cameraDisabledByUser = false;
    this.lastError = '';
    this.time = 0;

    // Pre-generate deterministic stars & barangay rooftop skyline
    this.stars = Array.from({ length: 68 }, (_, i) => ({
      x: ((i * 73.13) % 100) / 100,
      y: ((i * 41.77) % 62) / 100,
      r: 0.7 + ((i * 19) % 10) * 0.14,
      twinkle: (i * 1.37) % (Math.PI * 2),
      speed: 1.2 + ((i * 7) % 10) * 0.22,
    }));

    this.buildings = [
      { x: 0.0, w: 0.14, h: 0.24, roof: 'flat', windows: 6 },
      { x: 0.13, w: 0.16, h: 0.31, roof: 'gable', windows: 8 },
      { x: 0.28, w: 0.12, h: 0.21, roof: 'flat', windows: 4 },
      { x: 0.39, w: 0.18, h: 0.29, roof: 'tank', windows: 9 },
      { x: 0.56, w: 0.14, h: 0.22, roof: 'gable', windows: 5 },
      { x: 0.69, w: 0.17, h: 0.34, roof: 'flat', windows: 10 },
      { x: 0.85, w: 0.16, h: 0.25, roof: 'gable', windows: 6 },
    ];
  }

  get mirrored() {
    return this.isLive && this.facingMode === 'user';
  }

  async start(facingMode = this.facingMode) {
    if (this.cameraDisabledByUser) return false;
    this.facingMode = facingMode;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.isLive = false;
      this.lastError = 'No camera API — using Night Street mode';
      this._syncVideoClasses();
      return false;
    }

    this.stopTracks();

    const preferredConstraints = {
      audio: false,
      video: {
        facingMode: { ideal: this.facingMode },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    };

    try {
      this.stream = await navigator.mediaDevices.getUserMedia(preferredConstraints);
    } catch (err) {
      // Fallback for desktops/browsers rejecting ideal facingMode constraints
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
      } catch (err2) {
        this.isLive = false;
        this.lastError = err2?.name === 'NotAllowedError'
          ? 'Camera blocked — Night Street mode active'
          : 'No camera found — Night Street mode active';
        this._syncVideoClasses();
        return false;
      }
    }

    this.video.srcObject = this.stream;
    try {
      await this.video.play();
    } catch {
      // Ignore autoplay promise rejection until gesture
    }

    // Detect actual facing mode if track reports it
    const track = this.stream.getVideoTracks()[0];
    const settings = track?.getSettings?.();
    if (settings?.facingMode === 'user' || settings?.facingMode === 'environment') {
      this.facingMode = settings.facingMode;
    }

    this.isLive = true;
    this.lastError = '';
    this._syncVideoClasses();
    return true;
  }

  stopTracks() {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      this.stream = null;
    }
    this.video.srcObject = null;
  }

  async flipCamera() {
    this.cameraDisabledByUser = false;
    const next = this.facingMode === 'user' ? 'environment' : 'user';
    return this.start(next);
  }

  async switchToFacing(mode) {
    if (this.cameraDisabledByUser) return false;
    if (this.isLive && this.facingMode === mode) return true;
    return this.start(mode);
  }

  toggleCameraEnabled() {
    if (this.isLive) {
      this.cameraDisabledByUser = true;
      this.isLive = false;
      this.stopTracks();
      this._syncVideoClasses();
      return false;
    }
    this.cameraDisabledByUser = false;
    return this.start(this.facingMode);
  }

  _syncVideoClasses() {
    this.video.classList.toggle('is-live', this.isLive);
    this.video.classList.toggle('is-mirrored', this.isLive && this.facingMode === 'user');
  }

  resizeBackdrop(width, height, dpr) {
    this.bgCanvas.width = Math.max(1, Math.floor(width * dpr));
    this.bgCanvas.height = Math.max(1, Math.floor(height * dpr));
    this.bgCanvas.style.width = `${width}px`;
    this.bgCanvas.style.height = `${height}px`;
    this.bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.bgWidth = width;
    this.bgHeight = height;
  }

  drawNightFallback(dt, activeFlash = 0) {
    if (this.isLive) return;
    const ctx = this.bgCtx;
    const w = this.bgWidth || this.bgCanvas.clientWidth || 390;
    const h = this.bgHeight || this.bgCanvas.clientHeight || 844;
    this.time += dt;

    // Warm festive Philippine midnight sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#040611');
    sky.addColorStop(0.45, '#0c1229');
    sky.addColorStop(0.76, '#1f162f');
    sky.addColorStop(1, '#26131c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Subtle city horizon glow + reactive blast bounce
    const glowAlpha = 0.28 + Math.min(0.45, activeFlash * 0.4);
    const horizonGlow = ctx.createRadialGradient(w * 0.5, h * 0.72, 10, w * 0.5, h * 0.72, w * 0.85);
    horizonGlow.addColorStop(0, `rgba(255, 136, 40, ${glowAlpha.toFixed(3)})`);
    horizonGlow.addColorStop(0.55, `rgba(180, 50, 90, ${(glowAlpha * 0.42).toFixed(3)})`);
    horizonGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = horizonGlow;
    ctx.fillRect(0, 0, w, h);

    // Twinkling stars
    for (const s of this.stars) {
      const a = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(this.time * s.speed + s.twinkle));
      ctx.fillStyle = `rgba(255, 246, 224, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft glowing full/crescent moon (no hard opaque cutout circle)
    const mx = w * 0.8;
    const my = h * 0.16;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 240, 186, 0.92)';
    ctx.shadowColor = 'rgba(255, 220, 120, 0.52)';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(mx, my, 19, 0.35 * Math.PI, 1.85 * Math.PI, false);
    ctx.quadraticCurveTo(mx + 1, my - 2, mx + 19 * Math.cos(0.35 * Math.PI), my + 19 * Math.sin(0.35 * Math.PI));
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Distant barangay skyline silhouettes
    const baseY = h * 0.82;
    ctx.fillStyle = '#080912';
    for (const b of this.buildings) {
      const bx = b.x * w;
      const bw = b.w * w + 2;
      const bh = b.h * h * 0.62;
      const by = baseY - bh;

      ctx.fillRect(bx, by, bw, bh + (h - baseY));

      if (b.roof === 'gable') {
        ctx.beginPath();
        ctx.moveTo(bx - 3, by + 2);
        ctx.lineTo(bx + bw * 0.5, by - 22);
        ctx.lineTo(bx + bw + 3, by + 2);
        ctx.closePath();
        ctx.fill();
      } else if (b.roof === 'tank') {
        ctx.fillRect(bx + bw * 0.55, by - 16, bw * 0.25, 16);
      }

      // Warm lit house windows
      ctx.fillStyle = 'rgba(255, 205, 110, 0.48)';
      const cols = 3;
      for (let i = 0; i < b.windows; i++) {
        if ((i * 7 + b.windows) % 3 === 0) continue;
        const col = i % cols;
        const row = Math.floor(i / cols);
        const wx = bx + 10 + col * ((bw - 20) / cols);
        const wy = by + 16 + row * 22;
        if (wy + 12 < baseY - 8) {
          ctx.fillRect(wx, wy, 7, 10);
        }
      }
      ctx.fillStyle = '#080912';
    }

    // Iconic Pinoy street fiesta bunting / banderitas lines
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.64);
    ctx.quadraticCurveTo(w * 0.5, h * 0.72, w, h * 0.61);
    ctx.stroke();

    const flagColors = ['#ff4d4d', '#ffd43b', '#38bdf8', '#4ade80', '#f472b6'];
    const flagCount = 14;
    for (let i = 1; i < flagCount; i++) {
      const t = i / flagCount;
      const fx = t * w;
      const fy = (1 - t) * (1 - t) * (h * 0.64) + 2 * (1 - t) * t * (h * 0.72) + t * t * (h * 0.61);
      ctx.fillStyle = flagColors[i % flagColors.length];
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(fx - 6, fy);
      ctx.lineTo(fx + 6, fy - 1);
      ctx.lineTo(fx, fy + 14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Subtle ground asphalt fade for placed paputok
    const ground = ctx.createLinearGradient(0, baseY - 20, 0, h);
    ground.addColorStop(0, 'rgba(9, 8, 16, 0.15)');
    ground.addColorStop(0.45, 'rgba(12, 11, 20, 0.92)');
    ground.addColorStop(1, '#06060b');
    ctx.fillStyle = ground;
    ctx.fillRect(0, baseY - 20, w, h - baseY + 20);
  }

  captureCompositePhoto(fxCanvas, options = {}) {
    const { mode = 'paputok', pacmanHeadline = 'HAPPY NEW YEAR EVERYONE!', pacmanImg = null } = options;
    const width = Math.max(1, fxCanvas.clientWidth || 720);
    const height = Math.max(1, fxCanvas.clientHeight || 1280);
    const scale = Math.min(2, window.devicePixelRatio || 1);

    const out = document.createElement('canvas');
    out.width = Math.floor(width * scale);
    out.height = Math.floor(height * scale);
    const ctx = out.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    // 1. Background (live video cover-crop or night backdrop)
    if (this.isLive && this.video.videoWidth > 0 && this.video.videoHeight > 0) {
      const vw = this.video.videoWidth;
      const vh = this.video.videoHeight;
      const videoAspect = vw / vh;
      const canvasAspect = width / height;
      let sx = 0, sy = 0, sw = vw, sh = vh;
      if (videoAspect > canvasAspect) {
        sw = vh * canvasAspect;
        sx = (vw - sw) * 0.5;
      } else {
        sh = vw / canvasAspect;
        sy = (vh - sh) * 0.5;
      }
      ctx.save();
      if (this.facingMode === 'user') {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(this.video, sx, sy, sw, sh, 0, 0, width, height);
      ctx.restore();
    } else {
      ctx.drawImage(this.bgCanvas, 0, 0, width, height);
    }

    // 2. FX Canvas
    ctx.drawImage(fxCanvas, 0, 0, width, height);

    // 3. Pacman Cam Overlay (if active)
    if (mode === 'pacman') {
      // Corner live badge
      ctx.fillStyle = 'rgba(210, 22, 34, 0.92)';
      this._roundRect(ctx, 16, 20, 128, 28, 14);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('● LIVE • GenSan', 28, 34);

      if (pacmanImg && pacmanImg.complete && pacmanImg.naturalWidth > 0) {
        ctx.save();
        this._roundRect(ctx, width - 88, 18, 70, 70, 14);
        ctx.clip();
        ctx.drawImage(pacmanImg, width - 88, 18, 70, 70);
        ctx.restore();
        ctx.strokeStyle = '#ffd43b';
        ctx.lineWidth = 3;
        this._roundRect(ctx, width - 88, 18, 70, 70, 14);
        ctx.stroke();
      }

      ctx.save();
      const fontSize = Math.max(22, Math.min(44, width * 0.068));
      ctx.font = `900 ${fontSize}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#7a1100';
      ctx.fillStyle = '#ffe047';
      ctx.strokeText(pacmanHeadline.toUpperCase(), width * 0.5, height - 42);
      ctx.fillText(pacmanHeadline.toUpperCase(), width * 0.5, height - 42);
      ctx.restore();
    }

    // 4. Subtle watermark badge
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    this._roundRect(ctx, 14, height - 30, 178, 20, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAPUTOK CAM • 10/10 DALIRI', 24, height - 20);

    const dataUrl = out.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `paputok-cam-${mode}-2027.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();

    return dataUrl;
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
