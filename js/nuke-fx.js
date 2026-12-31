// Procedural NUKE artwork. Generate small density maps once, never read pixels
// from the live camera. The rest of the animation uses Canvas compositing.
const TAU = Math.PI * 2;
const clamp = n => Math.max(0, Math.min(1, n));
const smooth = x => x * x * (3 - 2 * x);
const ease = (a, b, x) => smooth(clamp((x - a) / (b - a)));
const cache = [];
function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function rng(seed) {
  return () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

// Turbulent density and local normal give the same billow a cool shaded
// surface, an underside lit by the stem, and an incandescent fire phase.
function textures(index) {
  const random = rng(3845 + index * 809);
  const grid = Float32Array.from({length: 65536}, () => random() - .5);
  function noise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const i = (ix & 127) + (iy & 127) * 256;
    const a = smooth(x - ix), b = smooth(y - iy);
    return (grid[i] * (1-a) + grid[i+1] * a) * (1-b)
      + (grid[i+256] * (1-a) + grid[i+257] * a) * b;
  }
  function fbm(x, y) {
    let n = 0, amp = 1;
    for (let k = 0; k < 6; k++) {
      n += noise(x, y) * amp;
      const nextX = x * 1.65 - y * 1.24 + 32;
      y = x * 1.24 + y * 1.65;
      x = nextX;
      amp *= .57;
    }
    return n;
  }
  const size = index === 0 ? 256 : 144;
  const density = new Float32Array(size * size);
  const smoke = canvas(size), heat = canvas(size);
  const dark = new ImageData(size, size), hot = new ImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = 2 * x / size - 1, v = 2 * y / size - 1;
    const r = Math.hypot(u, v);
    if (r > .998) continue;
    const warp = fbm(u * 3, v * 3);
    const n = fbm(5 * u + .58 * warp, 5 * v - .41 * warp);
    const d = .72 - r + (n * .17 + warp * .18) * (index ? 1 : .64);
    density[x + y * size] = d;
    const i = (x + y * size) * 4;
    const a = ease(-.13, .14, d) * (1 - ease(.8, 1, r));
    const temp = clamp(.98 - r * .92 + n * .66 + warp * .38 + v * .17);
    hot.data[i] = 135 + 320 * temp;
    hot.data[i+1] = 12 + 322 * Math.pow(temp, 1.27);
    hot.data[i+2] = 6 + 256 * Math.pow(temp, 3.5);
    hot.data[i+3] = a * 255;
  }
  for (let y = 2; y < size-2; y++) for (let x = 2; x < size-2; x++) {
    const j = x + y * size, i = j * 4;
    const d = density[j];
    if (d <= -.13) continue;
    const dx = density[j+2] - density[j-2];
    const dy = density[j+size*2] - density[j-size*2];
    const v = y / size;
    const light = clamp(.46 + 1.55 * dy + .84 * dx + d * .22 - .44*(v-.45));
    const rim = ease(.36, 0, d) * light;
    const bottom = ease(.42, .93, v);
    const l = 14 + light * light * 130 + 62 * rim;
    dark.data[i] = l + bottom * 74;
    dark.data[i+1] = l * .89 + bottom * 24;
    dark.data[i+2] = l * .88 + 6;
    dark.data[i+3] = hot.data[i+3] * .97;
  }
  smoke.getContext('2d').putImageData(dark, 0, 0);
  heat.getContext('2d').putImageData(hot, 0, 0);
  return { smoke, heat };
}

function bloom(ctx, x, y, radius, strength, color, rim) {
  if (strength < .003) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(.32, rim);
  g.addColorStop(1, 'transparent');
  ctx.globalAlpha = clamp(strength);
  ctx.fillStyle = g;
  ctx.fillRect(x-radius, y-radius, radius*2, radius*2);
}

export class NukeBlast {
  constructor(reduced) {
    this.reduced = reduced;
    const random = rng(2027);
    this.bits = Array.from({length: 160}, () => ({
      angle: random() * TAU, speed: .28 + random() * .72, phase: random(),
      depth: random(), life: 1.1 + random() * 3.8,
    }));
    this.band = canvas(384);
    this.bandCtx = this.band.getContext('2d');
    this.mask = this.bandCtx.createRadialGradient(192, 192, 84, 192, 192, 192);
    this.mask.addColorStop(0, '#fff');
    this.mask.addColorStop(1, 'transparent');
  }

  // Spread texture generation over countdown frames and reuse it on replay.
  prepare() {
    if (cache.length < 5) cache.push(textures(cache.length));
  }

  draw(fx, camera, t, liftOff) {
    const {width: w, height: h, ctx, gyro} = fx;
    if (t < 3 || t > 12.6) return;
    while (cache.length < 5) this.prepare();
    const wide = w > h;
    if (!this.origin) {
      // Fix a point on the launch ray as the rocket leaves the bottom edge.
      this.origin = gyro.unprojectToSky(wide ? .46 : .5, wide ? .68 : .66, w, h, 30);
    }
    const {wx, wy, wz} = this.origin;
    const p = gyro.project3D(wx, wy, wz, w, h);
    if (p.depth < 5) return;
    const unit = Math.min(w * 1.01, h * .82) * p.scale / .8;
    if (p.x < -unit || p.x > w+unit || p.y < -unit || p.y > h+unit) return;
    const s = t - 5;
    const tremor = this.reduced || s < 0 ? 0 : unit * .012 * Math.exp(-s*3.8);
    const x = p.x + Math.sin(57*s) * tremor;
    const y = p.y + Math.sin(81*s) * tremor;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(unit, unit);
    if (s < 0) {
      const charge = ease(-.5, 0, s);
      ctx.save();
      ctx.translate(0, -.13);
      liftOff(ctx, clamp((t - 3) / 1.78));
      ctx.restore();
      bloom(ctx, 0, 0, .09 + .16 * charge, charge, '#ffffff', '#ffac4280');
      ctx.scale(1, .045);
      bloom(ctx, 0, 0, .54, charge, '#fff', '#fdd8a7b0');
      ctx.restore();
      return;
    }
    const flash = fx.flashEnabled && !this.reduced;
    const cooling = Math.exp(-s * .53);
    if (!this.reduced && s < 1.75) this.shockwave(ctx, camera, w, h, x, y, unit, s);
    // Atmospheric scattering reaches the surrounding landscape.
    bloom(ctx, 0, -.08, 1.56, cooling * .94, '#ffc879', '#ff59007a');
    Object.assign(fx.ambient, {
      x: x/w, y: y/h, intensity: cooling, r: 255, g: 134 + 85*cooling, b: 55,
    });
    this.cloud(ctx, s);
    this.fireball(ctx, s);
    this.debris(ctx, s);
    if (!this.reduced && s < 4.4) this.shimmer(ctx, fx, x, y, unit, s);
    ctx.restore();
    if (flash && s < .36) {
      ctx.save();
      ctx.globalAlpha = .98 * (1 - ease(.055, .36, s));
      ctx.fillStyle = '#fffef9';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  // Magnify a narrow annulus of the real background. Map the source square
  // through the same cover crop and front-camera mirroring as the viewfinder.
  shockwave(ctx, camera, w, h, x, y, unit, s) {
    const r = .062 + .83 * Math.pow(s, .71);
    const alpha = 1 - ease(.38, 1.72, s);
    const video = camera.video;
    const live = camera.isLive && video.readyState >= 2 && video.videoWidth > 0;
    const src = live ? video : camera.bgCanvas;
    const sw = live ? src.videoWidth : src.width, sh = live ? src.videoHeight : src.height;
    const cover = Math.max(w/sw, h/sh);
    const mirrored = live && camera.mirrored;
    const sx = sw/2 + (mirrored ? -1 : 1) * (x-w/2)/cover;
    const sy = sh/2 + (y-h/2)/cover;
    const extent = unit * r / cover;
    ctx.save();
    ctx.scale(mirrored ? -1 : 1, .84);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.arc(0, 0, Math.max(.001, r - .042), TAU, 0, true);
    ctx.clip('evenodd');
    ctx.globalAlpha = alpha * .8;
    const d = r + .014 * alpha;
    ctx.drawImage(src, sx-extent, sy-extent*.84, extent*2, extent*1.68, -d, -d, d*2, d*2);
    ctx.globalAlpha = alpha;
    const front = ctx.createRadialGradient(0, 0, r-.042, 0, 0, r);
    front.addColorStop(0, '#55160000');
    front.addColorStop(.39, '#37150660');
    front.addColorStop(.84, '#ffe9be51');
    front.addColorStop(.96, '#fff8e386');
    front.addColorStop(1, '#fff8e300');
    ctx.fillStyle = front;
    ctx.fillRect(-r, -r, r*2, r*2);
    ctx.restore();
  }

  // Refract only a small patch of the hot plume, without CPU pixel readback.
  shimmer(ctx, fx, x, y, unit, s) {
    const span = unit * .68 * fx.dpr;
    const b = this.bandCtx;
    b.clearRect(0, 0, 384, 384);
    b.drawImage(fx.canvas, x*fx.dpr - span/2, y*fx.dpr - span*.9, span, span, 0, 0, 384, 384);
    b.globalCompositeOperation = 'destination-in';
    b.fillStyle = this.mask;
    b.fillRect(0, 0, 384, 384);
    b.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.globalAlpha = .46 * (1 - ease(1.1, 4.4, s));
    const scale = .68 / 384;
    for (let i = 0; i < 384; i += 6) {
      const dx = .005 * (Math.sin(i*.09 + s*11) + .64*Math.cos(i*.19 + s*16));
      ctx.drawImage(this.band, 0, i, 384, 6, -.34+dx, -.612+i*scale, .68, 6*scale);
    }
    ctx.restore();
  }


  fireball(ctx, s) {
    if (s > 3.55) return;
    const expand = 1 - Math.exp(-s * 4.1);
    const fade = 1 - ease(.68, 2.86, s);
    const radius = (.035 + .316 * expand) * (1 - .16*ease(1, 3, s));
    const y = -.145 * expand - .066 * s;
    ctx.save();
    ctx.translate(.015*Math.sin(2*s), y);
    bloom(ctx, 0, 0, radius * 2.7, fade, '#ffdd74', '#ff68008a');
    ctx.globalAlpha = fade;
    ctx.rotate(s * .21);
    ctx.drawImage(cache[0].heat, -radius, -radius, 2*radius, 2*radius);
    for (let i = 0; i < 24; i++) {
      const a = this.bits[i];
      const turn = a.angle + Math.sin(a.phase*TAU + s*2) * .21;
      const q = radius * (.51 + .18 * a.depth);
      const r = radius * (.21 + a.speed * .22);
      ctx.globalAlpha = fade * (.35 + .55 * a.phase);
      ctx.drawImage(cache[1+i%4].heat, Math.cos(turn)*q-r, Math.sin(turn)*q-r, r*2, r*2);
    }
    ctx.globalCompositeOperation = 'lighter';
    bloom(ctx, 0, 0, radius*1.05, fade, '#fffff3', '#ffdf65');
    bloom(ctx, 0, 0, radius*1.55, Math.exp(-s*1.8), '#ffffff', '#ffe5a4');
    ctx.restore();
  }

  cloud(ctx, s) {
    if (s < .12) return;
    const grow = 1 - Math.exp(-s * .68);
    const opacity = ease(.12, .6, s) * (1 - ease(4.9, 7.6, s));
    const hot = 1 - ease(1.35, 5.85, s);
    const height = .54 * grow + .016 * s;
    const width = .284 * grow + .009 * s;
    const wind = .006 * s + .012 * Math.sin(.8*s);
    const puff = (i, x, y, r, light, alpha, roll, aspect = 1) => {
      const tex = cache[1 + i % 4];
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, aspect);
      ctx.rotate(roll);
      ctx.globalAlpha = opacity * alpha;
      ctx.drawImage(tex.smoke, -r, -r, 2*r, 2*r);
      if (light > .015) {
        ctx.globalAlpha = opacity * clamp(light) * alpha;
        ctx.drawImage(tex.heat, -r, -r, 2*r, 2*r);
      }
      ctx.restore();
    };
    // Dust rolls out along the base, with a narrower far edge.
    for (let i = 0; i < 28; i++) {
      const a = this.bits[i];
      const v = i/27 * 2 - 1;
      const r = (.057 + a.phase*.08) * grow;
      puff(i, v * (.44 * grow + .029*s), .016 + a.depth*.047 - .012*s,
        r, hot * (1 - Math.abs(v)) * .76, .85 - a.depth*.23, v * s * .44, .72);
    }
    // Hot material climbs and fans out as it joins the underside of the cap.
    for (let i = 0; i < 33; i++) {
      const a = this.bits[i+33];
      const v = (i/33 + s * .2) % 1;
      const curl = a.angle + s * 1.85;
      const x = wind*v + Math.sin(curl)*grow*(.023+.084*v**5) + Math.sin(8*v+s)*.013;
      const r = grow * (.065 + .052*a.depth + .057*v**4 + .041*(1-v)**4);
      puff(i, x, -height*v, r, hot*(.54 + .56*a.phase), ease(0, .09, v) * (1-ease(.88, 1, v)), Math.sin(curl)*.8, 1.28);
    }
    bloom(ctx, wind, -height + .14, .4, opacity * hot, '#ffd794', '#ff5c0080');
    // A rolling torus under overlapping domes. Draw the back row first.
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 16; i++) {
        const k = row * 16 + i;
        const a = this.bits[76+k];
        const v = (i + a.depth*.9)/8 - 1;
        const turn = a.angle + s * (.88 + .37*a.phase);
        const curl = .038 * Math.cos(turn) * grow;
        const x = wind + v * width * (.77 + row*.115) + curl * v;
        const y = -height + grow*(.085*v*v + .068*row - .074 + .034*Math.sin(turn) + a.phase*.031);
        const r = (.143 + .068*a.speed + .015*row - .052*Math.abs(v)) * grow;
        const glow = hot * (.06 + row*.19 + a.depth*.25 - .22*v*v);
        puff(k, x, y, r, glow, .97, v*.47 + .52*Math.sin(turn), .86);
      }
    }
    // A line of fire survives under the cap after the white core dies.
    ctx.save();
    ctx.translate(wind, -height + .143*grow);
    ctx.scale(1, .34);
    ctx.globalCompositeOperation = 'lighter';
    bloom(ctx, 0, 0, .46*grow, opacity * Math.sqrt(hot), '#ffdf95', '#ff6200ad');
    ctx.restore();
  }

  debris(ctx, s) {
    if (s > 5) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const a of this.bits) {
      const t = s - a.phase * .28;
      if (t < 0 || t > a.life) continue;
      const speed = a.speed * (.67 + a.depth * .6);
      const vx = Math.cos(a.angle)*speed;
      const vy = (Math.sin(a.angle) - .51)*speed;
      const distance = .71 * (1 - Math.exp(-2.6*t));
      const x = vx*distance + t*.01;
      const y = vy*distance + .092*t*t - .046;
      const tail = .05 * Math.exp(-3*t);
      ctx.globalAlpha = (1 - ease(.24, 1, t/a.life)) * (.55 + .43*a.depth);
      ctx.strokeStyle = t < .65 ? '#fff5aa' : t < 1.65 ? '#ffaf44' : '#fa5b19';
      ctx.lineWidth = .0012 + .0022*a.depth;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - tail*vx, y - tail*vy - t*.003);
      ctx.stroke();
    }
    ctx.restore();
  }
}
