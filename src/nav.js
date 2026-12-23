// Finding a way on foot: through doorways, round furniture, up the stairs. Never through a wall.
import * as THREE from 'three';
const S = 0.5;
export class Nav {
  constructor(w) { this.w = w; this.c = new Map(); }
  reset() { this.c.clear(); } // the building changed shape
  // Out of the walls, but not out of doors: those can be opened.
  push(p, y) { const w = this.w, off = []; for (const c of w.near(p.x, p.z, 0.45)) if (c.door && c.on !== false && !c.door.drown && !c.door.secretly) { c.on = false; off.push(c); if (c.door.boards) { c.door.boards.c.on = false; off.push(c.door.boards.c); } } w.resolve(p, 0.275, y + 0.47, y + 1.5); w.resolve(p, 0.275, y + 0.47, y + 1.5); off.forEach((c) => (c.on = true)); return p; }
  // Which neighbours can really be walked to from here.
  near(c) { if (c.nb) return c.nb; const l = []; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const s = this.spot(c.i + u, c.j + v, c.y + 0.05); if (!s || s.y - c.y > 0.6 || c.y - s.y > 1.4) continue; let ok = true; for (const k of u && v ? [0.25, 0.5, 0.75] : [0.5]) { const x = c.x + (s.x - c.x) * k, z = c.z + (s.z - c.z) * k, p = this.push({ x, z }, Math.max(c.y, s.y)); if (Math.hypot(p.x - x, p.z - z) > 0.05) { ok = false; break; } } if (ok) l.push(s); } return (c.nb = l); }
  // Standing room for a body at this grid point, coming from height y.
  spot(i, j, y) {
    const k = i * 4096 + j + Math.round(y * 2) * 16777216; let r = this.c.get(k); if (r !== undefined) return r; const w = this.w, x = i * S + 0.25, z = j * S + 0.25, g = w.groundAt(x, z, y, 0.56), p = { x, z }; r = null;
    if (g && y - g.y < 1.45 && !(g.y < 0.2 && w.L.pool && x > w.L.pool.x0 - 0.2 && x < w.L.pool.x1 + 0.2 && z > w.L.pool.z0 - 0.2 && z < w.L.pool.z1 + 0.2)) { this.push(p, g.y); if (Math.hypot(p.x - x, p.z - z) < 0.3) { const q = { x: p.x, z: p.z }; r = { x: q.x, y: g.y, z: q.z, i, j }; } } this.c.set(k, r); return r;
  }
  path(a, b, max = 5200) {
    const n0 = (p) => { for (const [u, v] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const s = this.spot(Math.floor(p.x / S) + u, Math.floor(p.z / S) + v, p.y + 0.05); if (s) return s; } let b = null, bd = 9; for (let u = -4; u <= 4; u++) for (let v = -4; v <= 4; v++) { const s = this.spot(Math.floor(p.x / S) + u, Math.floor(p.z / S) + v, p.y + 0.05), d = s ? Math.hypot(s.x - p.x, s.z - p.z) : 9; if (d < bd) { b = s; bd = d; } } return b; }, s0 = n0(a); if (!s0) return null;
    const h = (s) => Math.hypot(s.x - b.x, s.z - b.z) + Math.abs(s.y - b.y) * 1.6, key = (s) => s.i * 4096 + s.j + Math.round(s.y * 2) * 16777216, G = new Map([[key(s0), 0]]), from = new Map(), heap = [[h(s0), s0]], done = new Set(); let best = s0, bh = h(s0), n = 0;
    const push = (e) => { heap.push(e); let i = heap.length - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } }, pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
    while (heap.length && n++ < max) { const c = pop()[1], kc = key(c); if (done.has(kc)) continue; done.add(kc); const hc = h(c); if (hc < bh) { bh = hc; best = c; } if (hc < 0.75) break; const g = G.get(kc); for (const s of this.near(c)) { const k = key(s), d = g + Math.hypot(s.x - c.x, s.z - c.z) + Math.abs(s.y - c.y); if (d < (G.get(k) ?? 1e9)) { G.set(k, d); from.set(k, c); push([d + h(s), s]); } } }
    const out = [best]; let c = best; while ((c = from.get(key(c)))) out.push(c); out.reverse(); out.full = bh < 1.6; return out;
  }
}
// One walker following such a path.
export class Walker {
  constructor(w, r = 0.27) { this.w = w; this.r = r; this.p = null; this.i = 0; this.t = 0; this.stuck = 0; }
  // Steps `pos` toward `goal`. Returns distance actually covered; `onDoor(door, collider)` is asked about shut doors.
  step(pos, goal, sp, dt, { onDoor, tall = 1.5, every = 0.5 } = {}) {
    const w = this.w, nav = (w.nav ??= new Nav(w)); this.t -= dt; if (!this.p || this.t <= 0 || this.i >= this.p.length) { this.t = every + Math.random() * 0.25; let p = nav.path({ x: pos.x, y: pos.y, z: pos.z }, goal, this.far > 0 ? 20000 : 5200); if (p && !p.full && !(this.far > 0) && p.length < 12) { p = nav.path({ x: pos.x, y: pos.y, z: pos.z }, goal, 20000); this.far = 8; } if (this.far > 0) { this.far -= this.t; this.t += 0.4; } this.p = p; this.i = p && Math.hypot(p[0].x - pos.x, p[0].z - pos.z) > 0.45 ? 0 : 1; if (!p) return 0; }
    // Wedged somewhere there is no footing: work back to the floor first.
    if (this.i === 0) { const q = this.p[0], l = Math.hypot(q.x - pos.x, q.z - pos.z); if (l < 0.12) this.i = 1; else { const m = Math.min(l, sp * dt * 0.6); pos.x += ((q.x - pos.x) / l) * m; pos.z += ((q.z - pos.z) / l) * m; pos.y += (q.y - pos.y) * Math.min(1, dt * 10); this.dx = (q.x - pos.x) / l; this.dz = (q.z - pos.z) / l; this.t = Math.max(this.t, 0.2); return m; } }
    // Boxed in by furniture: climb over it. Walls and shut doors still count.
    if (this.hop) { const h = this.hop, k = Math.min(1, (h.t += dt / 0.55)); pos.x = h.a.x + (h.b.x - h.a.x) * k; pos.z = h.a.z + (h.b.z - h.a.z) * k; pos.y = h.a.y + (h.b.y - h.a.y) * k + Math.sin(k * Math.PI) * 0.7; if (k >= 1) { this.hop = null; this.t = 0; } return sp * dt; }
    if (!this.p.full && this.p.length < 5) { this.box = (this.box || 0) + dt; if (this.box > 0.8) { this.box = 0; let b = null; const L = []; for (let u = -5; u <= 5; u++) for (let v = -5; v <= 5; v++) { const s = nav.spot(Math.floor(pos.x / S) + u, Math.floor(pos.z / S) + v, pos.y + 0.3); if (s && s !== this.p[0]) L.push({ s, l: Math.hypot(s.x - pos.x, s.z - pos.z) }); } L.sort((q, r) => q.l - r.l); let n = 0; for (const { s, l } of L) { if (l < 0.5 || n > 6) continue; const r = w.ray(new THREE.Vector3(pos.x, pos.y + 1.3, pos.z), new THREE.Vector3((s.x - pos.x) / l, 0, (s.z - pos.z) / l), l, (c) => !(c.wall || c.door || c.mat === 'concrete')); if (r) continue; n++; if (nav.path(s, goal, 20000)?.full) { b = { s }; break; } } if (b) this.hop = { a: { x: pos.x, y: pos.y, z: pos.z }, b: b.s, t: 0 }; } } else this.box = 0;
    const x0 = pos.x, z0 = pos.z, dg = Math.hypot(goal.x - pos.x, goal.z - pos.z); let tx = goal.x, tz = goal.z; const direct = Math.abs(goal.y - pos.y) < 0.4 && dg < 6 && this.line(pos, goal); if (!direct) { while (this.i < this.p.length && Math.hypot(this.p[this.i].x - pos.x, this.p[this.i].z - pos.z) < 0.22) this.i++; for (let k = Math.min(this.p.length - 1, this.i + 3); k > this.i; k--) if (Math.abs(this.p[k].y - pos.y) < 0.2 && this.line(pos, this.p[k])) { this.i = k; break; } const q = this.p[this.i]; if (!q) { if (!this.p.full) return 0; } else { tx = q.x; tz = q.z; } }
    const l = Math.hypot(tx - pos.x, tz - pos.z); if (l < 0.02) return 0; const m = Math.min(l, sp * dt), k = Math.max(1, Math.ceil(m / 0.1)); this.dx = (tx - pos.x) / l; this.dz = (tz - pos.z) / l;
    for (const c of w.near(pos.x + this.dx * 0.5, pos.z + this.dz * 0.5, 0.45)) if (c.on !== false && (c.door || c.boards) && pos.y > c.y0 - 1 && pos.y < c.y1) { const D = c.door || c.boards.door; if (D && !onDoor?.(D, c, dt)) return 0; }
    for (let i = 0; i < k; i++) { pos.x += (this.dx * m) / k; pos.z += (this.dz * m) / k; w.resolve(pos, this.r, pos.y + 0.47, pos.y + tall); } const g = w.groundAt(pos.x, pos.z, pos.y, 0.56); pos.y += (g.y - pos.y) * Math.min(1, dt * 14);
    const got = Math.hypot(pos.x - x0, pos.z - z0); this.stuck = got < m * 0.25 ? this.stuck + dt : 0; if (this.stuck > 0.7) { this.stuck = 0; this.t = 0; const a = Math.random() * 6.28; pos.x += Math.cos(a) * 0.12; pos.z += Math.sin(a) * 0.12; w.resolve(pos, this.r, pos.y + 0.47, pos.y + tall); } return got;
  }
  line(a, b) { const w = this.w, l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(l / 0.22); for (let i = 1; i <= n; i++) { const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n, p = { x, z }; w.resolve(p, this.r - 0.02, a.y + 0.47, a.y + 1.4); if (Math.hypot(p.x - x, p.z - z) > 0.03) return false; if (Math.abs(w.groundAt(x, z, a.y, 0.4).y - a.y) > 0.3) return false; } return true; }
}
