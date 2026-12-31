const family = '"Avenir Next", "Segoe UI Variable Display", "Segoe UI", Roboto, system-ui, sans-serif';
const font = size => '800 ' + size + 'px ' + family;
const clamp = x => Math.max(0, Math.min(1, x));

function setType(ctx, size) {
  ctx.font = font(size);
  if ('letterSpacing' in ctx) ctx.letterSpacing = (size * .062) + 'px';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
}

// Minimize uneven rows, including the last one. Only split a word when it
// cannot fit by itself, and distribute a long run evenly over its rows.
function fit(ctx, message, width, height) {
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null;
  const parts = word => segmenter ? Array.from(segmenter.segment(word), p => p.segment) : Array.from(word);
  const measure = text => ctx.measureText(text).width;
  const paragraphs = message.split(/\n/).map(p => p.trim()).filter(Boolean);
  const words = paragraphs.map(p => p.split(/\s+/));
  const cache = new Map();
  function wrap(list) {
    const chunks = [];
    for (const word of list) {
      if (measure(word) <= width) { chunks.push(word); continue; }
      if (!cache.has(word)) cache.set(word, parts(word));
      const chars = cache.get(word);
      if (chars.length <= 12 && !(list.length === 1 && /^w{4,}$/i.test(word))) return null;
      let rows = Math.ceil(measure(word) / width);
      while (rows <= chars.length) {
        const split = Array.from({length:rows}, (_,i) =>
          chars.slice(Math.round(i*chars.length/rows), Math.round((i+1)*chars.length/rows)).join(''));
        if (split.every(p => measure(p) <= width)) { chunks.push(...split); break; }
        rows++;
      }
      if (rows > chars.length) return null;
    }
    if (list.length === 1) return chunks;
    const cost = Array(chunks.length + 1).fill(Infinity);
    const next = [];
    cost[chunks.length] = 0;
    for (let i = chunks.length - 1; i >= 0; i--) {
      let text = '';
      for (let j = i; j < chunks.length; j++) {
        text += (text ? ' ' : '') + chunks[j];
        const margin = width - measure(text);
        if (margin < 0) break;
        const score = margin * margin + cost[j+1];
        if (score < cost[i]) { cost[i] = score; next[i] = j+1; }
      }
    }
    const lines = [];
    for (let i = 0; i < chunks.length; i = next[i]) lines.push(chunks.slice(i,next[i]).join(' '));
    return lines;
  }
  let lo = 5, hi = Math.floor(Math.min(360, width * (message.length > 12 ? .153 : 1), height*.76));
  let best = null;
  while (lo <= hi) {
    const size = Math.floor((lo+hi)/2);
    setType(ctx, size);
    const rows = words.map(wrap);
    const lines = rows.flat();
    const step = Math.ceil(size * 1.24);
    if (!rows.includes(null) && lines.length * step <= height) {
      best = { lines, size, step };
      lo = size+1;
    } else hi = size-1;
  }
  // Extremely narrow split-screen windows or many manual line breaks.
  if (!best && paragraphs.length > 1) return fit(ctx, paragraphs.join(' '), width, height);
  return best || { lines: [message], size: 5, step: 7 };
}

// The only text rasterization is on this unmounted sampling mask.
// Keep a dense contour and a much sparser set of embers inside the strokes.
function sampleGlyphs(lines, size, step, width, random) {
  const mask = document.createElement('canvas');
  const scale = size < 50 ? 2 : 1;
  const w = mask.width = Math.ceil(width + 12)*scale;
  const h = mask.height = (step*lines.length + 16)*scale;
  const ink = mask.getContext('2d', {willReadFrequently:true});
  ink.translate(w/2,h/2);
  ink.scale(scale,scale);
  setType(ink, size);
  lines.forEach((line, i) => {
    const m = ink.measureText(line);
    const y = (i - (lines.length-1)/2)*step + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent)/2;
    ink.fillText(line, 0, y);
  });
  const rgba = ink.getImageData(0,0,w,h).data;
  const edge = [], inside = [];
  const density = Math.min(.56, 13/size) / (scale*scale);
  for (let y=1; y<h-1; y++) for (let x=1; x<w-1; x++) {
    const i = 4*(y*w+x)+3;
    if (rgba[i] < 98) continue;
    const dx = rgba[i-4]-rgba[i+4], dy = rgba[i-w*4]-rgba[i+w*4];
    const rim = Math.abs(dx) + Math.abs(dy) > 104;
    if (!rim && random() > density) continue;
    const pool = rim ? edge : inside;
    pool.push({ x:(x+random()-w/2)/scale, y:(y+random()-h/2)/scale,
      normal:Math.atan2(dy,dx), rim });
  }
  return {edge, inside};
}

// Subpixel sparks are inexpensive to keep in two interleaved banks. Only
// particle samples reach these buffers, never the original glyph bitmap.
function fineSparks(edge, inside, width, height, size, random, halo) {
  const banks = [];
  const compact = size < 38;
  const scale = Math.min(2, 1250/width);
  for (let i=0; i<2; i++) {
    const layer = document.createElement('canvas');
    layer.width = Math.ceil((width+48)*scale);
    layer.height = Math.ceil((height+48)*scale);
    const c = layer.getContext('2d');
    c.translate(layer.width/2,layer.height/2);
    c.scale(scale,scale);
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = '#ffae40';
    for (const pool of [edge, inside]) {
      const count = Math.min(pool.length*2, 20000);
      for (let j=i;j<count;j+=2) {
        const p = pool[Math.floor((j+random())*pool.length/count)];
        const angle = random()*Math.PI*2;
        const drift = random()**3 * Math.min(size*.063, 9);
        const x = p.x + Math.cos(angle)*drift, y = p.y + Math.sin(angle)*drift;
        const r = .5 + random() * (compact ? .86 : 1.15);
        c.globalAlpha = (.22+random()*.54) * (p.rim ? 1 : .68);
        c.fillRect(x-r/2,y-r/2,r,r);
        if (j%8 < 2) {
          const d = compact ? 6 : Math.min(28,size*.19);
          c.globalAlpha = compact ? .18 : .085;
          c.drawImage(halo,x-d/2,y-d/2,d,d);
        }
      }
    }
    banks.push(layer);
  }
  return banks;
}

// A single preallocated pool per layout. Thin the sample evenly across the
// whole mask on small displays. A long message still reaches its last letter.
export class SparkTitle {
  constructor(fx, message, bounds = null) {
    const {ctx, width:w, height:h} = fx;
    this.w = w;
    this.h = h;
    const wide = w > h;
    const width = bounds?.width ?? Math.min(1080, wide ? Math.max(100, w-302) : w*.87);
    const height = bounds?.height ?? Math.max(86, Math.min(h*.59, h-(wide ? 112 : 276)));
    const {lines, size, step} = fit(ctx, message, width, height);
    this.size = size;
    this.width = width;
    this.height = step*lines.length;
    this.lines = lines;
    let seed = 4819;
    const random = () => (seed = seed*16807 % 2147483647)/2147483647;
    const {edge, inside} = sampleGlyphs(lines, size, step, width, random);
    const mobile = Math.min(w,h) < 600;
    const budget = mobile ? 7400 : 11400;
    const total = Math.min(budget, edge.length+inside.length);
    const edgeCount = Math.min(edge.length, Math.max(total-inside.length, Math.floor(total*.7)));
    this.stars = ['#ff8a15','#ffd373','#fff4ce'].map(c => fx.glowAtlas.get(c));
    this.halo = fx.haloAtlas.get('#ff9d1a');
    this.smoke = fx.smokeSprite;
    this.dust = fineSparks(edge, inside, width, this.height, size, random, this.halo);
    this.groups = [[], [], []];
    this.escapes = [];
    const span = Math.min(width, h*.7);
    for (let i=0; i<total; i++) {
      const rim = i < edgeCount;
      const pool = rim ? edge : inside;
      const idx = rim ? i : i-edgeCount;
      const n = rim ? edgeCount : total-edgeCount;
      const anchor = pool[Math.min(pool.length-1, Math.floor((idx+random())*pool.length/n))];
      const angle = anchor.normal + (random()-.5)*2.6;
      const run = span*(.055 + random()*.31);
      const hue = random();
      const spark = {
        x:anchor.x, y:anchor.y,
        dx:Math.cos(angle)*run, dy:Math.sin(angle)*run,
        phase:random()*Math.PI*2, rate:3.8+random()*9,
        delay:random()*.54 + .26*(.5+anchor.x/width), life:.36+random()*.52,
        power:(rim ? .71 : .45) + random()*.48,
        radius:(.55+random()**3*1.12) * Math.min(1.72,.9+size*.008),
        hue:hue < .43 ? 0 : hue < .77 ? 1 : 2,
        flare:random()<.135,
      };
      this.groups[spark.hue].push(spark);
      if (rim && random() < .098 && this.escapes.length < 265) this.escapes.push(spark);
    }
  }

  draw(ctx, time, fade, reduced, particles) {
    const span = Math.min(this.width, this.h*.7);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const alpha = fade * clamp(time*2.4);
    // Drifting backlit haze, kept much dimmer than the gaps in the strokes.
    for (let k=0;k<6;k++) {
      const p = particles[k];
      const x = (k/5-.5)*this.width, y = (p.phase-.5)*this.height - (reduced ? 0 : time*5);
      const d = span*(.32 + p.speed*.5);
      ctx.globalAlpha = alpha*.065;
      ctx.drawImage(this.smoke, x-d/2,y-d/2,d,d);
      ctx.globalAlpha = alpha*.092;
      ctx.drawImage(this.halo, x-d/2,y-d/2,d,d);
    }

    const pulse = reduced ? 0 : this.breaks(ctx, time, alpha, span, particles);
    const gathered = clamp((time-.5)/.91);
    const dw = this.width+48, dh = this.height+48;
    for (let i=0;i<this.dust.length;i++) {
      const shimmer = reduced ? 0 : .105*Math.cos(time*(3.7+i)+i*2.2);
      ctx.globalAlpha = alpha * gathered * clamp((this.size < 38 ? .5 : .64) + shimmer + .17*pulse);
      ctx.drawImage(this.dust[i],-dw/2,-dh/2,dw,dh);
    }
    const jitter = reduced ? 0 : Math.min(1.05, this.size*.008);
    const colors = ['#ff9f31','#ffd475','#ffffe8'];
    const speed = reduced ? 0 : time;
    const sweep = ((time-1.5)/2.65-.5)*this.width*1.5;
    const boost = this.size < 35 ? 1.23 : 1;
    // Group the fine grains by color to minimize canvas state changes.
    for (let hue=0;hue<3;hue++) {
      ctx.fillStyle = colors[hue];
      for (const p of this.groups[hue]) {
        const age = time-p.delay;
        if (age <= 0 && !reduced) continue;
        const progress = reduced ? 1 : clamp(age/p.life);
        const trail = (1-progress)**3;
        const phase = p.phase + speed*p.rate;
        const flicker = Math.sin(phase);
        const x = p.x + p.dx*trail + Math.cos(phase*.44)*jitter;
        const y = p.y + p.dy*trail + Math.sin(phase*.67)*jitter;
        const glint = reduced ? 0 : Math.max(0,1-Math.abs(x+.18*y-sweep)/(.11*this.width));
        const light = (.74 + .22*flicker + .14*Math.sin(phase*2.17) + .31*glint + .23*pulse);
        const intensity = alpha * p.power * light * boost * (.4+.6*progress);
        ctx.globalAlpha = clamp(intensity);
        const r = p.radius * (.94 + .09*flicker);
        ctx.fillRect(x-r/2,y-r/2,r,r);
        if (!p.flare) continue;
        const d = r*5;
        ctx.globalAlpha = clamp(intensity*.78);
        ctx.drawImage(this.stars[hue], x-d/2,y-d/2,d,d);
        if (trail>.002) {
          const delta = .16 * (1-progress)**2;
          ctx.strokeStyle = colors[hue];
          ctx.globalAlpha = clamp(intensity*.54);
          ctx.lineWidth = r*.53;
          ctx.beginPath();
          ctx.moveTo(x,y);
          ctx.lineTo(x+p.dx*delta, y+p.dy*delta);
          ctx.stroke();
        }
      }
    }
    if (!reduced && time > .95) this.scatter(ctx,time,alpha);
    ctx.restore();
  }

  scatter(ctx, time, alpha) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#ffb24a';
    for (const p of this.escapes) {
      const f = ((time-.95)/(p.life*2.4) + p.delay) % 1;
      if (f > .65) continue;
      const travel = .49*(1-Math.exp(-3*f));
      const dx = p.dx*travel, dy = p.dy*travel + f*f*48;
      const x = p.x+dx, y = p.y+dy;
      const d = p.radius*(6-3*f);
      const a = alpha * (1-f/.65);
      ctx.globalAlpha = a*.82;
      ctx.drawImage(this.stars[p.hue],x-d/2,y-d/2,d,d);
      ctx.globalAlpha = a*.77;
      ctx.lineWidth = .5+p.radius*.28;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.lineTo(x-dx*.22,y-dy*.22-f*1.6);
      ctx.stroke();
      // Brief clusters of white-hot crackles break off a few comet tips.
      if (p.phase<1 && f>.19 && f<.33) {
        ctx.globalAlpha = a*(.33-f)*7;
        for (let k=0;k<5;k++) {
          const dist = (f-.19)*68;
          ctx.drawImage(this.stars[2],x+Math.cos(k*2.51)*dist-2,y+Math.sin(k*2.51)*dist-2,4,4);
        }
      }
    }
  }

  breaks(ctx, time, alpha, span, particles) {
    let pulse = 0;
    for (let i=0;i<2;i++) {
      const age = time-(i ? 2.8 : 1.38);
      if (age<0 || age>1.8) continue;
      const beat = Math.sin(Math.min(1,age/.15)*Math.PI/2)*Math.exp(-age*2.8);
      pulse += beat;
      const x = (i ? .34 : -.32)*this.width;
      const y = (i ? 1 : -1)*Math.min(this.height*.5+span*.03, this.h*.29);
      const d = span*.74;
      ctx.globalAlpha = beat*alpha*.7;
      ctx.drawImage(this.halo,x-d/2,y-d/2,d,d);
      ctx.strokeStyle = '#ffcd72';
      ctx.lineCap = 'round';
      for (let j=0;j<52;j++) {
        const p = particles[i*52+j];
        const a = Math.cos(p.angle), b = Math.sin(p.angle);
        const r = span*.26*p.speed*(1-Math.exp(-age*2.4));
        const tail = span*.045*Math.exp(-age*3);
        const drop = span*.067*age*age;
        ctx.globalAlpha = alpha*(.48+.5*p.depth)*clamp(1-age/(.9+p.phase));
        ctx.lineWidth = .55+p.phase;
        ctx.beginPath();
        ctx.moveTo(x+r*a, y+r*b+drop);
        ctx.lineTo(x+(r-tail)*a, y+(r-tail)*b+drop-age*.7);
        ctx.stroke();
        ctx.drawImage(this.stars[1],x+r*a-3,y+r*b+drop-3,6,6);
      }
    }
    return pulse;
  }
}
