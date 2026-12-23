// Everything you hear is synthesised here with WebAudio. No samples.
// Phones have little time for audio, and running late is heard as crackle or silence. So: long sounds are
// worked out once into buffers, panning is done here instead of with PannerNodes, and only sounds near
// enough to hear exist at all.
import { rnd, clamp } from './util.js';

const QUIET = 0.004, VOICES = 40, LOOPS = 6;
// Loud sounds at the ear are held back: past 0.4 only a third of the rest gets through.
const tame = (v) => (v > 0.4 ? (0.4 + (v - 0.4) * 0.33) / v : 1);
// One-pole filters on plain arrays.
const low = (a, f, sr) => { const k = 1 - Math.exp((-6.283 * f) / sr); let y = 0; for (let i = 0; i < a.length; i++) a[i] = y += (a[i] - y) * k; return a; };
const high = (a, f, sr) => { const k = 1 - Math.exp((-6.283 * f) / sr); let y = 0; for (let i = 0; i < a.length; i++) { y += (a[i] - y) * k; a[i] -= y; } return a; };
const white = (n) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = Math.random() * 2 - 1; return a; };
const level = (a, r) => { let s = 0; for (const v of a) s += v * v; const k = r / Math.sqrt(s / a.length || 1); for (let i = 0; i < a.length; i++) a[i] *= k; return a; };
const mix = (a, b, k = 1) => { for (let i = 0; i < a.length; i++) a[i] += b[i] * k; return a; };
// Fold the last `m` samples over the start so the loop has no seam.
const seam = (a, m) => { const n = a.length - m, o = a.slice(0, n); for (let i = 0; i < m; i++) { const t = i / m; o[i] = a[i] * Math.sqrt(t) + a[n + i] * Math.sqrt(1 - t); } return o; };
const saw = (n, f, sr, wob = () => 0) => { const a = new Float32Array(n); let p = Math.random(); for (let i = 0; i < n; i++) { p += (f + wob(i / sr)) / sr; p -= Math.floor(p); a[i] = p * 2 - 1; } return a; };
const sine = (n, f, sr, v, lfo) => { const a = new Float32Array(n), w = (6.2832 * f) / sr, l = (6.2832 * lfo) / sr, q = Math.random() * 6; for (let i = 0; i < n; i++) a[i] = Math.sin(w * i) * v * (1 + 0.6 * Math.sin(l * i + q)); return a; };

export class Audio {
  constructor() { this.ok = false; this.muted = false; this.loops = []; this.next = {}; this.lp = { x: 0, y: 0, z: 0 }; this.f = { x: 0, z: -1 }; this.live = []; this.voices = 0; this.pt = 0; this.want = false; }
  // Must be called from a tap or click.
  start() {
    this.want = true; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older Safari */ }
    if (this.ctx) { this.wake(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = (this.ctx = new AC({ latencyHint: 0.1 }));
    this.out = c.createGain(); this.out.gain.value = 0; // Rounds off peaks that would crackle. It has no memory, so unlike a limiter it can never make the sound sink and swell.
    { const n = 2049, cv = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 2.5, a = Math.abs(x); cv[i] = a < 0.6 ? x : Math.sign(x) * (0.6 + 0.38 * Math.tanh((a - 0.6) / 0.38)); } const pre = c.createGain(), ws = c.createWaveShaper(); pre.gain.value = 0.4; ws.curve = cv; this.out.connect(pre); pre.connect(ws); ws.connect(c.destination); }
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -11; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.3; comp.connect(this.out);
    this.water = c.createBiquadFilter(); this.water.type = 'lowpass'; this.water.frequency.value = 18000; this.water.connect(comp);
    this.bus = c.createGain(); this.bus.gain.value = 2.8; this.bus.connect(this.water);
    // The building, tension and machines go round the limiter, so a bang cannot push them down and let them swell back.
    this.water2 = c.createBiquadFilter(); this.water2.type = 'lowpass'; this.water2.frequency.value = 18000; this.water2.connect(this.out); this.bed = c.createGain(); this.bed.gain.value = 4.2; this.bed.connect(this.water2);
    this.rev = c.createConvolver(); const rg = c.createGain(); rg.gain.value = 0.8; this.rev.connect(rg); rg.connect(this.bus);
    this.wake();
    c.onstatechange = () => { if (this.want && c.state !== 'running' && !document.hidden) this.wake(); };
    // The system can stop audio (a call, a locked screen). The next touch or key brings it back.
    for (const e of ['pointerdown', 'touchend', 'keydown']) addEventListener(e, () => { if (this.want && c.state !== 'running') this.wake(); }, { capture: true, passive: true });
  }
  // Work out the long sounds. Slow, so it runs behind the loading screen.
  bake() {
    if (!this.ctx || this.ok) return; const c = this.ctx, sr = c.sampleRate, buf = (...ch) => { const b = c.createBuffer(ch.length, ch[0].length, sr); ch.forEach((d, i) => b.getChannelData(i).set(d)); return b; };
    const ir = () => { const n = Math.floor(sr * 1.4), a = white(n); let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += (a[i] - l) * (0.65 - 0.55 * t); a[i] = l * (1 - t) ** 3; } return a; }; this.rev.buffer = buf(ir(), ir());
    const nl = sr * 2, m = Math.floor(sr * 0.25); this.noise = buf(white(nl)); this.brown = buf(seam(level(low(white(nl + m), 60, sr), 0.24), m));
    // struck metal at 100 Hz: inharmonic partials that die away, a bright and a dull one, three of each
    this.bars = [1, 0.4].map((br) => [0, 1, 2].map(() => { const n = Math.floor(sr * 2.4), a = new Float32Array(n); [1, 2.32, 3.1, 4.25, 6.63, 9.38].forEach((r, i) => { const w = (6.2832 * 100 * r * rnd(0.985, 1.015)) / sr, v = (0.5 * (i ? br : 1)) / (1 + i * 0.8), k = Math.exp((-9.2 * (1 + i * 0.55)) / (2.4 * sr)); let e = v; for (let j = 0; j < n; j++) { a[j] += Math.sin(w * j) * e * Math.min(1, j / 80); e *= k; } }); const m2 = Math.floor(sr * 0.012), z = high(white(m2), 900, sr); for (let j = 0; j < m2; j++) a[j] += z[j] * 0.5 * (1 - j / m2) ** 2; return buf(a); }));
    // one stroke of a pump: thud, clank, hiss
    const pn = Math.floor(sr * 0.95), pa = new Float32Array(pn), th = level(low(low(white(pn), 130, sr), 260, sr), 1), hs = level(high(low(white(pn), 900, sr), 350, sr), 1), cl = this.bars[1][0].getChannelData(0); for (let j = 0; j < pn; j++) { const q = j / sr; pa[j] = th[j] * 0.42 * Math.exp(-q * 16) * Math.min(1, q * 200) + cl[Math.floor(j * 0.66)] * 0.3 * Math.exp(-q * 9) + hs[j] * 0.07 * Math.max(0, 1 - Math.abs(q - 0.55) / 0.2) ** 2; } this.stroke = buf(pa);
    // the building: deep drone, air moving in the ducts and a faint electric whine, wide in stereo
    const N = sr * 11, M = sr, room = () => { const a = level(low(low(white(N + M), 150, sr), 220, sr), 0.055); for (const [f, v, l] of [[41, 0.035, 0.09], [61.7, 0.026, 0.05], [82.6, 0.02, 0.12], [123.5, 0.018, 0.07], [247, 0.007, 0.11]]) mix(a, sine(N + M, f * rnd(0.998, 1.002), sr, v, l)); const air = level(high(high(low(low(white(N + M), 900, sr), 1300, sr), 260, sr), 320, sr), 0.017), q = rnd(6); for (let i = 0; i < air.length; i++) a[i] += air[i] * (1 + 0.55 * Math.sin((0.35 * i) / sr + q) + 0.25 * Math.sin((1.13 * i) / sr)); return seam(a, M); };
    const play = (b, g) => { const n = c.createBufferSource(); n.buffer = b; n.loop = true; n.connect(g); n.start(); }; const amb = c.createGain(); amb.gain.value = 0.26; amb.connect(this.bed); play(buf(room(), room()), amb);
    // tension, raised by the game
    const T = sr * 7, tn = new Float32Array(T + M); for (const f of [58, 61.5, 116.5, 233.9, 466]) mix(tn, saw(T + M, f, sr), f > 300 ? 0.4 : 1); this.tense = c.createGain(); this.tense.gain.value = 0; this.tense.connect(this.bed); play(buf(seam(level(low(tn, 700, sr), 0.24), M)), this.tense);
    const L = sr * 3, S = Math.floor(sr * 0.3); this.beds = { steam: buf(high(white(L), 2000, sr)), rumble: buf(seam(mix(level(low(white(L + S), 70, sr), 0.24), level(high(low(white(L + S), 500, sr), 200, sr), 0.07)), S)), hum: buf(seam(level(low(mix(saw(L + S, 100, sr), saw(L + S, 200.4, sr)), 900, sr), 0.42), S)), buzz: buf(seam(level(low(mix(saw(L + S, 590, sr, (t) => 40 * Math.sin(t * 31)), saw(L + S, 623, sr, (t) => 40 * Math.sin(t * 47))), 2600, sr), 0.6), S)) };
    this.ok = true;
  }
  get gain() { return this.muted ? 0 : 0.95; }
  // Damaged ears: everything goes dull.
  muffle(k) { if (this.under || !this.water || Math.abs(k - (this.muf || 0)) < 0.03) return; this.muf = k; for (const w of [this.water, this.water2]) w.frequency.setTargetAtTime(18000 * Math.pow(0.026, k), this.t, 0.15); }
  fade(v, k = 0.04) { if (!this.out) return; const p = this.out.gain, t = this.t; const now = p.value; p.cancelScheduledValues(t); p.setValueAtTime(now, t); p.setTargetAtTime(v, t, k); }
  wake() { this.want = true; clearTimeout(this.slp); const c = this.ctx; if (!c) return; const go = () => this.want && this.fade(this.gain, 0.08); c.resume().then(go, () => {}); } // always ask: a context that is about to stop still says it is running
  // Fade before stopping: cutting a running sound dead is a loud click.
  sleep() { this.want = false; if (!this.ctx) return; this.fade(0, 0.03); clearTimeout(this.slp); this.slp = setTimeout(() => { if (!this.want) this.ctx.suspend(); }, 200); }
  mute(m) { this.muted = m; if (this.want) this.fade(this.gain); }
  get t() { return this.ctx.currentTime; }
  setTension(v) { if (this.ok && Math.abs(v - (this.tv || 0)) > 0.004) { this.tv = v; this.tense.gain.setTargetAtTime(v, this.t, 0.6); } }
  listener(p, f, under) {
    if (!this.ok) return; this.lp = p; this.f = f;
    if (under !== this.under) { this.muf = 0; this.under = under; for (const w of [this.water, this.water2]) w.frequency.setTargetAtTime(under ? 420 : 18000, this.t, 0.2); }
    const t = this.t; if (t < this.pt && this.pt - t < 1) return; this.pt = t + 0.07; // turn what is already sounding with the head
    this.live = this.live.filter((v) => v.end > t); for (const v of this.live) this.aim(v);
    const L = this.loops; for (const l of L) l.now = l.v * this.hear(l.pos, l.ref, l.roll).g; L.slice().sort((a, b) => b.now * (b.src ? 1.4 : 1) - a.now * (a.src ? 1.4 : 1)).forEach((l, i) => l.run(i < LOOPS && l.now > (l.src ? QUIET * 0.6 : QUIET)));
  }
  // Loudness and side of a place, from where the player stands and looks.
  hear(q, ref = 2, roll = 1.1) {
    const x = q.x - this.lp.x, y = q.y - this.lp.y, z = q.z - this.lp.z, d = Math.hypot(x, y, z), h = Math.hypot(this.f.x, this.f.z) || 1, k = 1 / Math.max(d, 0.8);
    return { d, g: ref / (ref + roll * Math.max(0, d - ref)), pan: clamp((x * -this.f.z + z * this.f.x) / h * k, -1, 1) * 0.85, back: clamp((-(x * this.f.x + z * this.f.z) / h) * k) };
  }
  aim(v) { const h = this.hear(v.pos, v.ref, v.roll), t = this.t; if (Math.abs(h.pan - v.pan) > 0.02) { v.pan = h.pan; v.p.pan?.setTargetAtTime(h.pan, t, 0.04); } const g = h.g * (1 - 0.25 * h.back) * v.k; if (Math.abs(g - v.g) > v.g * 0.05) { v.g = g; v.n.gain.setTargetAtTime(g, t, 0.05); } }
  side(pan) { const c = this.ctx; if (!c.createStereoPanner) return c.createGain(); const p = c.createStereoPanner(); p.pan.value = pan; return p; }
  // Where a sound goes: the bus and the echo, placed and muffled by walls if `pos` is given. Null when it would not be heard.
  dest(pos, wet = 0.35, vol = 1, dur = 1, o = {}) {
    if (this.voices > VOICES && (vol < 0.25 || this.voices > VOICES * 1.6)) return null; const c = this.ctx, g = c.createGain(); let end = g, k = tame(vol); g.gain.value = k;
    if (pos) {
      const h = this.hear(pos, o.ref, o.roll); if (h.g * vol < QUIET) return null; k = tame(h.g * vol); g.gain.value = h.g * (1 - 0.25 * h.back) * k; const p = this.side(h.pan);
      const wall = this.blocked?.(pos); if (wall || (o.near && h.back > 0.3)) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = wall ? o.muff || 1100 : 3200; g.connect(f); f.connect(p); } else g.connect(p);
      end = p; if (dur > 0.4 || o.near) this.live.push({ pos, ref: o.ref, roll: o.roll, p, n: g, k, g: g.gain.value, pan: h.pan, end: this.t + dur + 0.2 });
    }
    end.connect(this.bus); g.off = [g, end]; if (wet > 0.02) { const s = c.createGain(); s.gain.value = wet; end.connect(s); s.connect(this.rev); g.off.push(s); }
    return g;
  }
  // Count a voice and take its nodes apart the moment it ends.
  voice(src, last, d) { this.voices++; src.onended = () => { this.voices--; src.disconnect(); last.disconnect(); for (const n of d.off) n.disconnect(); }; }
  env(vol, t, a, dur) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur); return g; }
  burst({ f = 1000, q = 1, type = 'bandpass', dur = 0.1, vol = 0.3, pos, at = 0, a = 0.002, wet = 0.3, sweep = 1, brown, near, ref, roll, muff } = {}) {
    if (!this.ok) return; const d = this.dest(pos, wet, vol, at + a + dur, { near, ref, roll, muff }); if (!d) return;
    const c = this.ctx, t = this.t + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = this.env(vol, t, a, dur); s.buffer = brown ? this.brown : this.noise;
    b.type = type; b.Q.value = q; if (sweep === 1) b.frequency.value = f; else { b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(20, f * sweep), t + dur); }
    s.connect(b); b.connect(g); g.connect(d); s.loop = true; s.start(t, rnd(1.5)); s.stop(t + dur + a + 0.05); this.voice(s, g, d);
  }
  tone({ f = 200, f2, type = 'sine', dur = 0.3, vol = 0.2, pos, at = 0, a = 0.004, wet = 0.3, lp } = {}) {
    if (!this.ok) return; const d = this.dest(pos, wet, vol, at + a + dur); if (!d) return;
    const c = this.ctx, t = this.t + at, o = c.createOscillator(), g = this.env(vol, t, a, dur); o.type = type;
    if (f2) { o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur); } else o.frequency.value = f;
    let n = o; if (lp) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = lp; o.connect(q); n = q; }
    n.connect(g); g.connect(d); o.start(t); o.stop(t + a + dur + 0.05); this.voice(o, g, d);
  }
  // Struck metal, from the bars worked out at the start.
  metal({ f = 180, vol = 0.3, dur = 1.2, pos, at = 0, wet = 0.6, bright = 1, damp = 1 } = {}) {
    if (!this.ok) return; const d = this.dest(pos, wet, vol, at + dur); if (!d) return;
    const t = this.t + at, s = this.ctx.createBufferSource(), g = this.env(vol, t, 0.002, dur * damp * 1.15); s.buffer = this.bars[bright < 0.7 ? 1 : 0][Math.floor(Math.random() * 3)]; s.playbackRate.value = f / 100;
    s.connect(g); g.connect(d); s.start(t); s.stop(t + dur * damp * 1.15 + 0.05); this.voice(s, g, d);
  }
  groan(pos, vol = 0.18, f = 70, dur = 2.4) {
    if (!this.ok) return; const d = this.dest(pos, 0.9, vol, dur); if (!d) return;
    const c = this.ctx, t = this.t, o = c.createOscillator(), g = c.createGain(), b = c.createBiquadFilter(); o.type = 'sawtooth'; b.type = 'bandpass'; b.Q.value = 5;
    o.frequency.setValueAtTime(f, t); b.frequency.setValueAtTime(f * 5, t);
    for (let i = 1; i <= 7; i++) { o.frequency.linearRampToValueAtTime(f * rnd(0.8, 1.35), t + (dur * i) / 7); b.frequency.linearRampToValueAtTime(f * rnd(3, 9), t + (dur * i) / 7); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 2.4, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(b); b.connect(g); g.connect(d); o.start(t); o.stop(t + dur + 0.1); this.voice(o, g, d);
  }
  // ---- named effects ----
  step(s, k = 1) {
    if (!this.ok) return; const v = 0.2 * k;
    if (s === 'metal') { this.metal({ f: rnd(95, 150), vol: v * 0.9, dur: 0.35, wet: 0.4, bright: 0.5 }); this.burst({ f: 420, dur: 0.06, vol: v, q: 0.8 }); } else if (s === 'wood') { this.tone({ f: rnd(85, 120), f2: 60, dur: 0.12, vol: v * 1.6 }); this.burst({ f: 700, dur: 0.05, vol: v * 0.7 }); if (Math.random() < 0.15) this.creak(undefined, 0.05); } else if (s === 'smooth') { this.burst({ f: rnd(150, 210), dur: 0.06, vol: v * 0.62, q: 0.6, wet: 0.1 }); this.burst({ f: rnd(900, 1500), dur: 0.035, vol: v * 0.13, at: 0.015, wet: 0.05 }); } else if (s === 'water') { this.burst({ f: 900, dur: 0.18, vol: v * 1.7, q: 0.5, sweep: 0.5 }); this.burst({ f: 2600, dur: 0.12, vol: v * 0.7, at: 0.05 }); } else { this.burst({ f: rnd(240, 340), dur: 0.07, vol: v * 1.6, q: 0.7 }); this.burst({ f: rnd(2200, 3400), dur: 0.05, vol: v * 0.45, at: 0.02 }); }
  }
  creak(pos, vol = 0.12) { if (!this.ok) return; const f = rnd(180, 420); for (let i = 0; i < 9; i++) this.tone({ f: f * rnd(0.9, 1.15), type: 'sawtooth', dur: 0.05, vol: vol * rnd(0.4, 1), at: i * rnd(0.03, 0.06), pos, lp: 1500 }); }
  glass(vol = 0.2, pos) { for (let i = 0; i < 6; i++) this.tone({ f: rnd(2600, 7000), dur: rnd(0.05, 0.2), vol: vol * rnd(0.2, 0.6), at: i * rnd(0.01, 0.04), pos }); this.burst({ f: 5200, dur: 0.12, vol, pos, q: 0.6 }); }
  hit(mat, pos, full) {
    if (full) { this.burst({ f: 150, dur: 0.16, vol: 0.7, pos, brown: true, type: 'lowpass' }); this.metal({ f: 74, vol: 0.22, dur: 0.22, pos, bright: 0.25 }); return; }
    if (mat === 'pipe' || mat === 'tank') this.metal({ f: mat === 'tank' ? rnd(62, 84) : rnd(120, 170), vol: 0.42, dur: 2.1, pos, wet: 0.9 }); else if (mat === 'metal') this.metal({ f: rnd(210, 300), vol: 0.32, dur: 0.9, pos }); else if (mat === 'duct') { this.metal({ f: rnd(90, 130), vol: 0.3, dur: 0.5, pos, bright: 0.6 }); this.burst({ f: 260, dur: 0.12, vol: 0.4, pos }); } else if (mat === 'wood') { this.tone({ f: 140, f2: 80, dur: 0.12, vol: 0.4, pos }); this.burst({ f: 900, dur: 0.05, vol: 0.25, pos }); } else { this.burst({ f: 180, dur: 0.09, vol: 0.5, pos, type: 'lowpass' }); this.burst({ f: 2400, dur: 0.04, vol: 0.08, pos }); }
  }
  zap(pos, v = 0.35) { for (let i = 0; i < 7; i++) this.burst({ f: rnd(2500, 7000), dur: 0.03, vol: v * rnd(0.3, 1), at: i * rnd(0.012, 0.04), pos, q: 0.7 }); this.tone({ f: 100, type: 'sawtooth', dur: 0.22, vol: v * 0.4, pos, lp: 2000 }); }
  splash(k = 1) { this.burst({ f: 700, dur: 0.6 * k, vol: 0.5 * k, q: 0.4, sweep: 0.4, wet: 0.6 }); this.burst({ f: 3000, dur: 0.4, vol: 0.16 * k, at: 0.08 }); }
  squeak(pos, v = 0.1, k = 1) { const n = 1 + ((Math.random() * 3) | 0); for (let i = 0; i < n; i++) { const f = rnd(2700, 4100) * k; this.tone({ f, f2: f * rnd(1.15, 1.5), dur: rnd(0.05, 0.1), vol: v, at: i * rnd(0.09, 0.14), pos, wet: 0.2 }); this.tone({ f: f * 2.02, f2: f * 2.6, dur: 0.05, vol: v * 0.25, at: i * 0.11, pos }); } }
  geiger(rate, dt) {
    if (!this.ok) return; const c = this.ctx; if (!this.tick) { this.tick = [0, 1, 2, 3].map((k) => { const b = c.createBuffer(1, 700, c.sampleRate), d = b.getChannelData(0), f = (2100 + k * 260) * 6.283 / c.sampleRate; for (let i = 0; i < 700; i++) { const t = i / c.sampleRate; d[i] = i < 5 ? (i & 1 ? -1 : 1) : (Math.sin(i * f) * 0.5 + Math.sin(i * f * 2.31) * 0.34) * Math.exp(-t * 1500) + (Math.random() * 2 - 1) * 0.5 * Math.exp(-t * 2600); } return b; }); this.nextTick = 0; }
    if (!(this.nextTick > this.t)) this.nextTick = this.t; const end = this.t + Math.max(0.05, dt * 1.5); let n = 0; this.nextTick -= Math.log(1 - Math.random()) / rate;
    while (this.nextTick < end && n++ < 14) { const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.tick[(Math.random() * 4) | 0]; s.playbackRate.value = rnd(0.94, 1.06); g.gain.value = rnd(0.15, 0.24); s.connect(g); g.connect(this.bus); s.start(this.nextTick); s.onended = () => { s.disconnect(); g.disconnect(); }; this.nextTick -= Math.log(1 - Math.random()) / rate; }
  }
  scratch(pos) { let t = 0; for (let i = 0; i < 11; i++) { const d = rnd(0.09, 0.22); this.burst({ f: rnd(2300, 3900), q: 3, dur: d, a: d * 0.4, vol: rnd(0.75, 1.15), at: t, pos, sweep: rnd(0.7, 1.3), wet: 0.35, near: true, ref: 1.6, roll: 1.25, muff: 1700 }); t += d + rnd(0.04, 0.3); } }
  scream(pos, v = 0.5) { v *= 1.7; for (const f of [410, 433, 618, 871]) { this.tone({ f, f2: f * rnd(1.4, 1.9), type: 'sawtooth', dur: 1.3, a: 0.05, vol: v * 0.22, pos, wet: 0.9, lp: 3800 }); } this.burst({ f: 1500, dur: 1.2, vol: v, q: 1.4, sweep: 1.8, pos, wet: 0.8, a: 0.05 }); this.tone({ f: 46, dur: 1.6, vol: v, pos }); }
  whisper(pos) { let t = 0; for (let i = 0; i < 8; i++) { const d = rnd(0.08, 0.26); this.burst({ f: rnd(1400, 3800), q: 5, dur: d, a: d * 0.5, vol: 0.1, at: t, pos, near: true, wet: 0.5 }); t += d * rnd(0.8, 1.6); } }
  swallow() { for (let i = 0; i < 3; i++) this.tone({ f: 170, f2: 90, dur: 0.13, vol: 0.2, at: i * 0.32 }); }
  chew() { for (let i = 0; i < 6; i++) this.burst({ f: rnd(500, 1300), dur: 0.08, vol: 0.18, at: i * 0.17, wet: 0.05 }); }
  grunt(k = 1) { this.tone({ f: rnd(135, 160), f2: 88, type: 'sawtooth', dur: 0.2, vol: 0.2 * k, lp: 850, wet: 0.2 }); this.burst({ f: 700, dur: 0.14, vol: 0.08 * k, wet: 0.1 }); }
  click() { this.burst({ f: 3200, dur: 0.015, vol: 0.22, wet: 0.05 }); this.burst({ f: 1500, dur: 0.02, vol: 0.18, at: 0.03, wet: 0.05 }); }
  pick() { this.burst({ f: 1200, dur: 0.05, vol: 0.12, wet: 0.1 }); this.metal({ f: 620, vol: 0.05, dur: 0.2, wet: 0.1 }); }
  beat(v) { this.burst({ f: 300, dur: 0.05, vol: v * 2.4, type: 'lowpass', wet: 0 }); this.burst({ f: 240, dur: 0.045, vol: v * 1.7, type: 'lowpass', at: 0.21, wet: 0 }); this.tone({ f: 58, f2: 38, dur: 0.13, vol: v, wet: 0 }); this.tone({ f: 50, f2: 34, dur: 0.12, vol: v * 0.7, at: 0.21, wet: 0 }); }
  drip(pos) { this.tone({ f: rnd(900, 1500), f2: rnd(1700, 2500), dur: 0.05, vol: 0.18, pos, wet: 0.7 }); }
  // Continuous sound at a place (steam, hum, buzzing). It only plays while it is among the loudest near the player.
  loop({ kind, pos }) {
    if (!this.ok) return null;
    const h = { pos, v: 0, now: 0, ref: 1.6, roll: 1.6, src: null, gain: (v) => { h.v = v; }, move: (q) => { h.pos = q; },
      run: (on) => {
        const c = this.ctx, t = this.t;
        if (on && !h.src) { const e = this.hear(h.pos, h.ref, h.roll); h.src = c.createBufferSource(); h.src.buffer = this.beds[kind] || this.beds.hum; h.src.loop = true; h.g = c.createGain(); h.g.gain.value = 0; h.lv = 0; h.lpan = e.pan; h.p = this.side(e.pan); h.src.connect(h.g); h.g.connect(h.p); h.p.connect(this.bed); h.src.start(t, rnd(1)); }
        if (on) { const e = this.hear(h.pos, h.ref, h.roll); const v = h.v * e.g * 0.6; if (Math.abs(v - h.lv) > h.lv * 0.03 || (v === 0 && h.lv)) { h.lv = v; h.g.gain.setTargetAtTime(v, t, 0.12); } if (Math.abs(e.pan - h.lpan) > 0.02) { h.lpan = e.pan; h.p.pan?.setTargetAtTime(e.pan, t, 0.08); } } else if (h.src) h.stop();
      },
      stop: () => { if (!h.src) return; const { src, g, p } = h, t = this.t; h.src = null; g.gain.setTargetAtTime(0, t, 0.05); src.onended = () => { src.disconnect(); p.disconnect(); }; src.stop(t + 0.35); } };
    this.loops.push(h); return h;
  }
  // End of a round: silence its machines and let the next round's clock start from zero.
  stopLoops() { this.loops.forEach((l) => l.stop()); this.loops = []; this.live = []; this.next = {}; }
  // Distant machinery, settling pipes, drips.
  update(dt, world, time) {
    if (!this.ok) return;
    // A phone can stop the sound without saying so. Ask for it back instead of staying silent until the next touch.
    this.watch = (this.watch || 0) + dt; if (this.watch > 1) { this.watch = 0; if (this.want && (this.ctx.state !== 'running' || this.ctx.currentTime === this.seen)) this.wake(); this.seen = this.ctx.currentTime; }
    for (const s of world.sounds) {
      if (s.type !== 'pump') { if (!s.loop) s.loop = this.loop({ kind: s.type, pos: s.pos }); s.loop.gain(s.vol); continue; }
      s.next = s.next ?? time + rnd(2); if (time < s.next) continue;
      const T = 1 / s.rate, far = this.hear(s.pos, 4, 0.8).g; s.next = time + T; if (far < 0.16) continue; // about 30 m
      const d = this.dest(s.pos, 0.45, s.vol, T, { ref: 4, roll: 0.8 }); if (!d) continue;
      const n = this.ctx.createBufferSource(), g = this.ctx.createGain(); n.buffer = this.stroke; n.playbackRate.value = clamp(s.rate, 0.75, 1.25) * rnd(0.98, 1.02); g.gain.value = s.vol * 2; n.connect(g); g.connect(d); n.start(); this.voice(n, g, d);
    }
    if (time > (this.next.bump ?? 5)) {
      this.next.bump = time + rnd(5, 17);
      const a = rnd(6.28), d = rnd(7, 18), pos = { x: this.lp.x + Math.cos(a) * d, y: this.lp.y + rnd(-1, 4), z: this.lp.z + Math.sin(a) * d }, k = Math.random();
      if (k < 0.5) { const n = 1 + Math.floor(rnd(4)), f = rnd(55, 150); for (let i = 0; i < n; i++) this.metal({ f: f * rnd(0.96, 1.04), vol: rnd(0.3, 0.8), dur: 2.2, pos, at: i * rnd(0.16, 0.42), wet: 1 }); } else if (k < 0.78) this.groan(pos, rnd(0.18, 0.4), rnd(45, 100), rnd(1.6, 3.4)); else { for (let i = 0; i < 9; i++) this.metal({ f: rnd(300, 340), vol: 0.09, dur: 0.3, pos, at: i * 0.07 + rnd(0.03), wet: 0.8 }); }
    }
    if (time > (this.next.drip ?? 1)) { this.next.drip = time + rnd(0.6, 4); const a = rnd(6.28), d = rnd(2, 9); this.drip({ x: this.lp.x + Math.cos(a) * d, y: this.lp.y - 1, z: this.lp.z + Math.sin(a) * d }); }
  }
}
