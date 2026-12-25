// Loose things with weight: pebbles you can kick or push, chains that swing.
import * as THREE from 'three';
import { mats } from './textures.js';
import { clamp, dist2, rnd } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V();

// One batch for each few metres of the building, so that what is out of sight is not drawn at all.
function batches(l, at, count, make) {
  const m = new Map(); for (const c of l) { const p = at(c), k = `${Math.floor(p.x / 8)},${Math.floor(p.z / 8)},${Math.floor((p.y + 0.5) / 3)}`; if (!m.has(k)) m.set(k, []); m.get(k).push(c); }
  return [...m.values()].map((q) => { const im = make(q.reduce((s, c) => s + count(c), 0)); let i = 0; for (const c of q) { c.im = im; c.i = i; i += count(c); } im.boundingSphere = new THREE.Sphere(at(q[0]).clone(), 0.2); return im; });
}

export class Pebbles {
  constructor(w) { this.w = w; this.l = []; this.hot = new Set(); }
  add(x, y, z, r, rng) { this.l.push({ p: V(x, y + r * 0.55, z), v: V(), r, k: V(rng.range(1, 1.5), rng.range(0.7, 1), rng.range(0.85, 1.3)), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rng.range(0, 6), rng.range(0, 6), 0)), y }); }
  finish() { if (!this.l.length) return; const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const n = 1 + 0.16 * Math.sin(p.getX(i) * 5.1 + p.getY(i) * 3.3) + 0.13 * Math.sin(p.getZ(i) * 6.7 + 1); p.setXYZ(i, p.getX(i) * n, p.getY(i) * n, p.getZ(i) * n); } g.computeVertexNormals(); this.im = batches(this.l, (c) => c.p, () => 1, (n) => new THREE.InstancedMesh(g, mats.dStone, n)); for (const m of this.im) { m.receiveShadow = true; this.w.group.add(m); } this.l.forEach((c) => this.put(c)); }
  put(c) { c.im.setMatrixAt(c.i, M4.compose(c.p, c.q, S.copy(c.k).multiplyScalar(c.r))); c.im.instanceMatrix.needsUpdate = true; const b = c.im.boundingSphere, d = b.center.distanceTo(c.p) + 0.12; if (d > b.radius) b.radius = d; }
  // Everything loose within `r` of a point is shoved along `d`.
  shove(p, r, d, k = 1) { let n = 0; this.l.forEach((c, i) => { const x = c.p.x - p.x, z = c.p.z - p.z; if (Math.abs(c.p.y - p.y) > 0.4 || x * x + z * z > r * r) return; const m = clamp(0.055 / c.r, 0.4, 1.6) * k; c.v.x += d.x * m * rnd(0.7, 1.3) + x * 1.2 * k; c.v.z += d.z * m * rnd(0.7, 1.3) + z * 1.2 * k; c.v.y += (d.y || 0) * m + rnd(0, 0.35) * k; this.hot.add(i); n++; }); return n; }
  update(dt, g) {
    if (!this.im) return; const P = g.pl; if (P.ground && P.walk > 0.25 && !P.swim) { const n = this.shove(P.pos, 0.17, V(P.vel.x * 0.55, 0.1, P.vel.z * 0.55), 0.6); if (n && g.s.time > (this.nx || 0)) { this.nx = g.s.time + 0.25; g.a.burst({ f: rnd(1300, 2300), dur: 0.035, vol: 0.09, q: 2 }); } }
    for (const i of this.hot) { const c = this.l[i], v = c.v; v.y -= 9.8 * dt; const sp = Math.hypot(v.x, v.z), q = { x: c.p.x + v.x * dt, z: c.p.z + v.z * dt }, ox = q.x, oz = q.z; this.w.resolve(q, c.r, c.p.y - c.r * 0.4, c.p.y + c.r); if (Math.abs(q.x - ox) > 1e-4) v.x *= -0.35; if (Math.abs(q.z - oz) > 1e-4) v.z *= -0.35; c.p.x = q.x; c.p.z = q.z; c.p.y += v.y * dt; const f = this.w.groundAt(c.p.x, c.p.z, c.p.y + 0.05, 0.05, 0.02).y + c.r * 0.55; if (c.p.y <= f) { if (v.y < -1.2 && g.pl.pos.distanceTo(c.p) < 9) g.a.burst({ f: rnd(1500, 2600), dur: 0.03, vol: 0.1, q: 2, pos: c.p }); c.p.y = f; v.y = v.y < -0.8 ? -v.y * 0.32 : 0; const k = Math.exp(-dt * 3.4); v.x *= k; v.z *= k; }
      if (sp > 0.02) { Q.setFromAxisAngle(S.set(v.z, 0, -v.x).normalize(), (sp * dt) / c.r); c.q.premultiply(Q); } this.put(c); if (sp < 0.03 && Math.abs(v.y) < 0.02 && c.p.y <= f + 1e-3) { v.set(0, 0, 0); this.hot.delete(i); } else if (c.p.y < -30) this.hot.delete(i); }
  }
}

// Links on a string of points. Bodies and hands push the points; the rest follows.
const LINK = 0.052;
export class Chains {
  constructor(w) { this.w = w; this.l = []; }
  // kind: hang (one end fixed), swag (both ends fixed), floor (lying loose)
  add(a, b, len, kind, o = {}) { const n = Math.max(3, Math.round(len / LINK)), p = []; for (let i = 0; i <= n; i++) { const t = i / n, q = kind === 'hang' ? V(a.x, a.y - i * LINK, a.z) : a.clone().lerp(b, t); if (kind === 'swag') q.y -= Math.sin(t * Math.PI) * 0.3 * len; if (kind === 'floor') { q.x += Math.sin(i * 0.33 + a.x) * 0.1; q.z += Math.cos(i * 0.27 + a.z) * 0.1; } p.push({ p: q, o: q.clone() }); } const c = { p, kind, n, end: kind === 'swag', c: a.clone().lerp(b || a, 0.5), low: p[p.length - 1].p.y, hook: o.hook, wake: 0, swing: o.swing || 0, ph: rnd(6.28), floor: o.floor ?? -99 }; c.c.y = (p[0].p.y + p[p.length - 1].p.y) / 2; c.R = len / 2 + 0.6; this.l.push(c); return c; }
  finish() { const N = this.l.reduce((s, c) => s + c.n, 0); if (!N) return; const g = new THREE.TorusGeometry(0.0165, 0.0052, 5, 10).scale(1, 1.75, 1); this.im = batches(this.l, (c) => c.c, (c) => c.n, (n) => new THREE.InstancedMesh(g, mats.dRust, n)); for (const m of this.im) { m.castShadow = m.receiveShadow = true; this.w.group.add(m); } for (const c of this.l) this.draw(c); }
  draw(c) { for (let i = 0; i < c.n; i++) { const a = c.p[i].p, b = c.p[i + 1].p, B = c.im.boundingSphere, far = B.center.distanceTo(b) + 0.1; if (far > B.radius) B.radius = far; const d = S.subVectors(b, a), l = d.length() || 1e-3; d.divideScalar(l); Q.setFromUnitVectors(UP, d); if (i & 1) Q.multiply(TW); M4.makeRotationFromQuaternion(Q).setPosition((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); c.im.setMatrixAt(c.i + i, M4); } c.im.instanceMatrix.needsUpdate = true; if (c.hook) { const q = c.p[c.n].p, r = c.p[c.n - 1].p; c.hook.position.copy(q); c.hook.quaternion.setFromUnitVectors(UP, V().subVectors(r, q).normalize()); } }
  push(p, r, d) { for (const c of this.l) { if (c.c.distanceTo(p) > c.R + r) continue; for (const q of c.p) { const l = q.p.distanceTo(p); if (l < r) { q.o.addScaledVector(d, -(1 - l / r)); c.wake = 6; } } } }
  update(dt, g) {
    if (!this.im) return; const P = g.pl.pos, e = g.pl.eye; for (const c of this.l) {
      const d = dist2(P.x, P.z, c.c.x, c.c.z); if (d > 14) continue; const near = d < c.R + 0.5 && P.y < c.c.y + c.R + 1 && P.y + e > c.c.y - c.R; let hit = 0;
      if (near) for (const q of c.p) { const y = clamp(q.p.y, P.y, P.y + e), x = q.p.x - P.x, z = q.p.z - P.z, l = Math.hypot(x, z); if (Math.abs(q.p.y - y) < 0.12 && l < 0.27 && !(c.kind === 'floor' && P.y + 0.1 > q.p.y && g.pl.walk < 0.1)) { const k = c.kind === 'floor' ? 0.12 : 1, s = (0.27 - l) * k; q.p.x += (x / (l || 1)) * s; q.p.z += (z / (l || 1)) * s; hit = Math.max(hit, s); } }
      if (hit > 0.004) { c.wake = c.kind === 'floor' ? 1 : 7; if (g.s.time > (c.nx || 0)) { c.nx = g.s.time + rnd(0.18, 0.4); g.a.metal({ f: rnd(1500, 2600), vol: Math.min(0.2, 0.06 + hit * 2), dur: 0.16, pos: c.p[c.n >> 1].p, bright: 0.8 }); } }
      if (c.swing) { c.wake = Math.max(c.wake, 0.5); const q = c.p[c.n]; q.p.x += Math.cos(c.ph) * Math.sin(g.s.time * 1.9 + c.ph) * c.swing * dt * dt * 9; q.p.z += Math.sin(c.ph) * Math.sin(g.s.time * 1.9 + c.ph) * c.swing * dt * dt * 9; if (Math.random() < dt * 0.35 && d < 8) g.a.metal({ f: rnd(900, 1500), vol: 0.05, dur: 0.3, pos: c.p[0].p }); }
      if (c.wake <= 0) continue; c.wake -= dt; const h = Math.min(dt, 1 / 40), k = c.kind === 'floor' ? 0.8 : 0.996; for (let i = c.kind === 'floor' ? 0 : 1; i <= c.n - (c.end ? 1 : 0); i++) { const q = c.p[i], x = q.p.x + (q.p.x - q.o.x) * k, y = q.p.y + (q.p.y - q.o.y) * k - 9.8 * h * h, z = q.p.z + (q.p.z - q.o.z) * k; q.o.copy(q.p); q.p.set(x, Math.max(c.floor + 0.012, y), z); }
      for (let t = 0; t < 14; t++) for (let i = 0; i < c.n; i++) { const a = c.p[i], b = c.p[i + 1], x = b.p.x - a.p.x, y = b.p.y - a.p.y, z = b.p.z - a.p.z, l = Math.hypot(x, y, z) || 1e-4; if (c.kind === 'floor' && l < LINK) continue; const m = (l - LINK) / l, fa = i === 0 && c.kind !== 'floor' ? 0 : i + 1 === c.n && c.end ? 1 : 0.5, fb = i + 1 === c.n && c.end ? 0 : 1 - fa; a.p.x += x * m * fa; a.p.y += y * m * fa; a.p.z += z * m * fa; b.p.x -= x * m * fb; b.p.y -= y * m * fb; b.p.z -= z * m * fb; }
      this.draw(c);
    }
  }
}
const TW = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2);
