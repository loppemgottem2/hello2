// What gets on your face: web, filth, dust, blinking, the glass of a mask. All of it is one 2D canvas over the picture.
import { clamp, damp, rnd } from './util.js';

const W = 960, H = 540, TAU = 6.283;
const sheet = (w = W, h = H) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// A thread held too close to the eye to focus on: a wide faint smear, a narrower one, and a thin core.
function thread(c, pts, k = 1) {
  const path = () => { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); c.lineTo(pts.at(-1)[0], pts.at(-1)[1]); c.stroke(); };
  c.save(); c.translate(1.5, 2.5); c.strokeStyle = `rgba(8,8,6,${0.07 * k})`; c.lineWidth = 5; path(); c.restore(); c.strokeStyle = `rgba(122,120,108,${0.03 * k})`; c.lineWidth = 9; path(); c.strokeStyle = `rgba(140,140,130,${0.055 * k})`; c.lineWidth = 3.6; path(); c.strokeStyle = `rgba(176,176,166,${0.17 * k})`; c.lineWidth = 1.1; path();
}
const sagged = (a, b, s, n = 5) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [a[0] + (b[0] - a[0]) * t + rnd(-2, 2), a[1] + (b[1] - a[1]) * t + Math.sin(t * 3.1416) * s + rnd(-2, 2)]; });

export class Face {
  constructor(cv) { this.cv = cv; cv.width = W; cv.height = H; this.c = cv.getContext('2d'); this.reset(); }
  reset() { this.webs = []; this.grime = null; this.gc = null; this.runs = []; this.dirt = 0; this.dust = []; this.blink = 0; this.lid = 0; this.mask = 0; this.fog = 0; this.on = false; this.cv.hidden = true; this.wipeT = 0; this.wet = []; }
  // ---- web
  web(single = false) {
    const n = single ? 1 : 7 + ((Math.random() * 3) | 0); for (let i = 0; i < n; i++) this.webs.push(this.clump(single, i / n)); this.webs.length = Math.min(this.webs.length, 14); this.on = true; this.cv.hidden = false;
  }
  clump(single, f) {
    const s = sheet(), c = s.getContext('2d'); c.lineCap = 'round';
    if (single) { const m = 1 + ((Math.random() * 3) | 0), y = rnd(60, 420); for (let i = 0; i < m; i++) thread(c, sagged([-20, y + rnd(-90, 90)], [W + 20, y + rnd(-160, 160)], rnd(-50, 90), 8), 1.5); return { s, x: W / 2, y, t: 0 }; }
    // strands gathered at one knot, spreading out across the view, with torn cross threads between them
    const edge = Math.random() < 0.6, kx = edge ? (Math.random() < 0.5 ? rnd(-140, 60) : W - rnd(-140, 60)) : W * (0.08 + f * 0.86) + rnd(-60, 60), ky = edge ? rnd(-80, H + 80) : rnd(0.1, 0.9) * H, a0 = rnd(TAU), m = 8 + ((Math.random() * 6) | 0), R = [];
    for (let i = 0; i < m; i++) { const a = (edge ? Math.atan2(H / 2 - ky, W / 2 - kx) - 1.1 : a0) + (i / m) * (edge ? 2.2 : rnd(2.6, 4.4)) + rnd(-0.16, 0.16), l = edge ? rnd(420, 900) : rnd(200, 480); R.push([kx + Math.cos(a) * l, ky + Math.sin(a) * l * 0.8, rnd(-90, 150)]); }
    for (let i = 0; i + 1 < m; i++) { if (Math.random() < 0.75) { c.fillStyle = `rgba(120,120,110,${rnd(0.012, 0.04)})`; c.beginPath(); c.moveTo(kx, ky); c.lineTo(R[i][0], R[i][1]); c.quadraticCurveTo((R[i][0] + R[i + 1][0]) / 2 + rnd(-40, 40), (R[i][1] + R[i + 1][1]) / 2 + rnd(-40, 40), R[i + 1][0], R[i + 1][1]); c.fill(); }
      for (let j = 1; j < 9; j++) if (Math.random() < 0.62) { const u = j / 9 + rnd(-0.04, 0.04), v = u + rnd(-0.07, 0.07); thread(c, sagged([kx + (R[i][0] - kx) * u, ky + (R[i][1] - ky) * u], [kx + (R[i + 1][0] - kx) * v, ky + (R[i + 1][1] - ky) * v], rnd(2, 26), 3), 0.55); } }
    for (const r of R) thread(c, sagged([kx, ky], r, r[2], 6), rnd(0.7, 1.2)); for (let i = 0; i < 9; i++) { const x = kx + rnd(-170, 170), y = ky + rnd(-120, 120); c.fillStyle = `rgba(40,34,24,${rnd(0.12, 0.35)})`; c.beginPath(); c.ellipse(x, y, rnd(1, 4), rnd(1, 2.4), rnd(TAU), 0, TAU); c.fill(); }
    return { s, x: kx, y: ky, t: 0 };
  }
  // One pull rips one clump away; it stretches, lets go and is gone. It never just fades.
  tear() { const l = this.webs.filter((w) => !w.go); if (!l.length) return false; const w = l[(Math.random() * l.length) | 0], a = rnd(-0.6, 0.6) + (Math.random() < 0.5 ? 0 : Math.PI); w.go = { vx: Math.cos(a) * rnd(500, 900), vy: rnd(120, 420), r: rnd(-1.6, 1.6) }; return true; }
  get webbed() { return this.webs.some((w) => !w.go); }
  // ---- filth that runs down the view
  pour(k = 1, col = [33, 24, 12]) {
    if (!this.grime) { this.grime = sheet(); this.gc = this.grime.getContext('2d'); } this.on = true; this.dirt = clamp(this.dirt + 0.6 * k, 0, 1.8); const n = Math.round(17 * k);
    for (let i = 0; i < n; i++) { const x = rnd(0, W), y = rnd(-60, H * 0.45), r = rnd(14, 74); this.splat(x, y, r, col); this.runs.push({ x, y: y + r * 0.4, r: rnd(4, 11), v: rnd(20, 120), col, w: rnd(TAU), l: rnd(160, 620) }); } if (this.runs.length > 90) this.runs.splice(0, this.runs.length - 90);
  }
  splat(x, y, r, col) { const c = this.gc; for (let i = 0; i < 7; i++) { const a = rnd(TAU), d = r * rnd(0, 0.8), q = r * rnd(0.3, 0.75), g = c.createRadialGradient(x + Math.cos(a) * d, y + Math.sin(a) * d, 0, x + Math.cos(a) * d, y + Math.sin(a) * d, q); g.addColorStop(0, `rgba(${col[0] * 0.5},${col[1] * 0.5},${col[2] * 0.5},.86)`); g.addColorStop(0.75, `rgba(${col},.74)`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, q, 0, TAU); c.fill(); } for (let i = 0; i < 4; i++) { c.fillStyle = `rgba(${col[0] * 0.35},${col[1] * 0.33},${col[2] * 0.3},.7)`; c.beginPath(); c.arc(x + rnd(-r, r) * 1.3, y + rnd(-r, r) * 1.3, rnd(0.6, 3), 0, TAU); c.fill(); } }
  get filthy() { return this.dirt > 0.05; }
  // A hand dragged across the eyes: most of it goes, some of it smears.
  wipe() { if (!this.gc) return; const c = this.gc, y = rnd(0.2, 0.75) * H, s = Math.random() < 0.5 ? 1 : -1; c.save(); c.globalCompositeOperation = 'destination-out'; for (let j = 0; j < 4; j++) { c.strokeStyle = `rgba(0,0,0,${0.5 + j * 0.12})`; c.lineWidth = 190 - j * 40; c.lineCap = 'round'; c.beginPath(); c.moveTo(s > 0 ? -60 : W + 60, y + rnd(-60, 0)); c.quadraticCurveTo(W / 2, y + rnd(20, 120), s > 0 ? W + 60 : -60, y + rnd(-90, 60)); c.stroke(); } c.restore(); c.lineWidth = 2; for (let j = 0; j < 14; j++) { c.strokeStyle = 'rgba(48,36,16,.16)'; const q = y + rnd(-90, 110); c.beginPath(); c.moveTo(-10, q - 30); c.quadraticCurveTo(W / 2, q + 60, W + 10, q - 20); c.stroke(); } this.runs = this.runs.filter((r) => Math.abs(r.y - y) > 110); this.dirt = Math.max(0, this.dirt - 0.34); if (this.dirt < 0.06) { c.clearRect(0, 0, W, H); this.runs = []; this.dirt = 0; } }
  // ---- grit in the eye; only water shifts it
  grit(n = 3) { this.on = true; for (let i = 0; i < n && this.dust.length < 9; i++) { const r = rnd(34, 120), p = Array.from({ length: 11 }, (_, k) => { const a = (k / 11) * TAU, q = r * rnd(0.55, 1.1); return [Math.cos(a) * q * 1.3, Math.sin(a) * q]; }); this.dust.push({ x: rnd(0.12, 0.88) * W, y: rnd(0.12, 0.88) * H, p, r, a: rnd(0.4, 0.75), w: rnd(TAU) }); } }
  rinse() { this.dust.length = 0; this.runs = []; this.dirt = 0; this.gc?.clearRect(0, 0, W, H); for (let i = 0; i < 26; i++) this.wet.push({ x: rnd(0, W), y: rnd(-40, H * 0.8), r: rnd(4, 15), v: rnd(0, 40), t: rnd(2, 6) }); this.on = true; }
  shard() { this.blink = 30; this.on = true; }
  draw() {
    const c = this.c; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); if (this.grime && this.dirt > 0) c.drawImage(this.grime, 0, 0);
    for (const q of this.wet) { const g = c.createRadialGradient(q.x - q.r * 0.3, q.y + q.r * 0.35, 0, q.x, q.y, q.r); g.addColorStop(0, 'rgba(190,200,196,.2)'); g.addColorStop(0.7, 'rgba(70,80,80,.1)'); g.addColorStop(1, 'rgba(10,14,14,.32)'); c.fillStyle = g; c.beginPath(); c.ellipse(q.x, q.y, q.r * 0.8, q.r * 1.15, 0, 0, TAU); c.fill(); }
    for (const w of this.webs) { const g = w.go; c.save(); if (g) { const k = w.t; c.translate(w.x + g.vx * k * k * 2.2, w.y + g.vy * k * k * 2.6); c.rotate(g.r * k); c.scale(1 + k * 0.9, Math.max(0.05, 1 - k * 0.75)); c.translate(-w.x, -w.y); } c.drawImage(w.s, 0, 0); c.restore(); }
    for (const d of this.dust) { const x = d.x + Math.sin(this.time * 0.7 + d.w) * 12, y = d.y + Math.cos(this.time * 0.5 + d.w) * 9; d.p.forEach(([px, py], i) => { const q = d.r * (0.45 + ((i * 7) % 5) * 0.09), g = c.createRadialGradient(x + px * 0.55, y + py * 0.55, 0, x + px * 0.55, y + py * 0.55, q); g.addColorStop(0, `rgba(16,11,7,${0.34 + d.a * 0.3})`); g.addColorStop(0.55, `rgba(22,16,10,${0.2 + d.a * 0.2})`); g.addColorStop(1, 'rgba(26,18,11,0)'); c.fillStyle = g; c.fillRect(x + px * 0.55 - q, y + py * 0.55 - q, q * 2, q * 2); }); }
    if (this.dust.length) { const g = c.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, W * 0.62); g.addColorStop(0, 'rgba(40,10,6,0)'); g.addColorStop(1, 'rgba(60,14,8,.4)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    if (this.lid > 0.01) { const g = c.createLinearGradient(W * 0.44, 0, W * 0.62, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${this.lid})`); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    if (this.mask) this.drawMask(c);
  }
  // Looking out through the eyepieces of a respirator.
  drawMask(c) {
    if (!this.maskS) { const s = (this.maskS = sheet()), g = s.getContext('2d'); g.fillStyle = '#070706'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'destination-out'; for (const [w, a] of [[34, 0.25], [18, 0.5], [0, 1]]) { g.fillStyle = `rgba(0,0,0,${a})`; g.beginPath(); const e = 26 - w; g.moveTo(W * 0.5, H * 0.13 - e); g.bezierCurveTo(W * 0.8, H * 0.0 - e, W * 0.99 + e, H * 0.1, W * 0.965 + e, H * 0.52); g.bezierCurveTo(W * 0.94 + e, H * 0.94 + e, W * 0.66, H * 1.0 + e, W * 0.565, H * 0.83 + e); g.quadraticCurveTo(W * 0.5, H * 0.74 + e, W * 0.435, H * 0.83 + e); g.bezierCurveTo(W * 0.34, H * 1.0 + e, W * 0.06 - e, H * 0.94 + e, W * 0.035 - e, H * 0.52); g.bezierCurveTo(W * 0.01 - e, H * 0.1, W * 0.2, 0 - e, W * 0.5, H * 0.13 - e); g.fill(); }
      g.globalCompositeOperation = 'source-over'; for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(200,205,190,${rnd(0.02, 0.09)})`; g.lineWidth = rnd(0.4, 1.2); const x = rnd(90, W - 90), y = rnd(60, H - 90), a = rnd(TAU), l = rnd(8, 90); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.5); g.stroke(); } for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(30,26,18,${rnd(0.08, 0.3)})`; g.beginPath(); g.arc(rnd(60, W - 60), rnd(40, H - 60), rnd(0.8, 5), 0, TAU); g.fill(); } const q = g.createLinearGradient(0, 0, W, H); q.addColorStop(0.3, 'rgba(210,220,205,0)'); q.addColorStop(0.36, 'rgba(210,220,205,.05)'); q.addColorStop(0.42, 'rgba(210,220,205,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H); }
    if (this.fog > 0.02) { const g = c.createRadialGradient(W / 2, H * 1.02, 20, W / 2, H * 1.02, H * 0.75); g.addColorStop(0, `rgba(150,158,150,${this.fog * 0.5})`); g.addColorStop(1, 'rgba(150,158,150,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); } c.drawImage(this.maskS, 0, 0);
  }
  update(dt, time, breath = 0) {
    this.time = time; if (!this.on && !this.mask) return; if (this.mask) this.fog = damp(this.fog, breath, 2, dt);
    for (const w of this.webs) if (w.go) w.t += dt * 1.7; this.webs = this.webs.filter((w) => w.t < 1);
    for (const q of this.wet) { q.t -= dt; q.v += 160 * dt * (q.r / 12); q.y += q.v * dt; } this.wet = this.wet.filter((q) => q.t > 0 && q.y < H + 30);
    if (this.gc && this.dirt > 0) { const c = this.gc; for (const r of this.runs) { const s = Math.min(r.v * dt * (0.6 + 0.6 * Math.sin(time * 2 + r.w)), r.l); if (s <= 0) continue; r.l -= s; const x1 = r.x + Math.sin(r.y * 0.03 + r.w) * 0.8; c.strokeStyle = `rgba(${r.col},.6)`; c.lineWidth = r.r * 1.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(r.x, r.y); r.y += s; r.x = x1; c.lineTo(r.x, r.y); c.stroke(); c.strokeStyle = `rgba(${r.col[0] * 0.4},${r.col[1] * 0.4},${r.col[2] * 0.4},.35)`; c.lineWidth = r.r * 0.6; c.stroke(); } this.runs = this.runs.filter((r) => r.y < H + 20 && r.l > 0.5); this.ft = (this.ft || 0) + dt; if (this.ft > 0.4) { this.ft = 0; c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = 'rgba(0,0,0,.016)'; c.fillRect(0, 0, W, H); c.restore(); this.dirt = Math.max(0, this.dirt - 0.005); if (!this.dirt) c.clearRect(0, 0, W, H); } }
    if (this.blink > 0) { this.bt = (this.bt || 0) + dt * 2.6; if (this.bt >= 1) { this.bt = 0; this.blink--; } const t = this.bt; this.lid = this.blink ? clamp(t < 0.35 ? t / 0.35 : t < 0.55 ? 1 : 1 - (t - 0.55) / 0.35) : 0; }
    const busy = this.webs.length || this.dirt > 0 || this.dust.length || this.blink || this.lid > 0.01 || this.mask || this.wet.length; this.cv.hidden = !busy; this.on = !!busy; if (busy) this.draw();
  }
}
