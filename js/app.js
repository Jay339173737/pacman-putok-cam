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

import { CameraEngine } from './camera.js?v=14';
import { GyroTracker } from './gyro.js?v=14';
import { MemeManager } from './memes.js?v=14';
import { AudioEngine } from './audio.js?v=14';
import { PAPUTOK_LIST, PACMAN_TIMELINE, getPaputokById } from './paputok.js?v=14';
import { FXEngine } from './fx-engine.js?v=14';
import { NukeShow } from './nuke.js?v=14';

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
const btnAudio = document.getElementById('btn-audio');
const audioIcon = document.getElementById('audio-icon');
const btnFlash = document.getElementById('btn-flash');
const btnMemes = document.getElementById('btn-memes');
const btnRecord = document.getElementById('btn-record');
const recBtnLabel = document.getElementById('rec-btn-label');
const btnPlayVideo = document.getElementById('btn-play-video');
const recBadge = document.getElementById('rec-badge');
const recTimeEl = document.getElementById('rec-time');
const nyCountdownEl = document.getElementById('ny-countdown');
const nyTagEl = document.getElementById('ny-tag');
const nyClockEl = document.getElementById('ny-clock');
const btnCameraToggle = document.getElementById('btn-camera-toggle');
const cameraCta = document.getElementById('camera-cta');
const cameraCtaHint = document.getElementById('camera-cta-hint');
const btnEnableCamera = document.getElementById('btn-enable-camera');
const btnSkipCamera = document.getElementById('btn-skip-camera');
const btnDismissCameraCta = document.getElementById('btn-dismiss-camera-cta');

const memeModal = document.getElementById('meme-modal');
const memeModalBackdrop = document.getElementById('meme-modal-backdrop');
const btnMemeClose = document.getElementById('btn-meme-close');
const memeSlotList = document.getElementById('meme-slot-list');

const videoModal = document.getElementById('video-modal');
const videoModalBackdrop = document.getElementById('video-modal-backdrop');
const btnVideoClose = document.getElementById('btn-video-close');
const videoPlayer = document.getElementById('recorded-video-player');
const videoMetaEl = document.getElementById('video-modal-meta');
const btnVideoReplay = document.getElementById('btn-video-replay');
const btnVideoDownload = document.getElementById('btn-video-download');

// Core Engines
const camera = new CameraEngine(videoEl, bgCanvas);
const gyro = new GyroTracker();
const memes = new MemeManager();
const audio = new AudioEngine();
const fx = new FXEngine(fxCanvas, gyro, audio, memes, {
  getGoodbyeFrame: () => {
    const wide = fx.width > fx.height;
    const strip = paputokStrip.getBoundingClientRect();
    const top = Math.max(nyCountdownEl.getBoundingClientRect().bottom, buwayaHud.getBoundingClientRect().bottom) + 8;
    const bottom = strip.top - 24;
    return {
      x: wide ? strip.left + strip.width / 2 : fx.width / 2,
      y: (top + bottom) / 2,
      width: Math.max(90, Math.min(1000, strip.width * .92)),
      height: Math.max(60, Math.min(fx.height * .52, (bottom - top) * .86)),
    };
  },
  onGoodbye: active => {
    shell.classList.toggle('goodbye-playing', active);
    if (active) {
      hideTapHint();
      dismissCameraCta();
    }
  },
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
const nukeDialog = document.getElementById('nuke-dialog');
const nukeInput = document.getElementById('nuke-message');
const nukeLaunch = document.getElementById('nuke-launch');
const nukeAnnouncement = document.getElementById('nuke-announcement');
let nukeMessage = '';
let nukeShow = null;
let hasShotOnce = false;
let toastTimer = null;
let rafId = null;
let lastTs = performance.now();
let lastPitchText = '';
let recTimerInterval = null;
let recStartMs = 0;
let lastVideo = null;
let cameraCtaDismissed = false;
let wasBeforeMidnight = false;
let lastCountdownText = '';
const NEW_YEAR_2027_MS = new Date(2027, 0, 1, 0, 0, 0).getTime();

function syncCameraCta() {
  const show = !camera.isLive && !cameraCtaDismissed;
  cameraCta.hidden = !show;
  shell.classList.toggle('has-camera-cta', show);
}

function updateNewYearCountdown() {
  if (!nyCountdownEl || !nyTagEl || !nyClockEl) return;
  const remainingMs = NEW_YEAR_2027_MS - Date.now();
  if (remainingMs > 0) {
    wasBeforeMidnight = true;
    const totalSec = Math.ceil(remainingMs / 1000);
    const days = Math.floor(totalSec / 86400);
    const hrs = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const hh = String(hrs).padStart(2, '0');
    const mm = String(mins).padStart(2, '0');
    const ss = String(secs).padStart(2, '0');
    const formatted = days > 0 ? `${days}d ${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`;
    if (formatted !== lastCountdownText) {
      lastCountdownText = formatted;
      nyTagEl.textContent = '2027';
      nyClockEl.textContent = formatted;
      nyCountdownEl.classList.remove('is-new-year');
    }
  } else {
    const label = 'HAPPY NEW YEAR!';
    if (label !== lastCountdownText) {
      lastCountdownText = label;
      nyTagEl.textContent = '2027';
      nyClockEl.textContent = label;
      nyCountdownEl.classList.add('is-new-year');
    }
    if (wasBeforeMidnight) {
      wasBeforeMidnight = false;
      showToast('HAPPY NEW YEAR 2027!', 3500);
      if (currentMode === 'pacman') {
        startPacmanShow();
      } else {
        const w = window.innerWidth;
        const h = window.innerHeight;
        fx.spawnArchetypeBurst(w * 0.25, h * 0.28, 'willow', ['#ffd43b', '#ff9d1a'], 1.45);
        fx.spawnArchetypeBurst(w * 0.5, h * 0.2, 'salute', ['#ffd43b', '#fff6e5', '#ff3b30'], 1.55);
        fx.spawnArchetypeBurst(w * 0.75, h * 0.28, 'chrysanthemum', ['#34d399', '#38bdf8', '#ffd43b'], 1.45);
      }
    }
  }
}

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
    btnShutter.classList.remove('is-inviting');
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

function updateNukeForm() {
  nukeLaunch.disabled = !nukeInput.value.trim();
  document.getElementById('nuke-count').textContent = `${nukeInput.value.length} / ${nukeInput.maxLength}`;
}

function editNuke() {
  if (nukeShow || nukeDialog.open) return;
  selectedPaputokId = 'nuke';
  renderPaputokPicker();
  const card = paputokStrip.querySelector('.is-selected');
  card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  card.focus({ preventScroll: true });
  nukeInput.value = nukeMessage;
  updateNukeForm();
  nukeDialog.showModal();
  nukeInput.focus();
}

function stopNuke() {
  if (!nukeShow) return;
  nukeShow.stop();
  nukeShow = null;
  nukeAnnouncement.textContent = '';
  shell.classList.remove('nuke-playing');
}

function playNuke() {
  if (nukeShow) return;
  if (!nukeMessage) return editNuke();
  hideTapHint();
  dismissCameraCta();
  audio.stopMemeAudio();
  fx.stopSyncedShow();
  fx.stopGoodbyes();
  nukeShow = new NukeShow(nukeMessage, audio);
  shell.classList.add('nuke-playing');
}

nukeInput.addEventListener('input', updateNukeForm);
document.getElementById('nuke-cancel').addEventListener('click', () => nukeDialog.close());
document.getElementById('nuke-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (!nukeInput.value.trim() || nukeShow) return;
  nukeMessage = nukeInput.value.trim();
  nukeDialog.close();
  playNuke();
});

// Touch and trackpads keep native momentum. Mouse and pen can grab any card.
let pickerDrag = null;
let pickerMoved = false;
paputokStrip.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  pickerMoved = false;
  if (event.pointerType === 'touch' || paputokStrip.scrollWidth <= paputokStrip.clientWidth) return;
  const card = event.target.closest('.paputok-card') || paputokStrip;
  card.setPointerCapture(event.pointerId);
  pickerDrag = { id: event.pointerId, x: event.clientX, left: paputokStrip.scrollLeft };
});

paputokStrip.addEventListener('pointermove', (event) => {
  if (pickerDrag?.id !== event.pointerId) return;
  const dx = event.clientX - pickerDrag.x;
  if (!pickerMoved && Math.abs(dx) < 6) return;
  pickerMoved = true;
  paputokStrip.classList.add('is-dragging');
  paputokStrip.scrollLeft = pickerDrag.left - dx;
});

function endPickerDrag(event) {
  if (pickerDrag?.id !== event.pointerId) return;
  pickerDrag = null;
  paputokStrip.classList.remove('is-dragging');
}
paputokStrip.addEventListener('pointerup', endPickerDrag);
paputokStrip.addEventListener('pointercancel', endPickerDrag);
paputokStrip.addEventListener('lostpointercapture', endPickerDrag);

// A browser may dispatch a click to the captured card after a drag.
paputokStrip.addEventListener('click', (event) => {
  if (pickerMoved && event.detail > 0) {
    event.preventDefault();
    event.stopPropagation();
  }
}, true);

paputokStrip.addEventListener('wheel', (event) => {
  if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
  if (paputokStrip.scrollWidth <= paputokStrip.clientWidth) return;
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? paputokStrip.clientWidth : 1;
  paputokStrip.scrollLeft += event.deltaY * unit;
  event.preventDefault();
}, { passive: false });

function renderPaputokPicker() {
  paputokStrip.innerHTML = '';
  for (const p of PAPUTOK_LIST) {
    const isSelected = p.id === selectedPaputokId;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'paputok-card' + (isSelected ? ' is-selected' : '');
    btn.style.setProperty('--chip-accent', p.color);
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(isSelected));
    btn.title = isSelected ? `Click to fire ${p.name}` : `Click to select ${p.name}`;
    btn.innerHTML = `
      <span class="paputok-swatch" style="background:${p.color}" aria-hidden="true"></span>
      <span class="paputok-meta">
        <span class="paputok-name">${p.name}</span>
        <span class="paputok-sub">${p.subtitle}</span>
      </span>
      <span class="paputok-action" aria-hidden="true">${isSelected ? 'FIRE' : 'TAP'}</span>
    `;
    if (p.id === 'nuke') {
      btn.title = 'Edit NUKE message';
      btn.setAttribute('aria-haspopup', 'dialog');
      btn.querySelector('.paputok-action').textContent = isSelected ? 'EDIT' : 'TAP';
    }
    btn.addEventListener('click', () => {
      if (nukeShow) return;
      if (p.id === 'nuke') return editNuke();
      audio.unlock();
      hideTapHint();
      haptic(10);
      if (selectedPaputokId === p.id) {
        // Clicking the already-selected paputok launches it immediately!
        const isLandscape = window.innerWidth > window.innerHeight;
        fx.ignitePaputok(p, isLandscape ? 0.44 : 0.5, isLandscape ? 0.46 : 0.48);
        return;
      }
      selectedPaputokId = p.id;
      renderPaputokPicker();
      showToast(`${p.name} ready · tap again or shutter to fire`, 1800);
    });
    paputokStrip.appendChild(btn);
  }
}

function renderMemeModal() {
  memeSlotList.innerHTML = '';
  for (const slot of memes.getAllSlots()) {
    const card = document.createElement('div');
    card.className = 'meme-slot-card';

    if (slot.textOnly) {
      card.classList.add('goodbye-editor');
      card.style.setProperty('--slot-color', slot.color);
      card.innerHTML = `
        <div class="meme-slot-head">
          <label class="meme-slot-title" for="text-${slot.id}">
            <span class="meme-slot-badge">${slot.key}</span>${slot.label}
          </label>
          <div class="meme-slot-actions">
            <button type="button" class="chip-btn chip-test" data-test="${slot.id}">Preview</button>
            <button type="button" class="chip-btn chip-reset">Reset</button>
          </div>
        </div>
        <input id="text-${slot.id}" class="meme-text-input" type="text" maxlength="100" autocomplete="off">
      `;
      // Keep this input mounted while editing so a tap on Preview isn't lost on blur.
      const field = card.querySelector('input');
      const reset = card.querySelector('.chip-reset');
      field.value = slot.text;
      field.placeholder = slot.defaultText;
      const sync = () => {
        memes.setRuntimeOverride(slot.id, { text: field.value });
        reset.disabled = slot.source === 'default';
      };
      reset.disabled = slot.source === 'default';
      field.addEventListener('input', sync);
      field.addEventListener('blur', () => { field.value = slot.text; });
      reset.addEventListener('click', () => {
        memes.resetSlot(slot.id);
        field.value = slot.text;
        reset.disabled = true;
      });
      memeSlotList.appendChild(card);
      continue;
    }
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
        paputokStrip.querySelector('.is-selected')?.scrollIntoView({block:'nearest', inline:'nearest'});
        fx.ignitePaputok(getPaputokById(slotId), 0.5, memes.getSlot(slotId).textOnly ? .42 : .56);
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
  stopNuke();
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
  // Immediate opening bursts matching Act 1 of the reference video (angled golden fountains + overhead palm)
  const w = window.innerWidth;
  const h = window.innerHeight;
  fx.spawnFountain(w * 0.8, h * 0.88, '#ffe066', 1.54, -16);
  fx.spawnFountain(w * 0.2, h * 0.88, '#fff3c4', 1.46, 16);
  fx.spawnArchetypeBurst(w * 0.5, h * 0.19, 'palm', ['#ffd43b', '#fffdf5', '#ff9d1a'], 1.5);
  fx.spawnArchetypeBurst(w * 0.22, h * 0.26, 'willow', ['#ffd43b', '#ff9d1a'], 1.28);
  fx.spawnArchetypeBurst(w * 0.78, h * 0.26, 'willow', ['#ffd43b', '#ff3b30'], 1.28);
  pacmanBanner.classList.remove('is-popping');
  void pacmanBanner.offsetWidth;
  pacmanBanner.classList.add('is-popping');
}

function formatRecTime(ms) {
  const totalSec = Math.floor(ms / 1000);
  const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function openVideoModal() {
  if (!lastVideo) return;
  stopNuke();
  audio.stopMemeAudio();
  videoPlayer.src = lastVideo.url;
  const secs = Math.max(0.1, lastVideo.durationMs / 1000).toFixed(1);
  const kb = Math.max(1, Math.round(lastVideo.blob.size / 1024));
  videoMetaEl.textContent = `${secs}s · ${kb} KB · ${lastVideo.ext.toUpperCase()}`;
  btnVideoDownload.href = lastVideo.url;
  btnVideoDownload.download = `pacman-putok-cam-${currentMode}-2027.${lastVideo.ext}`;
  videoModal.hidden = false;
  btnVideoClose.focus();
  videoPlayer.play().catch(() => {});
}

function closeVideoModal() {
  if (videoModal.hidden) return;
  try { videoPlayer.pause(); } catch { /* ignore */ }
  videoModal.hidden = true;
  (btnPlayVideo.hidden ? btnRecord : btnPlayVideo).focus();
}

async function toggleRecording() {
  audio.unlock();
  haptic(14);
  if (camera.isRecording()) {
    clearInterval(recTimerInterval);
    recTimerInterval = null;
    recBadge.hidden = true;
    btnRecord.classList.remove('is-recording');
    btnRecord.setAttribute('aria-pressed', 'false');
    btnRecord.setAttribute('aria-label', 'Record video');
    if (recBtnLabel) recBtnLabel.textContent = 'VIDEO';

    const result = await camera.stopVideoRecording();
    if (result && result.blob.size > 0) {
      if (lastVideo?.url) URL.revokeObjectURL(lastVideo.url);
      lastVideo = result;
      btnPlayVideo.hidden = false;
      openVideoModal();
    } else {
      showToast('Recording stopped (empty clip)', 1800);
    }
    return;
  }

  const audioTracks = audio.getRecordAudioTracks();
  const res = camera.startVideoRecording(
    fxCanvas,
    () => ({
      mode: currentMode,
      pacmanHeadline: memes.getSlot('pacman')?.text || 'HAPPY NEW YEAR EVERYONE!',
      pacmanImg: memes.getImage('pacman'),
    }),
    audioTracks,
  );

  if (!res.ok) {
    showToast('Video recording unsupported in this browser', 2200);
    return;
  }

  recStartMs = performance.now();
  recTimeEl.textContent = '00:00';
  recBadge.hidden = false;
  btnRecord.classList.add('is-recording');
  btnRecord.setAttribute('aria-pressed', 'true');
  btnRecord.setAttribute('aria-label', 'Stop recording');
  if (recBtnLabel) recBtnLabel.textContent = 'STOP';
  clearInterval(recTimerInterval);
  recTimerInterval = setInterval(() => {
    recTimeEl.textContent = formatRecTime(performance.now() - recStartMs);
  }, 250);

  // Auto-fire Manny's synced bigger fireworks on Record inside PACMAN CAM!
  if (currentMode === 'pacman' && !fx.isSyncedShowPlaying()) {
    startPacmanShow();
  }
  showToast('Recording video… tap stop to play', 1800);
}

async function setMode(nextMode) {
  if (currentMode === nextMode) return;
  stopNuke();
  haptic(10);
  audio.stopMemeAudio();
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
  if (nukeShow || nukeDialog.open) return;
  audio.unlock();
  hideTapHint();
  haptic(12);
  if (currentMode === 'pacman') {
    startPacmanShow();
    return;
  }
  const def = getPaputokById(selectedPaputokId);
  if (def.id === 'nuke') return playNuke();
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
  if (wasDrag || nukeShow) return;
  if (currentMode !== 'pacman' && selectedPaputokId === 'nuke') return playNuke();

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
  syncCameraCta();
});

btnSnapshot.addEventListener('click', () => {
  if (!nukeShow) audio.playShutterClick();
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
  if (!live) cameraCtaDismissed = false;
  syncCameraCta();
  showToast(live ? 'Live camera on' : 'Night Street mode', 1400);
});

btnEnableCamera.addEventListener('click', async () => {
  audio.unlock();
  haptic(12);
  camera.cameraDisabledByUser = false;
  const targetFacing = currentMode === 'pacman' ? 'user' : 'environment';
  const ok = await camera.start(targetFacing);
  btnCameraToggle.setAttribute('aria-pressed', String(ok));
  syncCameraCta();
  if (ok) {
    showToast('Camera opened! Ready for AR fireworks', 1800);
  } else {
    const err = camera.lastError || 'No camera detected';
    const isBlocked = /blocked/i.test(err);
    if (cameraCtaHint) {
      cameraCtaHint.textContent = isBlocked
        ? `${err}. Click the camera/lock icon in your browser address bar to allow.`
        : `${err}. Connect a camera or tap Use Night Street.`;
    }
    showToast(isBlocked ? 'Camera blocked — allow in address bar' : err, 2800);
  }
});

const dismissCameraCta = () => {
  cameraCtaDismissed = true;
  syncCameraCta();
};
btnDismissCameraCta.addEventListener('click', dismissCameraCta);
if (btnSkipCamera) btnSkipCamera.addEventListener('click', dismissCameraCta);

btnRecord.addEventListener('click', toggleRecording);
btnPlayVideo.addEventListener('click', openVideoModal);
btnVideoClose.addEventListener('click', closeVideoModal);
videoModalBackdrop.addEventListener('click', closeVideoModal);
btnVideoReplay.addEventListener('click', () => {
  try {
    videoPlayer.currentTime = 0;
    videoPlayer.play().catch(() => {});
  } catch { /* ignore */ }
});

btnMemes.addEventListener('click', openMemeModal);
btnMemeClose.addEventListener('click', closeMemeModal);
memeModalBackdrop.addEventListener('click', closeMemeModal);

window.addEventListener('keydown', (e) => {
  if (nukeDialog.open) return;
  if (e.key === 'Escape') {
    if (!videoModal.hidden) { closeVideoModal(); return; }
    if (!memeModal.hidden) { closeMemeModal(); return; }
  }
  if (!videoModal.hidden || !memeModal.hidden || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.code === 'Space') {
    e.preventDefault();
    handleShutter();
  } else if (e.key.toLowerCase() === 'r') {
    toggleRecording();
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
    if (nukeShow || e.repeat) return;
    const idx = Number(e.key) - 1;
    selectedPaputokId = PAPUTOK_LIST[idx].id;
    if (currentMode === 'pacman') setMode('paputok');
    if (selectedPaputokId === 'nuke') {
      e.preventDefault();
      return editNuke();
    }
    renderPaputokPicker();
    paputokStrip.querySelector('.is-selected')?.scrollIntoView({block:'nearest', inline:'nearest'});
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
    if (nukeShow) {
      const seconds = nukeShow.draw(fx, camera);
      if (seconds >= 11 && !nukeAnnouncement.textContent) nukeAnnouncement.textContent = nukeMessage;
      if (seconds >= 17) stopNuke();
    }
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
updateNewYearCountdown();
setInterval(updateNewYearCountdown, 250);
memes.loadManifest().then(() => {
  syncPacmanOverlayAssets();
  audio.preloadMemeAudio('pacman', memes);
  audio.preloadMemeAudio('daplin', memes);
  audio.preloadMemeAudio('meme1', memes);
});

camera.start('user').then((ok) => {
  btnCameraToggle.setAttribute('aria-pressed', String(ok));
  syncCameraCta();
  if (!ok && camera.lastError) {
    showToast('Night Street · tap Open Camera for AR', 2400);
  }
});

// Lightweight debug/test handle for orientation & launch QA
window.__paputokSky = { gyro, fx, camera, setMode };
