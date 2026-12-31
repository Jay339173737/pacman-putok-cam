// GyroTracker: Lightweight 3D Virtual Sky Camera & Perspective Projector
// Pure math (zero WebXR / zero Three.js).
// - Uses DeviceOrientationEvent Z-X'-Y'' rotation matrix to compute the rear camera's true
//   forward ray in world space (eliminates landscape/portrait sign bugs & gimbal flips!).
// - Smooth exponential filtering + deadband + shortest-angle yaw unwrap.
// - Smooth pointer-drag / Arrow-key fallback when sensors are unavailable or denied.
// - Right-handed world space: +X Right, +Y Up (Sky), +Z Forward.

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const FOV_DEG = 62;

function shortestAngleDelta(target, current) {
  let d = ((target - current + 540) % 360) - 180;
  if (d < -180) d += 360;
  return d;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Compute camera forward vector (rear lens = device -Z) under W3C DeviceOrientation ZXY
function deviceForwardVector(alphaDeg, betaDeg, gammaDeg) {
  const a = alphaDeg * DEG2RAD;
  const b = betaDeg * DEG2RAD;
  const g = gammaDeg * DEG2RAD;

  const cA = Math.cos(a), sA = Math.sin(a);
  const cB = Math.cos(b), sB = Math.sin(b);
  const cG = Math.cos(g), sG = Math.sin(g);

  // R = Rz(a) * Rx(b) * Ry(g) applied to (0, 0, -1)
  const fx = -cA * sG - sA * sB * cG;
  const fy = -sA * sG + cA * sB * cG;
  const fz = -cB * cG;

  // Device-space ENU -> Sky yaw/pitch (elevation above horizontal plane X-Y)
  const pitch = Math.asin(clamp(fz, -1, 1)) * RAD2DEG;
  const yaw = Math.atan2(fx, fy) * RAD2DEG; // clockwise looking from above
  return { yaw, pitch };
}

export class GyroTracker {
  constructor() {
    this.supported = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
    this.requiresPermission = this.supported && typeof DeviceOrientationEvent.requestPermission === 'function';
    this.permissionState = !this.supported
      ? 'unsupported'
      : this.requiresPermission
        ? 'prompt'
        : 'unknown';

    this.enabled = false;
    this.hasSensorData = false;
    this.needsCalibrate = true;

    // Raw & baseline angles (deg)
    this.rawYaw = 0;
    this.rawPitch = 0;
    this.baseYaw = 0;
    this.basePitch = 0;

    // Smoothed relative view angles (deg): pitch > 0 means looking UP toward sky
    this.targetYaw = 0;
    this.targetPitch = 0;
    this.smoothYaw = 0;
    this.smoothPitch = 0;

    // Simulated / manual drag offset (deg) for desktop & non-gyro fallback
    this.manualYaw = 0;
    this.manualPitch = 0;

    // Subtle pointer hover parallax (secondary fallback)
    this.pointerParallaxX = 0;
    this.pointerParallaxY = 0;

    this._onOrientation = this._handleOrientation.bind(this);
  }

  async enable() {
    if (!this.supported) {
      this.enabled = true;
      this.permissionState = 'unsupported';
      return { ok: true, mode: 'fallback', permissionState: this.permissionState };
    }

    if (this.requiresPermission) {
      try {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') {
          this.permissionState = 'denied';
          this.enabled = true; // still keep drag-to-look fallback active
          return { ok: false, reason: 'denied', permissionState: 'denied' };
        }
        this.permissionState = 'granted';
      } catch {
        this.permissionState = 'denied';
        this.enabled = true;
        return { ok: false, reason: 'error', permissionState: 'denied' };
      }
    }

    if (!this.enabled) {
      window.addEventListener('deviceorientation', this._onOrientation, true);
    }
    this.enabled = true;
    this.needsCalibrate = !this.hasSensorData;
    if (this.permissionState === 'unknown') {
      this.permissionState = 'granted';
    }
    return {
      ok: true,
      mode: this.hasSensorData ? 'gyro' : 'listening',
      permissionState: this.permissionState,
    };
  }

  // Silently attach sensor listener when no explicit iOS permission prompt is needed (e.g. Android)
  tryAutoEnable() {
    if (!this.supported || this.requiresPermission) return false;
    if (!this.enabled) {
      window.addEventListener('deviceorientation', this._onOrientation, true);
      this.enabled = true;
      this.needsCalibrate = true;
    }
    return true;
  }

  disable() {
    if (this.supported) {
      window.removeEventListener('deviceorientation', this._onOrientation, true);
    }
    this.enabled = false;
    this.pointerParallaxX = 0;
    this.pointerParallaxY = 0;
  }

  calibrate() {
    if (this.hasSensorData) {
      this.baseYaw = this.rawYaw;
      this.basePitch = this.rawPitch;
    }
    this.manualYaw = 0;
    this.manualPitch = 0;
    this.targetYaw = 0;
    this.targetPitch = 0;
    this.smoothYaw = 0;
    this.smoothPitch = 0;
    this.needsCalibrate = false;
  }

  handleOrientationChange() {
    // Re-baseline cleanly on rotation so placed sky objects never snap wildly
    this.needsCalibrate = true;
    this.pointerParallaxX = 0;
    this.pointerParallaxY = 0;
  }

  _handleOrientation(e) {
    if (e.alpha == null && e.beta == null && e.gamma == null) return;
    const { yaw, pitch } = deviceForwardVector(e.alpha ?? 0, e.beta ?? 90, e.gamma ?? 0);

    if (!this.hasSensorData || this.needsCalibrate) {
      this.rawYaw = yaw;
      this.rawPitch = pitch;
      this.baseYaw = yaw;
      this.basePitch = pitch;
      this.targetYaw = 0;
      this.targetPitch = 0;
      this.hasSensorData = true;
      this.needsCalibrate = false;
      this.permissionState = 'granted';
      return;
    }

    // Ignore micro sensor jitter (< 0.07 deg)
    if (
      Math.abs(shortestAngleDelta(yaw, this.rawYaw)) < 0.07 &&
      Math.abs(pitch - this.rawPitch) < 0.07
    ) {
      return;
    }

    this.rawYaw = yaw;
    this.rawPitch = pitch;
    this.targetYaw = shortestAngleDelta(this.rawYaw, this.baseYaw);
    this.targetPitch = clamp(this.rawPitch - this.basePitch, -45, 78);
  }

  // Manual look/tilt for desktop drag or arrow keys
  adjustManualLook(deltaYawDeg, deltaPitchDeg) {
    this.manualYaw += deltaYawDeg;
    this.manualPitch = clamp(this.manualPitch + deltaPitchDeg, -38, 72);
    if (!this.hasSensorData) {
      this.targetYaw = this.manualYaw;
      this.targetPitch = this.manualPitch;
    }
  }

  // Deterministic angle setter (useful for reset & verification tests)
  setSimulatedTilt(pitchDeg, yawDeg = 0) {
    this.manualPitch = clamp(pitchDeg, -38, 72);
    this.manualYaw = yawDeg;
    this.targetPitch = this.manualPitch;
    this.targetYaw = this.manualYaw;
    this.smoothPitch = this.manualPitch;
    this.smoothYaw = this.manualYaw;
  }

  setPointerNormalized(nx, ny) {
    this.pointerParallaxX = clamp(nx, -1, 1);
    this.pointerParallaxY = clamp(ny, -1, 1);
  }

  update(dt) {
    const goalYaw = this.hasSensorData ? this.targetYaw + this.manualYaw : this.manualYaw;
    const goalPitch = clamp(
      (this.hasSensorData ? this.targetPitch + this.manualPitch : this.manualPitch),
      -42,
      78,
    );

    const k = 1 - Math.exp(-Math.min(0.05, dt) * 11);
    this.smoothYaw += shortestAngleDelta(goalYaw, this.smoothYaw) * k;
    this.smoothPitch += (goalPitch - this.smoothPitch) * k;
  }

  getViewAngles() {
    return {
      yawDeg: this.smoothYaw,
      pitchDeg: this.smoothPitch,
      yawRad: this.smoothYaw * DEG2RAD,
      pitchRad: this.smoothPitch * DEG2RAD,
    };
  }

  _focalLength(width, height) {
    const span = Math.max(width, height * 0.78);
    return (span * 0.5) / Math.tan((FOV_DEG * 0.5) * DEG2RAD);
  }

  // Project a 3D world-space point (wx, wy, wz) into screen coords with depth scaling & distance fade
  project3D(wx, wy, wz, width, height) {
    const yRad = this.smoothYaw * DEG2RAD;
    const pRad = this.smoothPitch * DEG2RAD;
    const cosY = Math.cos(yRad), sinY = Math.sin(yRad);
    const cosP = Math.cos(pRad), sinP = Math.sin(pRad);

    // Rotate around Y (yaw)
    const rx = wx * cosY - wz * sinY;
    const rz1 = wx * sinY + wz * cosY;

    // Rotate around X (pitch: positive pitch tilts camera UP toward sky)
    const ry = wy * cosP - rz1 * sinP;
    const rz = wy * sinP + rz1 * cosP;

    if (rz <= 1.2) {
      return { visible: false, x: 0, y: 0, depth: rz, scale: 0, brightness: 0 };
    }

    const f = this._focalLength(width, height);
    const x = width * 0.5 + (rx / rz) * f;
    const y = height * 0.5 - (ry / rz) * f;
    const scale = clamp(24 / rz, 0.25, 4.2);
    const brightness = clamp(1.18 - rz / 70, 0.3, 1.15);

    return {
      visible: x > -180 && x < width + 180 && y > -180 && y < height + 180,
      x,
      y,
      depth: rz,
      scale,
      brightness,
    };
  }

  // Unproject a screen tap (normX, normY) into a 3D world-space sky position at `distance`
  unprojectToSky(normX, normY, width, height, distance = 28) {
    const f = this._focalLength(width, height);
    const vx = (normX - 0.5) * width / f;
    const vy = (0.5 - normY) * height / f;
    const vz = 1;
    const len = Math.hypot(vx, vy, vz) || 1;
    const rx = (vx / len) * distance;
    const ry = (vy / len) * distance;
    const rz = (vz / len) * distance;

    const yRad = this.smoothYaw * DEG2RAD;
    const pRad = this.smoothPitch * DEG2RAD;
    const cosY = Math.cos(yRad), sinY = Math.sin(yRad);
    const cosP = Math.cos(pRad), sinP = Math.sin(pRad);

    // Inverse pitch
    const wy = ry * cosP + rz * sinP;
    const rz1 = -ry * sinP + rz * cosP;

    // Inverse yaw
    const wx = rx * cosY + rz1 * sinY;
    const wz = -rx * sinY + rz1 * cosY;

    return { wx, wy, wz };
  }

  // Compute an ignition origin near the bottom of the camera viewfinder (close to lens!)
  getLaunchOrigin(normX, width, height, distance = 6.2) {
    const clampedX = clamp(normX, 0.16, 0.84);
    return this.unprojectToSky(clampedX, 0.9, width, height, distance);
  }

  // Backward-compatible 2D anchor helper (used by placed ground props & legacy callers)
  captureAnchor(normX, normY) {
    return {
      normX,
      normY,
      yaw: this.smoothYaw,
      pitch: this.smoothPitch,
      px: this.pointerParallaxX,
      py: this.pointerParallaxY,
    };
  }

  project(anchor, width, height, bypass = false) {
    const baseX = anchor.normX * width;
    const baseY = anchor.normY * height;
    if (bypass || !this.enabled) {
      return { x: baseX, y: baseY, scale: 1 };
    }
    const dYaw = shortestAngleDelta(anchor.yaw, this.smoothYaw);
    const dPitch = this.smoothPitch - anchor.pitch;
    const pxPerDeg = Math.max(8, Math.min(18, width * 0.024));
    return {
      x: baseX + dYaw * pxPerDeg,
      y: baseY + dPitch * (pxPerDeg * 0.78),
      scale: clamp(1 + dPitch * 0.004, 0.7, 1.35),
    };
  }
}
