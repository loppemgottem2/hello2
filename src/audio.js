// Everything you hear is synthesised here with WebAudio. No samples.
import { rnd, pickr, clamp } from './util.js';

export class Audio {
  constructor() { this.ok = false; this.muted = false; this.loops = []; this.next = {}; this.lp = { x: 0, y: 0, z: 0 }; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = (this.ctx = new AC()); this.ok = true;
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 0.9;
    this.water = c.createBiquadFilter(); this.water.type = 'lowpass'; this.water.frequency.value = 20000;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5;
    this.bus = c.createGain(); this.bus.connect(this.water); this.water.connect(comp); comp.connect(this.out); this.out.connect(c.destination);
    // long concrete reverb
    const len = c.sampleRate * 3.2, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let l = 0; for (let i = 0; i < len; i++) { const t = i / len, k = 0.65 - 0.55 * t; l += (Math.random() * 2 - 1 - l) * k; d[i] = l * (1 - t) ** 3.2; } }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.75; this.rev.connect(rg); rg.connect(this.water);
    const nl = c.sampleRate * 2; this.noise = c.createBuffer(1, nl, c.sampleRate); this.brown = c.createBuffer(1, nl, c.sampleRate);
    const n = this.noise.getChannelData(0), b = this.brown.getChannelData(0); let q = 0;
    for (let i = 0; i < nl; i++) { n[i] = Math.random() * 2 - 1; q = (q + 0.02 * n[i]) / 1.02; b[i] = q * 3.4; }
    for (let i = 0; i < 2000; i++) b[nl - 2000 + i] = b[nl - 2000 + i] * (1 - i / 2000) + b[i] * (i / 2000);
    this.ambience();
  }
  mute(m) { this.muted = m; if (this.out) this.out.gain.value = m ? 0 : 0.9; }
  get t() { return this.ctx.currentTime; }
  ambience() {
    const c = this.ctx, g = c.createGain(); g.gain.value = 0.16; g.connect(this.bus);
    const n = c.createBufferSource(); n.buffer = this.brown; n.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 190; n.connect(f); f.connect(g); n.start();
    for (const [fr, v] of [[41, 0.22], [61.7, 0.12], [82.6, 0.05]]) { const o = c.createOscillator(); o.frequency.value = fr; const og = c.createGain(); og.gain.value = v; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = rnd(0.04, 0.12); lg.gain.value = v * 0.6; l.connect(lg); lg.connect(og.gain); o.connect(og); og.connect(g); o.start(); l.start(); }
    // tension layer, raised by the game
    this.tense = c.createGain(); this.tense.gain.value = 0; this.tense.connect(this.bus);
    for (const fr of [58, 61.5, 116.5, 233.9]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; const lf = c.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 260; const og = c.createGain(); og.gain.value = 0.11; o.connect(lf); lf.connect(og); og.connect(this.tense); o.start(); }
  }
  setTension(v) { if (this.ok) this.tense.gain.setTargetAtTime(v, this.t, 0.6); }
  listener(p, f, under) {
    if (!this.ok) return;
    this.lp = p; const l = this.ctx.listener;
    if (l.positionX) { const t = this.t; l.positionX.setTargetAtTime(p.x, t, 0.02); l.positionY.setTargetAtTime(p.y, t, 0.02); l.positionZ.setTargetAtTime(p.z, t, 0.02); l.forwardX.setTargetAtTime(f.x, t, 0.02); l.forwardY.setTargetAtTime(f.y, t, 0.02); l.forwardZ.setTargetAtTime(f.z, t, 0.02); } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
    this.water.frequency.setTargetAtTime(under ? 420 : 20000, this.t, 0.08);
  }
  // Output node for a sound: positioned and muffled by walls if `pos` is given.
  dest(pos, wet = 0.35, o = {}) {
    const c = this.ctx, g = c.createGain(); let end = g;
    if (pos) {
      const p = c.createPanner(); p.panningModel = o.hrtf ? 'HRTF' : 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = o.ref || 2; p.rolloffFactor = o.roll || 1.1; p.maxDistance = 80;
      p.positionX ? ((p.positionX.value = pos.x), (p.positionY.value = pos.y), (p.positionZ.value = pos.z)) : p.setPosition(pos.x, pos.y, pos.z);
      if (this.blocked?.(pos)) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.muff || 850; g.connect(f); f.connect(p); } else g.connect(p);
      end = p;
    }
    end.connect(this.bus);
    if (wet) { const s = c.createGain(); s.gain.value = wet; end.connect(s); s.connect(this.rev); }
    return g;
  }
  far(pos, m = 34) { return pos && Math.hypot(pos.x - this.lp.x, pos.y - this.lp.y, pos.z - this.lp.z) > m; }
  burst({ f = 1000, q = 1, type = 'bandpass', dur = 0.1, vol = 0.3, pos, at = 0, a = 0.002, wet = 0.3, sweep = 1, brown, hrtf, ref, roll, muff } = {}) {
    if (!this.ok || this.far(pos)) return;
    const c = this.ctx, t = this.t + at, s = c.createBufferSource(); s.buffer = brown ? this.brown : this.noise;
    const b = c.createBiquadFilter(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(20, f * sweep), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    s.connect(b); b.connect(g); g.connect(this.dest(pos, wet, { hrtf, ref, roll, muff })); s.start(t, rnd(1.5), dur + a + 0.05);
  }
  tone({ f = 200, f2, type = 'sine', dur = 0.3, vol = 0.2, pos, at = 0, a = 0.004, wet = 0.3, lp } = {}) {
    if (!this.ok || this.far(pos)) return;
    const c = this.ctx, t = this.t + at, o = c.createOscillator(), g = c.createGain(); o.type = type;
    o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    let n = o; if (lp) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = lp; o.connect(q); n = q; }
    n.connect(g); g.connect(this.dest(pos, wet)); o.start(t); o.stop(t + a + dur + 0.05);
  }
  // Struck metal: a handful of inharmonic decaying partials plus a click.
  metal({ f = 180, vol = 0.3, dur = 1.2, pos, at = 0, wet = 0.6, bright = 1, damp = 1 } = {}) {
    if (!this.ok || this.far(pos)) return;
    const c = this.ctx, t = this.t + at, out = this.dest(pos, wet);
    [1, 2.32, 3.1, 4.25, 6.63, 9.38].forEach((r, i) => {
      const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * r * rnd(0.985, 1.015);
      const v = (vol * (i ? bright : 1)) / (1 + i * 0.8), d = (dur * damp) / (1 + i * 0.55);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * 0.5, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.03);
    });
    this.burst({ f: f * 9, q: 0.6, dur: 0.03, vol: vol * 0.5, pos, at, wet: 0.2 });
  }
  groan(pos, vol = 0.18, f = 70, dur = 2.4) {
    if (!this.ok || this.far(pos, 60)) return;
    const c = this.ctx, t = this.t, o = c.createOscillator(), g = c.createGain(), b = c.createBiquadFilter(); o.type = 'sawtooth'; b.type = 'bandpass'; b.Q.value = 7;
    o.frequency.setValueAtTime(f, t); b.frequency.setValueAtTime(f * 5, t);
    for (let i = 1; i <= 7; i++) { o.frequency.linearRampToValueAtTime(f * rnd(0.8, 1.35), t + (dur * i) / 7); b.frequency.linearRampToValueAtTime(f * rnd(3, 9), t + (dur * i) / 7); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(b); b.connect(g); g.connect(this.dest(pos, 0.9)); o.start(t); o.stop(t + dur + 0.1);
  }
  // ---- named effects ----
  step(s, k = 1) {
    if (!this.ok) return; const v = 0.13 * k;
    if (s === 'metal') { this.metal({ f: rnd(95, 150), vol: v * 0.9, dur: 0.35, wet: 0.4, bright: 0.5 }); this.burst({ f: 420, dur: 0.06, vol: v, q: 0.8 }); } else if (s === 'wood') { this.tone({ f: rnd(85, 120), f2: 60, dur: 0.12, vol: v * 1.6 }); this.burst({ f: 700, dur: 0.05, vol: v * 0.7 }); if (Math.random() < 0.15) this.creak(undefined, 0.05); } else if (s === 'water') { this.burst({ f: 900, dur: 0.18, vol: v * 1.7, q: 0.5, sweep: 0.5 }); this.burst({ f: 2600, dur: 0.12, vol: v * 0.7, at: 0.05 }); } else { this.burst({ f: rnd(240, 340), dur: 0.07, vol: v * 1.6, q: 0.7 }); this.burst({ f: rnd(2200, 3400), dur: 0.05, vol: v * 0.45, at: 0.02 }); }
  }
  creak(pos, vol = 0.12) { if (!this.ok) return; const f = rnd(180, 420); for (let i = 0; i < 9; i++) this.tone({ f: f * rnd(0.9, 1.15), type: 'sawtooth', dur: 0.05, vol: vol * rnd(0.4, 1), at: i * rnd(0.03, 0.06), pos, lp: 1500 }); }
  glass(vol = 0.2, pos) { for (let i = 0; i < 6; i++) this.tone({ f: rnd(2600, 7000), dur: rnd(0.05, 0.2), vol: vol * rnd(0.2, 0.6), at: i * rnd(0.01, 0.04), pos }); this.burst({ f: 5200, dur: 0.12, vol, pos, q: 0.6 }); }
  hit(mat, pos, full) {
    if (full) { this.burst({ f: 150, dur: 0.16, vol: 0.7, pos, brown: true, type: 'lowpass' }); this.metal({ f: 74, vol: 0.22, dur: 0.22, pos, bright: 0.25 }); return; }
    if (mat === 'pipe' || mat === 'tank') this.metal({ f: mat === 'tank' ? rnd(62, 84) : rnd(120, 170), vol: 0.42, dur: 2.1, pos, wet: 0.9 }); else if (mat === 'metal') this.metal({ f: rnd(210, 300), vol: 0.32, dur: 0.9, pos }); else if (mat === 'duct') { this.metal({ f: rnd(90, 130), vol: 0.3, dur: 0.5, pos, bright: 0.6 }); this.burst({ f: 260, dur: 0.12, vol: 0.4, pos }); } else if (mat === 'wood') { this.tone({ f: 140, f2: 80, dur: 0.12, vol: 0.4, pos }); this.burst({ f: 900, dur: 0.05, vol: 0.25, pos }); } else { this.burst({ f: 180, dur: 0.09, vol: 0.5, pos, type: 'lowpass' }); this.burst({ f: 2400, dur: 0.04, vol: 0.08, pos }); }
  }
  zap(pos, v = 0.35) { for (let i = 0; i < 7; i++) this.burst({ f: rnd(2500, 7000), dur: 0.03, vol: v * rnd(0.3, 1), at: i * rnd(0.012, 0.04), pos, q: 0.7 }); this.tone({ f: 100, type: 'sawtooth', dur: 0.22, vol: v * 0.4, pos, lp: 2000 }); }
  splash(k = 1) { this.burst({ f: 700, dur: 0.6 * k, vol: 0.5 * k, q: 0.4, sweep: 0.4, wet: 0.6 }); this.burst({ f: 3000, dur: 0.4, vol: 0.16 * k, at: 0.08 }); }
  scratch(pos) { let t = 0; for (let i = 0; i < 11; i++) { const d = rnd(0.09, 0.22); this.burst({ f: rnd(2300, 3900), q: 3, dur: d, a: d * 0.4, vol: rnd(0.16, 0.3), at: t, pos, sweep: rnd(0.7, 1.3), wet: 0.35, hrtf: true, ref: 1.6, roll: 1.25, muff: 1700 }); t += d + rnd(0.04, 0.3); } }
  scream(pos, v = 0.5) { for (const f of [410, 433, 618, 871]) { this.tone({ f, f2: f * rnd(1.4, 1.9), type: 'sawtooth', dur: 1.3, a: 0.05, vol: v * 0.22, pos, wet: 0.9, lp: 3800 }); } this.burst({ f: 1500, dur: 1.2, vol: v, q: 1.4, sweep: 1.8, pos, wet: 0.8, a: 0.05 }); this.tone({ f: 46, dur: 1.6, vol: v, pos }); }
  whisper(pos) { let t = 0; for (let i = 0; i < 8; i++) { const d = rnd(0.08, 0.26); this.burst({ f: rnd(1400, 3800), q: 5, dur: d, a: d * 0.5, vol: 0.1, at: t, pos, hrtf: true, wet: 0.5 }); t += d * rnd(0.8, 1.6); } }
  swallow() { for (let i = 0; i < 3; i++) this.tone({ f: 170, f2: 90, dur: 0.13, vol: 0.2, at: i * 0.32 }); }
  chew() { for (let i = 0; i < 6; i++) this.burst({ f: rnd(500, 1300), dur: 0.08, vol: 0.18, at: i * 0.17, wet: 0.05 }); }
  grunt(k = 1) { this.tone({ f: rnd(135, 160), f2: 88, type: 'sawtooth', dur: 0.2, vol: 0.2 * k, lp: 850, wet: 0.2 }); this.burst({ f: 700, dur: 0.14, vol: 0.08 * k, wet: 0.1 }); }
  click() { this.burst({ f: 3200, dur: 0.015, vol: 0.22, wet: 0.05 }); this.burst({ f: 1500, dur: 0.02, vol: 0.18, at: 0.03, wet: 0.05 }); }
  pick() { this.burst({ f: 1200, dur: 0.05, vol: 0.12, wet: 0.1 }); this.metal({ f: 620, vol: 0.05, dur: 0.2, wet: 0.1 }); }
  beat(v) { this.tone({ f: 58, f2: 38, dur: 0.13, vol: v, wet: 0 }); this.tone({ f: 50, f2: 34, dur: 0.12, vol: v * 0.7, at: 0.21, wet: 0 }); }
  drip(pos) { this.tone({ f: rnd(900, 1500), f2: rnd(1700, 2500), dur: 0.05, vol: 0.09, pos, wet: 0.7 }); }
  // Continuous positional noise (steam, hum, buzzing). Returns {gain(v), move(p)}.
  loop({ kind, pos }) {
    if (!this.ok) return null;
    const c = this.ctx, g = c.createGain(); g.gain.value = 0; let src;
    const p = c.createPanner(); p.panningModel = 'equalpower'; p.refDistance = 1.6; p.rolloffFactor = 1.6; p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z;
    const nodes = [];
    if (kind === 'steam') { src = c.createBufferSource(); src.buffer = this.noise; src.loop = true; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2400; src.connect(f); f.connect(g); src.start(0, rnd(1)); nodes.push(src); } else if (kind === 'rumble') { src = c.createBufferSource(); src.buffer = this.brown; src.loop = true; src.playbackRate.value = 0.7; src.connect(g); src.start(); nodes.push(src); } else { const fr = kind === 'buzz' ? [590, 623] : [100, 200.4]; for (const f of fr) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = kind === 'buzz' ? 2600 : 420; o.connect(q); q.connect(g); o.start(); nodes.push(o); if (kind === 'buzz') { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = rnd(4, 9); lg.gain.value = 40; l.connect(lg); lg.connect(o.frequency); l.start(); nodes.push(l); } } }
    g.connect(p); p.connect(this.bus);
    const h = { gain: (v) => g.gain.setTargetAtTime(v, this.t, 0.08), move: (q) => { p.positionX.value = q.x; p.positionY.value = q.y; p.positionZ.value = q.z; }, stop: () => { nodes.forEach((n) => n.stop()); p.disconnect(); } };
    this.loops.push(h); return h;
  }
  stopLoops() { this.loops.forEach((l) => l.stop()); this.loops = []; }
  // Distant machinery, settling pipes, drips.
  update(dt, world, time) {
    if (!this.ok) return;
    for (const s of world.sounds) {
      if (s.type !== 'pump') { if (!s.loop) s.loop = this.loop({ kind: s.type, pos: s.pos }); s.loop?.gain(s.vol); continue; }
      s.next = s.next ?? time + rnd(2); if (time < s.next) continue;
      const T = 1 / s.rate; s.next = time + T;
      this.burst({ f: 95, dur: 0.24, vol: s.vol * 1.5, pos: s.pos, brown: true, type: 'lowpass', wet: 0.8, ref: 4, roll: 0.8 });
      this.metal({ f: 66, vol: s.vol * 0.22, dur: 0.4, pos: s.pos, bright: 0.35 });
      this.burst({ f: 480, dur: T * 0.35, a: T * 0.12, vol: s.vol * 0.13, pos: s.pos, at: T * 0.42, wet: 0.7, ref: 4 });
    }
    if (time > (this.next.bump ?? 5)) {
      this.next.bump = time + rnd(5, 17);
      const a = rnd(6.28), d = rnd(7, 18), pos = { x: this.lp.x + Math.cos(a) * d, y: this.lp.y + rnd(-1, 4), z: this.lp.z + Math.sin(a) * d }, k = Math.random();
      if (k < 0.5) { const n = 1 + Math.floor(rnd(4)), f = rnd(55, 150); for (let i = 0; i < n; i++) this.metal({ f: f * rnd(0.96, 1.04), vol: rnd(0.12, 0.4), dur: 2.2, pos, at: i * rnd(0.16, 0.42), wet: 1 }); } else if (k < 0.78) this.groan(pos, rnd(0.08, 0.2), rnd(45, 100), rnd(1.6, 3.4)); else { for (let i = 0; i < 12; i++) this.metal({ f: rnd(300, 340), vol: 0.05, dur: 0.3, pos, at: i * 0.07 + rnd(0.03), wet: 0.8 }); }
    }
    if (time > (this.next.drip ?? 1)) { this.next.drip = time + rnd(0.6, 4); const a = rnd(6.28), d = rnd(2, 9); this.drip({ x: this.lp.x + Math.cos(a) * d, y: this.lp.y - 1, z: this.lp.z + Math.sin(a) * d }); }
  }
}
