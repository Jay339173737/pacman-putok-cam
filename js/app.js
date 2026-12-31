// App Controller: PACMAN PUTOK CAM 2027
// Minimal Android-style Camera shell + realistic object-pooled fireworks
// Default hero mode: PACMAN CAM (front camera, audio.currentTime * 1000 synced fireworks)

// Polyfill CanvasRenderingContext2D.prototype.roundRect for older Android / FB in-app WebViews
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    const rad = Math.min(Array.isArray(r) ? r[0] : (r || 0), Math.abs(w) / 2, Math.abs(h) / 2);
    this.moveTo(x + rad, y);
    this.arcTo(x + w, y, x + w, y + h, rad);
    this.arcTo(x + w, y + h, x, y + h, rad);
    this.arcTo(x, y + h, x, y, rad);
    this.arcTo(x, y, x + w, y, rad);
    this.closePath();
    return this;
  };
}

import { CameraEngine } from './camera.js?v=4';
import { GyroTracker } from './gyro.js?v=4';
import { MemeManager } from './memes.js?v=4';
import { AudioEngine } from './audio.js?v=4';
import { PAPUTOK_LIST, PACMAN_TIMELINE, getPaputokById } from './paputok.js?v=4';
import { FXEngine } from './fx-engine.js?v=4';

const shell = document.getElementById('camera-shell');
const videoEl = document.getElementById('camera-feed');
const bgCanvas = document.getElementById('bg-canvas');
const fxCanvas = document.getElementById('fx-canvas');
const focusReticle = document.getElementById('focus-reticle');
const shutterFlash = document.getElementById('shutter-flash');
const tapHint = document.getElementById('tap-hint');
const statusToast = document.getElementById('status-toast');

const buwayaHud = document.getElementById('buwaya-hud');
const buwayaScoreEl = document.getElementById('buwaya-score');
const skyPrompt = document.getElementById('sky-prompt');
const skyPitchEl = document.getElementById('sky-pitch');
const btnCalibrate = document.getElementById('btn-calibrate');
const btnMotionPerm = document.getElementById('btn-motion-perm');
const pacmanOverlay = document.getElementById('pacman-overlay');
const pacmanBanner = document.getElementById('pacman-banner');
const pacmanHeadline = document.getElementById('pacman-headline');
const pacmanSticker = document.getElementById('pacman-corner-sticker');
const pacmanStickerImg = document.getElementById('pacman-sticker-img');
const pacmanStickerFallback = document.getElementById('pacman-sticker-fallback');

const paputokStrip = document.getElementById('paputok-strip');
const modeButtons = Array.from(document.querySelectorAll('.mode-btn'));
const btnShutter = document.getElementById('btn-shutter');
const btnSnapshot = document.getElementById('btn-snapshot');
const snapshotThumb = document.getElementById('snapshot-thumb');
const snapshotIcon = document.getElementById('snapshot-icon');
const btnFlip = document.getElementById('btn-flip');

const btnGyro = document.getElementById('btn-gyro');
const btnVoice = document.getElementById('btn-voice');
const btnAudio = document.getElementById('btn-audio');
const audioIcon = document.getElementById('audio-icon');
const btnFlash = document.getElementById('btn-flash');
const btnMemes = document.getElementById('btn-memes');
const btnCameraToggle = document.getElementById('btn-camera-toggle');

const memeModal = document.getElementById('meme-modal');
const memeModalBackdrop = document.getElementById('meme-modal-backdrop');
const btnMemeClose = document.getElementById('btn-meme-close');
const memeSlotList = document.getElementById('meme-slot-list');

// Core Engines
const camera = new CameraEngine(videoEl, bgCanvas);
const gyro = new GyroTracker();
const memes = new MemeManager();
const audio = new AudioEngine();
const fx = new FXEngine(fxCanvas, gyro, audio, memes, {
  onBuwayaScore: (score) => {
    buwayaScoreEl.textContent = String(score);
  },
  onPacmanPeak: () => {
    pacmanBanner.classList.remove('is-popping');
    pacmanSticker.classList.remove('is-popping');
    void pacmanBanner.offsetWidth;
    pacmanBanner.classList.add('is-popping');
    pacmanSticker.classList.add('is-popping');
  },
});

let currentMode = 'pacman';
let selectedPaputokId = PAPUTOK_LIST[0].id;
let hasShotOnce = false;
let toastTimer = null;
let rafId = null;
let lastTs = performance.now();
let lastPitchText = '';

// Pointer drag-to-look state (smooth desktop / non-gyro sky tilting!)
let dragState = {
  active: false,
  moved: false,
  startX: 0,
  startY: 0,
  lastX: 0,
  lastY: 0,
};

function updateSkyPromptUI() {
  const isAR = currentMode === 'paputok' || currentMode === 'buwaya';
  skyPrompt.hidden = !isAR;
  if (!isAR) return;

  btnMotionPerm.hidden = gyro.permissionState !== 'prompt';
  const v = gyro.getViewAngles();
  const rounded = Math.round(v.pitchDeg);
  const label = `${rounded >= 0 ? '+' : ''}${rounded}°`;
  if (label !== lastPitchText) {
    lastPitchText = label;
    skyPitchEl.textContent = label;
  }
  // Collapse guide copy cleanly once the user tilts up toward the sky or fires once
  skyPrompt.classList.toggle('is-compact', v.pitchDeg > 14 || (hasShotOnce && gyro.permissionState !== 'prompt'));
}

function haptic(ms = 10) {
  try {
    if (
      typeof navigator.vibrate === 'function' &&
      (!navigator.userActivation || navigator.userActivation.hasBeenActive)
    ) {
      navigator.vibrate(ms);
    }
  } catch {
    // ignore unsupported environments
  }
}

function showToast(message, durationMs = 2200) {
  statusToast.textContent = message;
  statusToast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    statusToast.hidden = true;
  }, durationMs);
}

function hideTapHint() {
  if (!hasShotOnce) {
    hasShotOnce = true;
    tapHint.classList.add('is-hidden');
  }
}

function syncPacmanOverlayAssets() {
  const slot = memes.getSlot('pacman');
  if (slot?.imageUrl) {
    pacmanStickerImg.src = slot.imageUrl;
    pacmanStickerImg.hidden = false;
    pacmanStickerFallback.hidden = true;
  } else {
    pacmanStickerImg.hidden = true;
    pacmanStickerFallback.hidden = false;
  }
  if (slot?.text) {
    pacmanHeadline.textContent = slot.text.toUpperCase();
  }
}

function renderPaputokPicker() {
  paputokStrip.innerHTML = '';
  for (const p of PAPUTOK_LIST) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'paputok-card' + (p.id === selectedPaputokId ? ' is-selected' : '');
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(p.id === selectedPaputokId));
    btn.innerHTML = `
      <span class="paputok-swatch" style="background:${p.color}" aria-hidden="true"></span>
      <span class="paputok-meta">
        <span class="paputok-name">${p.name}</span>
        <span class="paputok-sub">${p.subtitle}</span>
      </span>
    `;
    btn.addEventListener('click', () => {
      selectedPaputokId = p.id;
      haptic(8);
      renderPaputokPicker();
      showToast(`${p.name} selected`, 1400);
    });
    paputokStrip.appendChild(btn);
  }
}

function renderMemeModal() {
  memeSlotList.innerHTML = '';
  for (const slot of memes.getAllSlots()) {
    const card = document.createElement('div');
    card.className = 'meme-slot-card';

    const initials = slot.label.slice(0, 2).toUpperCase();
    const thumbHtml = slot.imageUrl
      ? `<img class="meme-slot-thumb" src="${slot.imageUrl}" alt="${slot.label}" width="30" height="30" />`
      : `<span class="meme-slot-badge" aria-hidden="true">${initials}</span>`;

    card.innerHTML = `
      <div class="meme-slot-head">
        <div class="meme-slot-title">
          ${thumbHtml}
          <span>${slot.label}</span>
        </div>
        <div class="meme-slot-actions">
          <label class="chip-btn ${slot.imageUrl ? 'has-file' : ''}">
            ${slot.imageUrl ? 'Image set' : '+ Image'}
            <input type="file" accept="image/*" data-kind="image" data-slot="${slot.id}" />
          </label>
          <label class="chip-btn ${slot.audioUrl ? 'has-file' : ''}">
            ${slot.audioUrl ? 'Audio set' : '+ Audio'}
            <input type="file" accept="audio/*" data-kind="audio" data-slot="${slot.id}" />
          </label>
          <button type="button" class="chip-btn chip-test" data-test="${slot.id}">Test</button>
          ${slot.source !== 'default' ? `<button type="button" class="chip-btn chip-reset" data-reset="${slot.id}">Reset</button>` : ''}
        </div>
      </div>
      <input type="text" class="meme-text-input" data-text="${slot.id}" value="${slot.text.replace(/"/g, '&quot;')}" placeholder="Pop-up caption text..." />
    `;
    memeSlotList.appendChild(card);
  }

  memeSlotList.querySelectorAll('input[type="file"]').forEach((input) => {
    input.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const slotId = input.dataset.slot;
      const kind = input.dataset.kind;
      memes.setRuntimeOverride(slotId, {
        imageFile: kind === 'image' ? file : undefined,
        audioFile: kind === 'audio' ? file : undefined,
      });
      showToast(`Updated ${kind} for ${slotId}`);
    });
  });

  memeSlotList.querySelectorAll('input[data-text]').forEach((input) => {
    input.addEventListener('change', () => {
      memes.setRuntimeOverride(input.dataset.text, { text: input.value });
    });
  });

  memeSlotList.querySelectorAll('button[data-test]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slotId = btn.dataset.test;
      audio.unlock();
      closeMemeModal();
      if (slotId === 'pacman') {
        setMode('pacman');
        startPacmanShow();
      } else {
        setMode('paputok');
        selectedPaputokId = slotId;
        renderPaputokPicker();
        fx.ignitePaputok(getPaputokById(slotId), 0.5, 0.56);
      }
    });
  });

  memeSlotList.querySelectorAll('button[data-reset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      memes.resetSlot(btn.dataset.reset);
      showToast(`Reset ${btn.dataset.reset}`);
    });
  });
}

function openMemeModal() {
  renderMemeModal();
  memeModal.hidden = false;
  btnMemeClose.focus();
}

function closeMemeModal() {
  if (memeModal.hidden) return;
  memeModal.hidden = true;
  btnMemes.focus();
}

function showFocusReticle(clientX, clientY) {
  const rect = fxCanvas.getBoundingClientRect();
  focusReticle.style.left = `${clientX - rect.left}px`;
  focusReticle.style.top = `${clientY - rect.top}px`;
  focusReticle.classList.remove('is-visible');
  void focusReticle.offsetWidth;
  focusReticle.classList.add('is-visible');
}

function startPacmanShow() {
  audio.unlock();
  hideTapHint();
  haptic(14);
  const audioEl = audio.playMemeAudio('pacman', memes);
  fx.startSyncedShow(PACMAN_TIMELINE, audioEl, { bypassGyro: true });
  // Immediate opening visual feedback so tap never feels dead while mobile audio warms up
  fx.spawnFountain(window.innerWidth * 0.8, window.innerHeight * 0.84, '#ffe066', 0.9);
  fx.spawnArchetypeBurst(window.innerWidth * 0.5, window.innerHeight * 0.24, 'chrysanthemum', ['#ffd43b', '#fff6e5'], 0.82);
  pacmanBanner.classList.remove('is-popping');
  void pacmanBanner.offsetWidth;
  pacmanBanner.classList.add('is-popping');
}

async function setMode(nextMode) {
  if (currentMode === nextMode) return;
  haptic(10);
  audio.stopMemeAudio();
  audio.stopSpeech();
  currentMode = nextMode;
  shell.dataset.mode = nextMode;

  modeButtons.forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.mode === nextMode);
  });

  pacmanOverlay.hidden = nextMode !== 'pacman';
  buwayaHud.hidden = nextMode !== 'buwaya';
  fx.setMode(nextMode);

  if (nextMode === 'pacman') {
    btnShutter.setAttribute('aria-label', 'Play Pacman New Year fireworks');
    tapHint.textContent = 'Tap shutter or viewfinder to launch';
    updateSkyPromptUI();
    const ok = await camera.switchToFacing('user');
    showToast(ok ? 'Front camera active' : 'Pacman Cam · Night Street mode', 1600);
  } else if (nextMode === 'buwaya') {
    btnShutter.setAttribute('aria-label', 'Fire paputok at Buwaya');
    tapHint.textContent = 'Tap near peeking crocs · drag to look';
    const autoOn = gyro.tryAutoEnable();
    if (autoOn) {
      btnGyro.classList.add('is-active');
      btnGyro.setAttribute('aria-pressed', 'true');
    }
    updateSkyPromptUI();
    await camera.switchToFacing('environment');
    showToast('Tilt toward the sky · tap to fire', 1800);
  } else {
    btnShutter.setAttribute('aria-label', 'Ignite virtual paputok');
    tapHint.textContent = 'Tap sky to launch · drag or arrows to tilt';
    const autoOn = gyro.tryAutoEnable();
    if (autoOn) {
      btnGyro.classList.add('is-active');
      btnGyro.setAttribute('aria-pressed', 'true');
    }
    updateSkyPromptUI();
    await camera.switchToFacing('environment');
  }
}

function handleShutter() {
  audio.unlock();
  hideTapHint();
  haptic(12);
  if (currentMode === 'pacman') {
    startPacmanShow();
    return;
  }
  const def = getPaputokById(selectedPaputokId);
  const isLandscape = window.innerWidth > window.innerHeight;
  const nx = (isLandscape ? 0.44 : 0.5) + (Math.random() - 0.5) * 0.22;
  const ny = (isLandscape ? 0.62 : 0.56) + (Math.random() - 0.5) * 0.12;
  fx.ignitePaputok(def, nx, ny);
}

// ---- Events ----

// Pointer interaction: quick tap launches into the sky; drag pans/tilts the sky in AR modes!
fxCanvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  dragState.active = true;
  dragState.moved = false;
  dragState.startX = e.clientX;
  dragState.startY = e.clientY;
  dragState.lastX = e.clientX;
  dragState.lastY = e.clientY;
});

fxCanvas.addEventListener('pointermove', (e) => {
  const rect = fxCanvas.getBoundingClientRect();
  const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
  gyro.setPointerNormalized(nx, ny);

  if (dragState.active && currentMode !== 'pacman' && !gyro.hasSensorData) {
    const dx = e.clientX - dragState.lastX;
    const dy = e.clientY - dragState.lastY;
    if (Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY) > 24) {
      dragState.moved = true;
    }
    if (dragState.moved) {
      // Drag up looks up into sky; drag right pans left/right naturally
      gyro.adjustManualLook(-dx * 0.16, dy * 0.16);
      updateSkyPromptUI();
    }
    dragState.lastX = e.clientX;
    dragState.lastY = e.clientY;
  }
});

const finishPointer = (e) => {
  if (!dragState.active) return;
  const wasDrag = dragState.moved;
  dragState.active = false;
  if (wasDrag) return;

  hideTapHint();
  const rect = fxCanvas.getBoundingClientRect();
  const normX = (e.clientX - rect.left) / rect.width;
  const normY = (e.clientY - rect.top) / rect.height;

  showFocusReticle(e.clientX, e.clientY);
  haptic(8);

  if (currentMode === 'pacman') {
    fx.spawnArchetypeBurst(
      e.clientX - rect.left,
      e.clientY - rect.top,
      Math.random() < 0.45 ? 'willow' : 'chrysanthemum',
      ['#ffd43b', '#fff6e5', '#ff453a'],
      0.95,
    );
    if (!fx.isSyncedShowPlaying()) {
      startPacmanShow();
    } else {
      audio.playBoom(0.45);
    }
    return;
  }

  fx.ignitePaputok(getPaputokById(selectedPaputokId), normX, normY);
  updateSkyPromptUI();
};

fxCanvas.addEventListener('pointerup', finishPointer);
fxCanvas.addEventListener('pointercancel', () => { dragState.active = false; });
fxCanvas.addEventListener('pointerleave', () => { dragState.active = false; });
window.addEventListener('pointerup', () => { dragState.active = false; });

btnCalibrate.addEventListener('click', () => {
  haptic(10);
  gyro.calibrate();
  updateSkyPromptUI();
  showToast('Horizon calibrated to current angle', 1600);
});

btnMotionPerm.addEventListener('click', async () => {
  haptic(10);
  const res = await gyro.enable();
  if (res.ok) {
    btnGyro.classList.add('is-active');
    btnGyro.setAttribute('aria-pressed', 'true');
    showToast('Motion sensors enabled · tilt toward sky', 1800);
  } else {
    showToast('Motion blocked · drag screen to tilt sky', 2200);
  }
  updateSkyPromptUI();
});

modeButtons.forEach((btn) => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

btnShutter.addEventListener('click', handleShutter);

btnFlip.addEventListener('click', async () => {
  audio.unlock();
  haptic(10);
  const ok = await camera.flipCamera();
  if (ok) {
    showToast(camera.facingMode === 'user' ? 'Front camera' : 'Rear camera', 1400);
  } else {
    showToast(camera.lastError || 'Night Street mode active', 1800);
  }
});

btnSnapshot.addEventListener('click', () => {
  audio.playShutterClick();
  haptic(14);
  shutterFlash.classList.remove('is-flashing');
  void shutterFlash.offsetWidth;
  shutterFlash.classList.add('is-flashing');

  const dataUrl = camera.captureCompositePhoto(fxCanvas, {
    mode: currentMode,
    pacmanHeadline: memes.getSlot('pacman')?.text || 'HAPPY NEW YEAR EVERYONE!',
    pacmanImg: memes.getImage('pacman'),
  });
  snapshotThumb.src = dataUrl;
  snapshotThumb.hidden = false;
  snapshotIcon.style.opacity = '0';
  showToast('Snapshot saved', 1500);
});

btnGyro.addEventListener('click', async () => {
  haptic(8);
  if (gyro.enabled) {
    gyro.disable();
    btnGyro.classList.remove('is-active');
    btnGyro.setAttribute('aria-pressed', 'false');
    showToast('AR anchor off', 1300);
    return;
  }
  const res = await gyro.enable();
  if (res.ok) {
    btnGyro.classList.add('is-active');
    btnGyro.setAttribute('aria-pressed', 'true');
    showToast(res.mode === 'gyro' ? 'AR gyro anchor on' : 'AR parallax on', 1500);
  } else {
    showToast('Motion permission denied', 1800);
  }
});

btnVoice.addEventListener('click', () => {
  haptic(8);
  const next = !audio.voiceEnabled;
  audio.setVoiceEnabled(next);
  btnVoice.classList.toggle('is-active', next);
  btnVoice.setAttribute('aria-pressed', String(next));
  showToast(next ? 'Voice lines on' : 'Voice lines off', 1300);
});

btnAudio.addEventListener('click', () => {
  haptic(8);
  const nextMuted = !audio.muted;
  audio.setMuted(nextMuted);
  btnAudio.classList.toggle('is-active', !nextMuted);
  btnAudio.setAttribute('aria-pressed', String(!nextMuted));
  audioIcon.textContent = nextMuted ? 'Audio muted' : 'Audio on';
  showToast(nextMuted ? 'Audio muted' : 'Audio on', 1300);
});

btnFlash.addEventListener('click', () => {
  haptic(8);
  const next = !fx.flashEnabled;
  fx.setFlashEnabled(next);
  btnFlash.classList.toggle('is-active', next);
  btnFlash.setAttribute('aria-pressed', String(next));
});

btnCameraToggle.addEventListener('click', async () => {
  haptic(8);
  const live = await camera.toggleCameraEnabled();
  btnCameraToggle.setAttribute('aria-pressed', String(live));
  showToast(live ? 'Live camera on' : 'Night Street mode', 1400);
});

btnMemes.addEventListener('click', openMemeModal);
btnMemeClose.addEventListener('click', closeMemeModal);
memeModalBackdrop.addEventListener('click', closeMemeModal);

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !memeModal.hidden) {
    closeMemeModal();
    return;
  }
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.code === 'Space') {
    e.preventDefault();
    handleShutter();
  } else if (e.key === 'ArrowUp' && currentMode !== 'pacman') {
    e.preventDefault();
    gyro.adjustManualLook(0, 6);
    updateSkyPromptUI();
  } else if (e.key === 'ArrowDown' && currentMode !== 'pacman') {
    e.preventDefault();
    gyro.adjustManualLook(0, -6);
    updateSkyPromptUI();
  } else if (e.key === 'ArrowLeft' && currentMode !== 'pacman') {
    e.preventDefault();
    gyro.adjustManualLook(-8, 0);
    updateSkyPromptUI();
  } else if (e.key === 'ArrowRight' && currentMode !== 'pacman') {
    e.preventDefault();
    gyro.adjustManualLook(8, 0);
    updateSkyPromptUI();
  } else if (e.key.toLowerCase() === 'c' && currentMode !== 'pacman') {
    btnCalibrate.click();
  } else if (e.key.toLowerCase() === 'f') {
    btnFlip.click();
  } else if (e.key.toLowerCase() === 'm') {
    btnAudio.click();
  } else if (e.key >= '1' && e.key <= String(PAPUTOK_LIST.length)) {
    const idx = Number(e.key) - 1;
    selectedPaputokId = PAPUTOK_LIST[idx].id;
    if (currentMode === 'pacman') setMode('paputok');
    renderPaputokPicker();
    showToast(PAPUTOK_LIST[idx].name, 1400);
  }
});

// ---- Orientation-safe Resize & Lifecycle ----

function handleResize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.visualViewport?.width || window.innerWidth;
  const h = window.visualViewport?.height || window.innerHeight;
  camera.resizeBackdrop(w, h, dpr);
  fx.resize(w, h, dpr);
}

window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => {
  gyro.handleOrientationChange();
  setTimeout(handleResize, 60);
  setTimeout(handleResize, 240);
});
if (screen.orientation?.addEventListener) {
  screen.orientation.addEventListener('change', () => {
    gyro.handleOrientationChange();
    setTimeout(handleResize, 60);
  });
}
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', handleResize);
}
handleResize();

function loop(ts) {
  if (document.hidden) {
    rafId = null;
    return;
  }
  const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
  lastTs = ts;
  try {
    const viewAngles = currentMode === 'pacman' ? null : gyro.getViewAngles();
    camera.drawNightFallback(dt, fx.getAmbientLight(), viewAngles);
    fx.update(dt);
    fx.render();
    if (currentMode !== 'pacman') updateSkyPromptUI();
  } catch (err) {
    console.warn('Frame render recovered:', err);
  }
  rafId = requestAnimationFrame(loop);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  } else {
    lastTs = performance.now();
    if (rafId === null) rafId = requestAnimationFrame(loop);
  }
});

rafId = requestAnimationFrame(loop);

// ---- Boot ----
memes.onChange(() => {
  syncPacmanOverlayAssets();
  if (!memeModal.hidden) renderMemeModal();
});
renderPaputokPicker();
memes.loadManifest().then(() => {
  syncPacmanOverlayAssets();
  audio.preloadMemeAudio('pacman', memes);
  audio.preloadMemeAudio('meme1', memes);
});

camera.start('user').then((ok) => {
  btnCameraToggle.setAttribute('aria-pressed', String(ok));
  if (!ok && camera.lastError) {
    showToast('Night Street · tap shutter', 2200);
  }
});

// Lightweight debug/test handle for orientation & launch QA
window.__paputokSky = { gyro, fx, camera, setMode };
