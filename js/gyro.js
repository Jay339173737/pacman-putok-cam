// GyroTracker: Lightweight 3DoF world-anchoring via DeviceOrientationEvent
// Active in PAPUTOK and BUWAYA AR modes; bypassed automatically in PACMAN CAM mode.

function shortestAngleDelta(current, target) {
  let d = ((current - target + 540) % 360) - 180;
  if (d < -180) d += 360;
  return d;
}

export class GyroTracker {
  constructor() {
    this.enabled = false;
    this.supported = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
    this.hasSensorData = false;
    this.yaw = 0;   // alpha (deg)
    this.pitch = 0; // beta (deg)
    this.smoothYaw = 0;
    this.smoothPitch = 0;
    this.pointerParallaxX = 0; // fallback subtle parallax on desktop
    this.pointerParallaxY = 0;
    this.needsRebaseline = false;

    this._onOrientation = this._handleOrientation.bind(this);
  }

  handleOrientationChange() {
    // Re-baseline gently on screen rotation so anchored paputok never jump wildly
    this.needsRebaseline = true;
    this.pointerParallaxX = 0;
    this.pointerParallaxY = 0;
  }

  async enable() {
    if (!this.supported) {
      this.enabled = true; // still enables subtle desktop parallax
      return { ok: true, mode: 'parallax' };
    }

    // iOS 13+ requires explicit permission on user gesture
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') {
          this.enabled = false;
          return { ok: false, reason: 'denied' };
        }
      } catch {
        this.enabled = false;
        return { ok: false, reason: 'error' };
      }
    }

    window.addEventListener('deviceorientation', this._onOrientation, true);
    this.enabled = true;
    return { ok: true, mode: 'gyro' };
  }

  disable() {
    if (this.supported) {
      window.removeEventListener('deviceorientation', this._onOrientation, true);
    }
    this.enabled = false;
    this.pointerParallaxX = 0;
    this.pointerParallaxY = 0;
  }

  _handleOrientation(e) {
    if (e.alpha == null && e.beta == null) return;
    if (!this.hasSensorData || this.needsRebaseline) {
      this.yaw = e.alpha ?? 0;
      this.pitch = e.beta ?? 60;
      this.smoothYaw = this.yaw;
      this.smoothPitch = this.pitch;
      this.hasSensorData = true;
      this.needsRebaseline = false;
      return;
    }
    this.yaw = e.alpha ?? this.yaw;
    this.pitch = e.beta ?? this.pitch;
  }

  setPointerNormalized(nx, ny) {
    // nx, ny in [-1, 1]
    this.pointerParallaxX = nx;
    this.pointerParallaxY = ny;
  }

  update(dt) {
    if (!this.enabled || !this.hasSensorData) return;
    const lerp = Math.min(1, dt * 10);
    this.smoothYaw += shortestAngleDelta(this.yaw, this.smoothYaw) * lerp;
    this.smoothPitch += (this.pitch - this.smoothPitch) * lerp;
  }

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

    if (this.hasSensorData) {
      // Shift placed paputok opposite to phone rotation so it feels planted in space
      const dYaw = shortestAngleDelta(anchor.yaw, this.smoothYaw);
      const dPitch = this.smoothPitch - anchor.pitch;
      const pxPerDeg = Math.max(8, Math.min(16, width * 0.025));
      return {
        x: baseX + dYaw * pxPerDeg,
        y: baseY + dPitch * (pxPerDeg * 0.72),
        scale: Math.max(0.72, Math.min(1.35, 1 + dPitch * 0.004)),
      };
    }

    // Gentle desktop fallback parallax so AR toggle visibly works even without a phone gyro
    const ox = (anchor.px - this.pointerParallaxX) * 34;
    const oy = (anchor.py - this.pointerParallaxY) * 20;
    return { x: baseX + ox, y: baseY + oy, scale: 1 };
  }
}
