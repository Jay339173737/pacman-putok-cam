// App Controller: PAPUTOK CAM / PACMAN PUTOK CAM 2027
// Default hero mode: PACMAN CAM (front camera, 2D pop-out synced to iconic Pacman audio!)

import { CameraEngine } from './camera.js';
import { GyroTracker } from './gyro.js';
import { MemeManager } from './memes.js';
import { AudioEngine } from './audio.js';
import { PAPUTOK_LIST, PACMAN_TIMELINE, getPaputokById } from './paputok.js';
import { FXEngine } from './fx-engine.js';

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
const pacmanOverlay = document.getElementById('pacman-overlay');
const pacmanBanner = document.getElementById('pacman-banner');
const pacmanHeadline = document.getElementById('pacman-headline');
const pacmanSticker = document.getElementById('pacman-corner-sticker');
const pacmanStickerImg = document.getElementById('pacman-sticker-img');
const pacmanStickerFallback = document.getElementById('pacman-sticker-fallback');

const paputokStrip = document.getElementById('paputok-strip');
const modeButtons = Array.from(document.querySelectorAll('.mode-btn'));
const btnShutter = document.getElementById('btn-shutter');
const shutterEmoji = document.getElementById('shutter-emoji');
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

function showToast(message, durationMs = 2400) {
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
      <span class="paputok-icon" aria-hidden="true">${p.icon}</span>
      <span class="paputok-meta">
        <span class="paputok-name">${p.name}</span>
        <span class="paputok-sub">${p.subtitle}</span>
      </span>
    `;
    btn.addEventListener('click', () => {
      selectedPaputokId = p.id;
      renderPaputokPicker();
      showToast(`${p.icon} ${p.name} ready!`);
    });
    paputokStrip.appendChild(btn);
  }
}

function renderMemeModal() {
  memeSlotList.innerHTML = '';
  for (const slot of memes.getAllSlots()) {
    const card = document.createElement('div');
    card.className = 'meme-slot-card';

    const thumbHtml = slot.imageUrl
      ? `<img class="meme-slot-thumb" src="${slot.imageUrl}" alt="${slot.label}" />`
      : `<span style="font-size:20px">${slot.emoji}</span>`;

    card.innerHTML = `
      <div class="meme-slot-head">
        <div class="meme-slot-title">
          ${thumbHtml}
          <span>${slot.label}</span>
        </div>
        <div class="meme-slot-actions">
          <label class="chip-btn ${slot.imageUrl ? 'has-file' : ''}">
            ${slot.imageUrl ? '✓ Image' : '+ Image'}
            <input type="file" accept="image/*" data-kind="image" data-slot="${slot.id}" />
          </label>
          <label class="chip-btn ${slot.audioUrl ? 'has-file' : ''}">
            ${slot.audioUrl ? '✓ Audio' : '+ Audio'}
            <input type="file" accept="audio/*" data-kind="audio" data-slot="${slot.id}" />
          </label>
          <button type="button" class="chip-btn chip-test" data-test="${slot.id}">▶ Test</button>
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
      showToast(`Updated ${kind} for ${slotId}!`);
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
      memeModal.hidden = true;
      if (slotId === 'pacman') {
        setMode('pacman');
        startPacmanShow();
      } else {
        setMode('paputok');
        selectedPaputokId = slotId;
        renderPaputokPicker();
        fx.ignitePaputok(getPaputokById(slotId), 0.5, 0.54);
      }
    });
  });

  memeSlotList.querySelectorAll('button[data-reset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      memes.resetSlot(btn.dataset.reset);
      showToast(`Reset ${btn.dataset.reset} to default.`);
    });
  });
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
  const audioEl = audio.playMemeAudio('pacman', memes);
  fx.startSyncedShow(PACMAN_TIMELINE, audioEl, { bypassGyro: true });
  pacmanBanner.classList.remove('is-popping');
  void pacmanBanner.offsetWidth;
  pacmanBanner.classList.add('is-popping');
  showToast('🥊 HAPPY NEW YEAR EVERYONE! Fireworks synced!');
}

async function setMode(nextMode) {
  if (currentMode === nextMode) return;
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
    shutterEmoji.textContent = '🥊';
    btnShutter.setAttribute('aria-label', 'Play Pacman New Year fireworks');
    tapHint.textContent = "Tap 🥊 for Manny's Happy New Year Fireworks!";
    const ok = await camera.switchToFacing('user');
    showToast(ok ? '🥊 PACMAN CAM • Front Camera Ready!' : '🥊 PACMAN CAM • Tap 🥊 to blast!');
  } else if (nextMode === 'buwaya') {
    shutterEmoji.textContent = '🐊';
    btnShutter.setAttribute('aria-label', 'Fire paputok at Buwaya');
    tapHint.textContent = 'Tap near any peeking 🐊 Buwaya to blast it!';
    await camera.switchToFacing('environment');
    showToast('🐊 BUWAYA AR: Blast peeking crocs!');
  } else {
    shutterEmoji.textContent = '🔥';
    btnShutter.setAttribute('aria-label', 'Ignite virtual paputok');
    tapHint.textContent = 'Tap viewfinder to aim & ignite • or press 🔥';
    await camera.switchToFacing('environment');
  }
}

function handleShutter() {
  audio.unlock();
  hideTapHint();
  if (currentMode === 'pacman') {
    startPacmanShow();
    return;
  }
  const def = getPaputokById(selectedPaputokId);
  const nx = 0.5 + (Math.random() - 0.5) * 0.24;
  const ny = 0.54 + (Math.random() - 0.5) * 0.14;
  fx.ignitePaputok(def, nx, ny);
}

// ---- Events ----

fxCanvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  hideTapHint();
  const rect = fxCanvas.getBoundingClientRect();
  const normX = (e.clientX - rect.left) / rect.width;
  const normY = (e.clientY - rect.top) / rect.height;

  showFocusReticle(e.clientX, e.clientY);

  if (currentMode === 'pacman') {
    // Extra instant pop-pop burst where tapped + start Manny show if not running
    fx.spawnBurst(e.clientX - rect.left, e.clientY - rect.top, ['#ffd43b', '#ffffff', '#ff4d4d'], 0.95);
    if (!fx.isSyncedShowPlaying()) {
      startPacmanShow();
    } else {
      audio.playBoom(0.5);
    }
    return;
  }

  fx.ignitePaputok(getPaputokById(selectedPaputokId), normX, normY);
});

fxCanvas.addEventListener('pointermove', (e) => {
  const rect = fxCanvas.getBoundingClientRect();
  const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
  gyro.setPointerNormalized(nx, ny);
});

modeButtons.forEach((btn) => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

btnShutter.addEventListener('click', handleShutter);

btnFlip.addEventListener('click', async () => {
  audio.unlock();
  const ok = await camera.flipCamera();
  if (ok) {
    showToast(camera.facingMode === 'user' ? 'Front camera active' : 'Rear camera active');
  } else {
    showToast(camera.lastError || 'Camera unavailable — Night Street active');
  }
});

btnSnapshot.addEventListener('click', () => {
  audio.playShutterClick();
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
  snapshotIcon.hidden = true;
  showToast('📸 Saved photo PNG!');
});

btnGyro.addEventListener('click', async () => {
  if (gyro.enabled) {
    gyro.disable();
    btnGyro.classList.remove('is-active');
    btnGyro.setAttribute('aria-pressed', 'false');
    showToast('AR Gyro Anchor OFF');
    return;
  }
  const res = await gyro.enable();
  if (res.ok) {
    btnGyro.classList.add('is-active');
    btnGyro.setAttribute('aria-pressed', 'true');
    showToast(res.mode === 'gyro' ? '🧭 AR Gyro Anchor ON (for Paputok & Buwaya)' : '🧭 Desktop AR Parallax ON');
  } else {
    showToast('Gyro permission denied');
  }
});

btnVoice.addEventListener('click', () => {
  const next = !audio.voiceEnabled;
  audio.setVoiceEnabled(next);
  btnVoice.classList.toggle('is-active', next);
  btnVoice.setAttribute('aria-pressed', String(next));
  showToast(next ? '🗣️ Meme voices ON' : '🗣️ Meme voices OFF');
});

btnAudio.addEventListener('click', () => {
  const nextMuted = !audio.muted;
  audio.setMuted(nextMuted);
  btnAudio.classList.toggle('is-active', !nextMuted);
  btnAudio.setAttribute('aria-pressed', String(!nextMuted));
  audioIcon.textContent = nextMuted ? '🔇' : '🔊';
  showToast(nextMuted ? 'Audio muted' : 'Audio ON');
});

btnFlash.addEventListener('click', () => {
  const next = !fx.flashEnabled;
  fx.setFlashEnabled(next);
  btnFlash.classList.toggle('is-active', next);
  btnFlash.setAttribute('aria-pressed', String(next));
});

btnCameraToggle.addEventListener('click', async () => {
  const live = await camera.toggleCameraEnabled();
  showToast(live ? '📷 Live camera ON' : '🌙 Night Street Mode ON');
});

btnMemes.addEventListener('click', () => {
  renderMemeModal();
  memeModal.hidden = false;
});
btnMemeClose.addEventListener('click', () => { memeModal.hidden = true; });
memeModalBackdrop.addEventListener('click', () => { memeModal.hidden = true; });

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.code === 'Space') {
    e.preventDefault();
    handleShutter();
  } else if (e.key.toLowerCase() === 'f') {
    btnFlip.click();
  } else if (e.key.toLowerCase() === 'm') {
    btnAudio.click();
  } else if (e.key >= '1' && e.key <= String(PAPUTOK_LIST.length)) {
    const idx = Number(e.key) - 1;
    selectedPaputokId = PAPUTOK_LIST[idx].id;
    if (currentMode === 'pacman') setMode('paputok');
    renderPaputokPicker();
    showToast(`${PAPUTOK_LIST[idx].icon} ${PAPUTOK_LIST[idx].name}`);
  }
});

// Resize & Main Loop
function handleResize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.resizeBackdrop(w, h, dpr);
  fx.resize(w, h, dpr);
}
window.addEventListener('resize', handleResize);
handleResize();

let lastTs = performance.now();
function loop(ts) {
  const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
  lastTs = ts;
  camera.drawNightFallback(dt, fx.getFlashIntensity());
  fx.update(dt);
  fx.render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Boot!
memes.onChange(() => {
  syncPacmanOverlayAssets();
  if (!memeModal.hidden) renderMemeModal();
});
renderPaputokPicker();
memes.loadManifest().then(() => {
  syncPacmanOverlayAssets();
});

// Try starting front camera immediately for Pacman Cam (graceful Night Street fallback if blocked/absent)
camera.start('user').then((ok) => {
  if (!ok && camera.lastError) {
    showToast('🌙 Night Street Mode ready — tap 🥊 for Pacman!');
  }
});
