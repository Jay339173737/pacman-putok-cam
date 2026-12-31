import { SparkTitle } from './nuke-title.js?v=14';

const clamp = v => Math.max(0, Math.min(1, v));
const HOLD_END = 3.35;

// Rockets carry their own shot identity. All can hit a crocodile, but only
// the latest shot can claim the one screen-space lettering layer.
export class GoodbyeDisplay {
  constructor(fx, onActive, getFrame) {
    this.fx = fx;
    this.onActive = onActive;
    this.getFrame = getFrame;
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.accentSparks = Array.from({length: 104}, (_,i) => ({
      angle: i*2.4, speed: .45+Math.random()*.55, phase: Math.random(), depth: Math.random(),
    }));
    this.latest = null;
    this.visible = null;
  }

  clear() {
    if (this.latest) this.onActive?.(false);
    this.latest = null;
    this.visible = null;
  }

  begin(def, target) {
    const {fx} = this;
    if (!this.latest) this.onActive?.(true);
    this.clearAt = Infinity;
    this.latest = {def, target, text: fx.memes.getSlot(def.id)?.text || def.name};
    return this.latest;
  }

  reveal(shot) {
    if (shot !== this.latest) return;
    if (this.visible) this.finish(true);
    this.visible = {shot, start: this.fx.timeSec};
    this.layout();
  }

  layout() {
    const {fx, visible} = this;
    const {x, y, width, height} = this.getFrame();
    visible.x = x;
    visible.y = y;
    visible.title = new SparkTitle(fx, visible.shot.text, {width, height});
  }

  update() {
    if (!this.visible) {
      if (this.latest && this.fx.timeSec >= this.clearAt) this.clear();
      return;
    }
    const {title, start, shot} = this.visible;
    if (this.fx.timeSec - start >= HOLD_END) {
      this.finish(false);
      if (shot === this.latest) this.clearAt = this.fx.timeSec + 2.8;
    } else if (this.fx.width !== title.w || this.fx.height !== title.h) {
      this.layout();
    }
  }

  draw() {
    if (!this.visible) return;
    const {title, x, y, start} = this.visible;
    const {ctx, timeSec, width, height} = this.fx;
    const age = timeSec - start;
    ctx.save();
    // Keep bright live backgrounds legible without obscuring BUWAYA targets.
    ctx.fillStyle = '#030616';
    ctx.globalAlpha = clamp(age*1.4) * clamp((HOLD_END-age)*4) * .53;
    ctx.fillRect(0, 0, width, height);
    ctx.translate(x, y);
    title.draw(ctx, age*1.36, 1, this.reduced, this.accentSparks);
    ctx.restore();
  }

  finish(interrupted) {
    const {fx, visible, reduced} = this;
    const {x, y, shot, start, title} = visible;
    this.visible = null;
    const age = (fx.timeSec - start)*1.36;
    if (age < .06) return;

    const {colors, finale} = shot.def;
    const scale = Math.max(.62, Math.min(1.75, Math.min(fx.width,fx.height)/470));
    const count = reduced ? 100 : interrupted ? 150 : 410;
    const total = title.groups.reduce((sum,g) => sum+g.length,0);
    const stride = Math.max(1, Math.ceil(total/count));
    // Release samples from the real glyphs directly into the 2D particle
    // pool. This path never calls a second collision-producing burst.
    let emitted = 0;
    for (const group of title.groups) {
      for (let i=0;i<group.length;i+=stride) {
        const p = group[i];
        const progress = reduced ? 1 : clamp((age-p.delay)/p.life);
        if (!progress) continue;
        const s = fx._allocSpark(false);
        if (!s) break;
        const travel = (1-progress)**3;
        s.x = x+p.x+p.dx*travel;
        s.y = y+p.y+p.dy*travel;
        const color = scatter(s, finale, colors, p, emitted++, title.width, scale);
        fx._initSparkColor(s, color);
        const speed = scale * (reduced ? .42 : 1);
        s.vx *= speed;
        s.vy *= speed;
        s.gravity *= speed;
        s.size *= Math.min(1.35, Math.max(.9, scale));
        if (interrupted || reduced) {
          s.maxLife = Math.min(s.maxLife, .45+Math.random()*.55);
          s.shedRate = 0;
          s.crackleAt = 0;
        }
      }
    }
    if (!emitted) return;
    fx.audio.playBoom(interrupted ? .52 : 1.04);
    fx.audio.playCrackleBurst(interrupted ? 3 : finale === 'palm' ? 14 : 7);
    if (!reduced && !interrupted) fx._triggerFlash(.16);
    for (let j=-1;j<=1;j++) {
      const cx = x + j*title.width*.25;
      fx._spawnGlow(cx, y, 148*scale, colors[j+1], .48, .64);
      fx._spawnSmoke(cx, y, j*12, -26, 24, 34, colors[j+1], .15, 2.1);
    }
  }
}

// A common starting point on a letter, six different velocity fields.
function scatter(s, finale, colors, point, index, width, scale) {
  const rand = Math.random;
  const angle = point.phase;
  const v = .57 + rand()*.56;
  let color = colors[index % colors.length];
  s.letterSpark = true;
  s.kind = 1;
  s.trailLen = 12;
  s.size = 1.45 + rand()*1.25;
  s.brightness = .82 + rand()*.18;
  s.maxLife = 1.8 + rand()*1.4;
  s.dragRate = 1.7;
  s.gravity = 112;

  switch (finale) {
    case 'chrysanthemum': {
      // Long alternating emerald and gold rays with a ring of shorter petals.
      const step = Math.PI/19;
      const ray = Math.round(angle/step)*step;
      const speed = (index%3 ? 415 : 246)*v;
      s.vx = Math.cos(ray)*speed - point.x*1.96/scale;
      s.vy = Math.sin(ray)*speed - point.y*1.96/scale - 48;
      s.splitAt = index%7 === 0 ? .37 : 0;
      break;
    }
    case 'willow':
      s.vx = Math.cos(angle)*v*204;
      s.vy = -Math.abs(Math.sin(angle))*305*v - 35;
      s.gravity = 172;
      s.dragRate = 1.36;
      s.maxLife = 2.45+rand()*1.44;
      s.shedRate = index%7 === 0 ? .12 : 0;
      break;
    case 'waterfall':
      s.vx = (rand()-.5)*70;
      s.vy = -rand()*115 + 24;
      s.dragRate = .91;
      s.gravity = 135 + rand()*62;
      s.maxLife = 2.4 + rand()*1.45;
      s.shedRate = index%4 === 0 ? .09 : 0;
      break;
    case 'peony': {
      // Two shells of short points bloom around the center of the phrase.
      const speed = (index%2 ? 329 : 204) * (.94 + rand()*.12);
      s.vx = Math.cos(angle)*speed - point.x*1.92/scale;
      s.vy = Math.sin(angle)*speed - point.y*1.92/scale - 46;
      s.gravity = 75;
      s.dragRate = 1.45;
      s.trailLen = 6;
      s.kind = 0;
      s.size += .56;
      s.crackleAt = index%9 === 0 ? .56 : 0;
      break;
    }
    case 'palm': {
      const branch = (index%11)/10 * Math.PI * .89 + .055*Math.PI + (rand()-.5)*.046;
      s.vx = Math.cos(branch)*394*v - point.x*1.9/scale;
      s.vy = -Math.sin(branch)*355*v - point.y*1.9/scale;
      s.gravity = 210;
      s.crackleAt = .31+rand()*.36;
      s.size += .54;
      color = colors[index%6 === 0 ? 2 : index%4 === 0 ? 1 : 0];
      break;
    }
    case 'comets': {
      const lane = Math.round(8 * point.x / width);
      s.vx = lane*31 + (rand()-.5)*42;
      s.vy = -(178 + 200*v);
      s.dragRate = 1.21;
      s.gravity = 152;
      s.kind = 3;
      s.shedRate = index%6 === 0 ? .085 : 0;
      s.splitAt = index%4 === 0 ? .32 + rand()*.1 : 0;
      color = colors[Math.abs(lane+9) % colors.length];
      break;
    }
  }
  return color;
}
