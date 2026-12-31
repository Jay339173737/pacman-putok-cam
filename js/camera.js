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

  drawNightFallback(dt, ambient = null, viewAngles = null) {
    if (this.isLive) return;
    const ctx = this.bgCtx;
    const w = this.bgWidth || this.bgCanvas.clientWidth || 390;
    const h = this.bgHeight || this.bgCanvas.clientHeight || 844;
    this.time += dt;

    // Tilt-reactive sky shift when in AR sky modes (PAPUTOK / BUWAYA AR); static in PACMAN CAM
    const pitchShiftY = viewAngles ? (viewAngles.pitchDeg * (h * 0.0115)) : 0;
    const yawShiftX = viewAngles ? -(viewAngles.yawDeg * (w * 0.012)) : 0;
    const horizonY = h * 0.83 + pitchShiftY;

    // Cinematic midnight sky (deepens subtly as you tilt upward into open sky)
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#020308');
    sky.addColorStop(0.52, '#060914');
    sky.addColorStop(0.84, '#0d0e1c');
    sky.addColorStop(1, '#08070d');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Subtle real-time atmospheric light scatter from bright explosions
    const amb = typeof ambient === 'object' && ambient ? ambient : { x: 0.5, y: 0.35, r: 255, g: 165, b: 60, intensity: typeof ambient === 'number' ? ambient : 0 };
    if (amb.intensity > 0.01) {
      const gx = amb.x * w;
      const gy = amb.y * h;
      const rad = Math.max(w, h) * 0.78;
      const bounce = ctx.createRadialGradient(gx, gy, 0, gx, gy, rad);
      bounce.addColorStop(0, `rgba(${amb.r}, ${amb.g}, ${amb.b}, ${(amb.intensity * 0.28).toFixed(3)})`);
      bounce.addColorStop(0.42, `rgba(${amb.r}, ${amb.g}, ${amb.b}, ${(amb.intensity * 0.1).toFixed(3)})`);
      bounce.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = bounce;
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle warm distant city haze along the moving horizon
    if (horizonY > -80 && horizonY < h + 220) {
      const horizon = ctx.createRadialGradient(w * 0.5, horizonY, 10, w * 0.5, horizonY, Math.max(w, h) * 0.6);
      horizon.addColorStop(0, 'rgba(255, 160, 80, 0.12)');
      horizon.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = horizon;
      ctx.fillRect(0, 0, w, h);
    }

    // Crisp twinkling stars with natural parallax wrapping
    const starOffsetX = yawShiftX * 0.45;
    const starOffsetY = pitchShiftY * 0.62;
    for (const s of this.stars) {
      const a = 0.28 + 0.58 * (0.5 + 0.5 * Math.sin(this.time * s.speed + s.twinkle));
      let sx = ((s.x * w + starOffsetX) % w + w) % w;
      let sy = ((s.y * h * 1.45 + starOffsetY) % (h * 0.92) + (h * 0.92)) % (h * 0.92);
      if (sy > horizonY + 12) continue;
      ctx.fillStyle = `rgba(240, 244, 255, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Understated crescent moon (moves naturally with sky yaw/pitch in AR modes)
    let mx = w * (w > h ? 0.64 : 0.62) + yawShiftX * 0.55;
    let my = h * (w > h ? 0.18 : 0.21) + pitchShiftY * 0.72;
    if (my > -40 && my < horizonY - 24 && mx > -40 && mx < w + 40) {
      ctx.save();
      ctx.fillStyle = 'rgba(248, 238, 200, 0.88)';
      ctx.shadowColor = 'rgba(248, 224, 150, 0.35)';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(mx, my, 16, 0.35 * Math.PI, 1.85 * Math.PI, false);
      ctx.quadraticCurveTo(mx + 1, my - 2, mx + 16 * Math.cos(0.35 * Math.PI), my + 16 * Math.sin(0.35 * Math.PI));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Distant barangay skyline silhouettes anchored to moving horizon
    if (horizonY < h + 180) {
      const baseY = horizonY;
      ctx.fillStyle = '#06070c';
      for (const b of this.buildings) {
        const bx = ((b.x * w + yawShiftX * 0.9) % (w * 1.15) + (w * 1.15)) % (w * 1.15) - w * 0.075;
        const bw = b.w * w + 2;
        const bh = b.h * h * 0.55;
        const by = baseY - bh;

        ctx.fillRect(bx, by, bw, Math.max(bh + 24, h - by + 20));

        if (b.roof === 'gable') {
          ctx.beginPath();
          ctx.moveTo(bx - 3, by + 2);
          ctx.lineTo(bx + bw * 0.5, by - 20);
          ctx.lineTo(bx + bw + 3, by + 2);
          ctx.closePath();
          ctx.fill();
        } else if (b.roof === 'tank') {
          ctx.fillRect(bx + bw * 0.55, by - 14, bw * 0.25, 14);
        }

        // Soft distant lit windows
        ctx.fillStyle = 'rgba(255, 208, 130, 0.3)';
        const cols = 3;
        for (let i = 0; i < b.windows; i++) {
          if ((i * 7 + b.windows) % 3 === 0) continue;
          const col = i % cols;
          const row = Math.floor(i / cols);
          const wx = bx + 10 + col * ((bw - 20) / cols);
          const wy = by + 16 + row * 22;
          if (wy + 10 < baseY - 8 && wy < h) {
            ctx.fillRect(wx, wy, 6, 8);
          }
        }
        ctx.fillStyle = '#06070c';
      }

      // Restrained warm street string lights
      ctx.save();
      const sLeft = h * 0.68 + pitchShiftY;
      const sMid = h * 0.74 + pitchShiftY;
      const sRight = h * 0.66 + pitchShiftY;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, sLeft);
      ctx.quadraticCurveTo(w * 0.5, sMid, w, sRight);
      ctx.stroke();

      const bulbs = 12;
      for (let i = 1; i < bulbs; i++) {
        const t = i / bulbs;
        const fx = t * w;
        const fy = (1 - t) * (1 - t) * sLeft + 2 * (1 - t) * t * sMid + t * t * sRight;
        ctx.fillStyle = 'rgba(255, 214, 130, 0.55)';
        ctx.beginPath();
        ctx.arc(fx, fy + 2, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Subtle ground fade
      if (baseY - 12 < h) {
        const ground = ctx.createLinearGradient(0, baseY - 12, 0, h);
        ground.addColorStop(0, 'rgba(6, 7, 12, 0.2)');
        ground.addColorStop(0.5, 'rgba(7, 7, 11, 0.92)');
        ground.addColorStop(1, '#040407');
        ctx.fillStyle = ground;
        ctx.fillRect(0, baseY - 12, w, Math.max(0, h - baseY + 12));
      }
    }
  }

  drawCompositeFrame(ctx, width, height, fxCanvas, options = {}) {
    const { mode = 'paputok', pacmanHeadline = 'HAPPY NEW YEAR EVERYONE!', pacmanImg = null } = options;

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

    // 3. Pacman Cam Overlay (if active, landscape-aware positioning)
    if (mode === 'pacman') {
      const isLandscape = width > height;
      const badgeX = isLandscape ? 20 : 16;
      const stickerSize = isLandscape ? 66 : 68;
      const stickerX = width - stickerSize - 18;

      ctx.fillStyle = 'rgba(217, 38, 38, 0.9)';
      this._roundRect(ctx, badgeX, 18, 118, 26, 6);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('● LIVE • GENSAN', badgeX + 10, 31);

      if (pacmanImg && pacmanImg.complete && pacmanImg.naturalWidth > 0) {
        ctx.save();
        this._roundRect(ctx, stickerX, 18, stickerSize, stickerSize, 12);
        ctx.clip();
        ctx.drawImage(pacmanImg, stickerX, 18, stickerSize, stickerSize);
        ctx.restore();
        ctx.strokeStyle = 'rgba(245, 197, 66, 0.9)';
        ctx.lineWidth = 2;
        this._roundRect(ctx, stickerX, 18, stickerSize, stickerSize, 12);
        ctx.stroke();
      }

      ctx.save();
      const fontSize = Math.max(20, Math.min(40, isLandscape ? height * 0.068 : width * 0.06));
      ctx.font = `900 ${fontSize}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.fillStyle = '#ffe26a';
      ctx.strokeText(pacmanHeadline.toUpperCase(), width * 0.5, height - (isLandscape ? 26 : 42));
      ctx.fillText(pacmanHeadline.toUpperCase(), width * 0.5, height - (isLandscape ? 26 : 42));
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
  }

  captureCompositePhoto(fxCanvas, options = {}) {
    const width = Math.max(1, fxCanvas.clientWidth || 720);
    const height = Math.max(1, fxCanvas.clientHeight || 1280);
    const scale = Math.min(2, window.devicePixelRatio || 1);

    const out = document.createElement('canvas');
    out.width = Math.floor(width * scale);
    out.height = Math.floor(height * scale);
    const ctx = out.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    this.drawCompositeFrame(ctx, width, height, fxCanvas, options);

    const dataUrl = out.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `paputok-cam-${options.mode || 'paputok'}-2027.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();

    return dataUrl;
  }

  isRecording() {
    return Boolean(this._recorder && this._recorder.state === 'recording');
  }

  startVideoRecording(fxCanvas, getOverlayOptions, audioTracks = []) {
    if (this.isRecording()) return { ok: false, reason: 'already_recording' };
    if (typeof MediaRecorder === 'undefined') {
      return { ok: false, reason: 'unsupported' };
    }

    const srcW = Math.max(1, fxCanvas.clientWidth || 720);
    const srcH = Math.max(1, fxCanvas.clientHeight || 1280);
    const maxEdge = 1280;
    const ratio = Math.min(1, maxEdge / Math.max(srcW, srcH));
    const recW = Math.max(2, Math.floor((srcW * ratio) / 2) * 2);
    const recH = Math.max(2, Math.floor((srcH * ratio) / 2) * 2);

    const recCanvas = document.createElement('canvas');
    recCanvas.width = recW;
    recCanvas.height = recH;
    const recCtx = recCanvas.getContext('2d');

    if (typeof recCanvas.captureStream !== 'function') {
      return { ok: false, reason: 'unsupported' };
    }

    const drawTick = () => {
      try {
        recCtx.clearRect(0, 0, recW, recH);
        this.drawCompositeFrame(recCtx, recW, recH, fxCanvas, getOverlayOptions());
      } catch {
        // ignore transient frame error
      }
    };
    drawTick();

    const stream = recCanvas.captureStream(30);
    for (const track of audioTracks) {
      if (track && track.readyState === 'live') {
        stream.addTrack(track);
      }
    }

    const candidates = [
      'video/mp4;codecs=avc1,mp4a.40.2',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    let mimeType = '';
    for (const m of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(m)) { mimeType = m; break; }
      } catch { /* ignore */ }
    }

    let recorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_500_000 })
        : new MediaRecorder(stream);
    } catch {
      recorder = new MediaRecorder(stream);
    }

    const chunks = [];
    const startedAt = performance.now();
    this._recChunks = chunks;
    this._recMime = recorder.mimeType || mimeType || 'video/webm';
    this._recTimer = setInterval(drawTick, 1000 / 30);
    this._recStream = stream;
    this._recStartedAt = startedAt;
    this._recorder = recorder;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.start(150);
    return { ok: true, mimeType: this._recMime };
  }

  stopVideoRecording() {
    return new Promise((resolve) => {
      const recorder = this._recorder;
      if (!recorder || recorder.state === 'inactive') {
        resolve(null);
        return;
      }
      clearInterval(this._recTimer);
      this._recTimer = null;

      recorder.onstop = () => {
        const mimeType = this._recMime || 'video/webm';
        const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(this._recChunks || [], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const durationMs = performance.now() - (this._recStartedAt || performance.now());

        if (this._recStream) {
          for (const t of this._recStream.getVideoTracks()) {
            try { t.stop(); } catch { /* ignore */ }
          }
          this._recStream = null;
        }
        this._recorder = null;
        this._recChunks = [];
        resolve({ blob, url, mimeType, ext, durationMs });
      };

      try {
        recorder.stop();
      } catch {
        resolve(null);
      }
    });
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
