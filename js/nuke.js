import { SparkTitle } from './nuke-title.js?v=14';
import { NukeBlast } from './nuke-fx.js?v=14';

// A single 17-second timeline. Drawing on the FX canvas includes the reveal in captures.
const TAU = Math.PI * 2;
const clamp = x => Math.max(0, Math.min(1, x));
function ease(a, b, x) {
  const v = clamp((x - a) / (b - a));
  return v * v * (3 - 2 * v);
}

// Schedule against the shared Web Audio clock, including the recording output.
// The separate gain lets a mode change cancel the entire cue at once.
function sound(audio) {
  const ctx = audio.unlock();
  if (!ctx) return null;
  const bus = ctx.createGain();
  bus.connect(audio.masterGain);
  const start = ctx.currentTime;
  const sources = [];
  function envelope(src, offset, duration, attack, volume, release) {
    const at = start + offset;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + attack);
    gain.gain.setValueAtTime(volume, at + duration - release);
    gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
    src.connect(gain).connect(bus);
  }
  function tone(offset, length, from, to, volume, type = 'sine', release = length * .7) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start + offset);
    osc.frequency.exponentialRampToValueAtTime(to, start + offset + length);
    envelope(osc, offset, length, .012, volume, release);
    osc.start(start + offset);
    osc.stop(start + offset + length);
    sources.push(osc);
  }
  function wash(offset, length, cutoff, end, volume, rate, attack, release) {
    const noise = ctx.createBufferSource();
    noise.buffer = audio.noiseBuffer;
    noise.loop = true;
    noise.playbackRate.value = rate;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, start + offset);
    filter.frequency.exponentialRampToValueAtTime(end, start + offset + length);
    noise.connect(filter);
    envelope(filter, offset, length, attack, volume, release);
    noise.start(start + offset);
    noise.stop(start + offset + length);
    sources.push(noise);
  }
  for (let i = 0; i < 3; i++) {
    tone(i, .56, 315, 610, .078, 'triangle', .07);
    tone(i + .53, .47, 610, 315, .075, 'triangle', .12);
    tone(i, .17, 1040, 1040, .115);
  }
  wash(3, 2, 520, 3200, .23, .8, .12, .38);
  tone(3, 2, 340, 2080, .074, 'sine', .32);
  tone(3, .55, 142, 48, .26);
  wash(5, 1.4, 9100, 150, .54, 1, .006, 1.37);
  tone(5, 1.9, 102, 26, .38, 'sine', 1.86);
  wash(5.08, 5.88, 490, 65, .7, .31, .18, 2.4);
  tone(5.23, 5.6, 55, 32, .12, 'triangle', 2.6);
  return () => {
    for (const src of sources) src.stop();
    bus.disconnect();
  };
}

function halo(ctx, x, y, radius, core, edge) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, core);
  g.addColorStop(.4, edge);
  g.addColorStop(1, 'transparent');
  ctx.fillStyle = g;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

export class NukeShow {
  constructor(message, audio) {
    this.message = message;
    let seed = 2027;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

    this.particles = Array.from({ length: 170 }, () => ({
      angle: random() * TAU, speed: .35 + random() * .65, phase: random(), depth: random(),
    }));
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.blast = new NukeBlast(this.reduced);
    this.stop = sound(audio) || (() => {});
    this.start = performance.now();
  }

  draw(fx, camera) {
    const { ctx, width: w, height: h } = fx;
    const t = (performance.now() - this.start) / 1000;
    if (t >= 17) return t;
    const wide = w > h;
    const centerX = wide ? w / 2 - Math.min(58, w * .08) : w / 2;
    const centerY = wide ? h * .5 : h * .46;
    const unit = Math.min(w * .97, h * .84);
    const fade = 1 - ease(15, 17, t);
    ctx.save();
    ctx.globalAlpha = fade * (.32 * ease(0, .3, t) + .41 * ease(9, 11.7, t));
    ctx.fillStyle = '#070611';
    ctx.fillRect(0, 0, w, h);
    if (t < 3) this.blast.prepare();
    else this.blast.draw(fx, camera, t, (c, p) => this.launch(c, p));
    ctx.translate(centerX, centerY);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.save();
    ctx.scale(unit, unit);
    if (t < 3) this.countdown(ctx, t);
    if (t >= 8) this.embers(ctx, t, fade);
    ctx.restore();
    if (t >= 10.35 && (this.text?.w !== w || this.text.h !== h)) {
      this.text = new SparkTitle(fx, this.message);
    }
    if (t >= 11) this.text.draw(ctx, t - 11, fade, this.reduced, this.particles);
    ctx.restore();
    return t;
  }

  countdown(ctx, t) {
    ctx.globalAlpha = 1;
    halo(ctx, 0, 0, .33, '#ff9d2440', '#b52d0d35');
    ctx.lineCap = 'round';
    for (let i = 0; i < 60; i++) {
      ctx.rotate(TAU / 60);
      ctx.fillStyle = i / 60 < 1 - t / 3 ? '#ffbf5b' : '#ffffff45';
      ctx.fillRect(-.0018, -.161, .0036, i % 5 ? .009 : .018);
    }
    ctx.fillStyle = '#fff6d5';
    ctx.font = '800 112px system-ui';
    ctx.scale(.001, .001);
    ctx.fillText(String(3 - Math.floor(t)), 0, -5);
    ctx.font = '700 18px system-ui';
    ctx.fillStyle = '#ffcb84';
    ctx.fillText('N U K E', 0, 72);
  }

  launch(ctx, p) {
    const y = .55 - .42 * p * p;
    ctx.globalAlpha = 1;
    const g = ctx.createLinearGradient(0, y, 0, y + .54);
    g.addColorStop(0, '#fffddd');
    g.addColorStop(.14, '#ffac36');
    g.addColorStop(1, '#fa480000');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-.006, y);
    ctx.lineTo(-.021, y + .54);
    ctx.lineTo(.021, y + .54);
    ctx.lineTo(.006, y);
    ctx.fill();
    halo(ctx, 0, y, .14, '#ffffeb', '#ff890048');
    for (const a of this.particles) {
      const v = (a.phase + p * 2) % 1;
      ctx.fillStyle = '#ffdb86';
      ctx.globalAlpha = 1 - v;
      ctx.fillRect(Math.cos(a.angle) * v * a.speed * .055, y + .44 * v, .0023, .009);
    }
  }


  embers(ctx, t, fade) {
    ctx.fillStyle = '#ffd284';
    for (const a of this.particles) {
      const v = (a.phase + (t - 8) * .082 * a.speed) % 1;
      const x = (a.depth - .5) * 1.65 + .035 * Math.sin(a.angle + t);
      const y = .55 - v * 1.26;
      const r = .001 + .002 * a.speed;
      ctx.globalAlpha = fade * ease(8, 10, t) * Math.sin(v * Math.PI) * (.28 + .56 * ease(.1, .4, Math.abs(y)));
      ctx.fillRect(x, y, r, r);
    }
  }
}
