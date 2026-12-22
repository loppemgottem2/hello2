// Growth, decay and small life: webs, plants, mould, bodies, and what swims in the water.
import * as THREE from 'three';
import { mats } from './textures.js';
import { H, CEIL, TOP, WATER_Y, wallPoint, wallLen, sideNormal } from './layout.js';
import { clamp, dist2 } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const LEAF = { ivy: [0, 0.5, 0.5, 1], fern: [0.5, 0.5, 1, 1], grass: [0, 0, 0.5, 0.5], poison: [0.5, 0, 1, 0.5] };

// Collects silk into one mesh per room.
export class Silk {
  constructor(w, area) { this.w = w; this.area = area; this.set = { web: { p: [], n: [], t: [], i: [] }, wire: { p: [], n: [], t: [], i: [] } }; }
  quad(k, pts, uv) { const s = this.set[k], b = s.p.length / 3, n = V().crossVectors(V().subVectors(pts[1], pts[0]), V().subVectors(pts[3], pts[0])).normalize(); pts.forEach((q, i) => { s.p.push(q.x, q.y, q.z); s.n.push(n.x, n.y, n.z); s.t.push(...uv[i]); }); s.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  // Old tangle; the dense side runs along a-b.
  tangle(a, b, drop) { const c = b.clone().add(drop), d = a.clone().add(drop); this.quad('web', [d, c, b, a], [[0.51, 0.02], [0.99, 0.02], [0.99, 1], [0.51, 1]]); }
  orb(c, u, v) { this.quad('web', [c.clone().sub(u).sub(v), c.clone().add(u).sub(v), c.clone().add(u).add(v), c.clone().sub(u).add(v)], [[0, 0], [0.5, 0], [0.5, 1], [0, 1]]); }
  strand(a, b, sag = 0.06, r = 0.0016) { const n = 5, L = a.distanceTo(b), at = (i) => a.clone().lerp(b, i / n).add(V(0, -Math.sin((i / n) * Math.PI) * sag * L, 0)), d = V().subVectors(b, a).normalize(), s = V().crossVectors(d, Math.abs(d.y) > 0.9 ? V(1, 0, 0) : UP).normalize(), t = V().crossVectors(d, s); for (let i = 0; i < n; i++) { const p = at(i), q = at(i + 1); for (const o of [s, t]) this.quad('wire', [p.clone().addScaledVector(o, -r), q.clone().addScaledVector(o, -r), q.clone().addScaledVector(o, r), p.clone().addScaledVector(o, r)], [[0, 0], [1, 0], [1, 1], [0, 1]]); } }
  done() { for (const k of ['web', 'wire']) { const s = this.set[k]; if (!s.i.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(s.t, 2)); g.setIndex(s.i); const m = new THREE.Mesh(g, mats[k]); m.renderOrder = 4; this.w.group.add(m); } }
}
const topOf = (a) => (a.room.kind === 'atrium' ? (a.level ? TOP : CEIL) : a.level || a.room.dbl ? TOP : CEIL);
export function cornerWeb(silk, a, rng, size = 1) {
  const r = a.room, i = rng.chance(0.5) ? 1 : -1, j = rng.chance(0.5) ? 1 : -1, x = i > 0 ? r.x0 + 0.13 : r.x1 - 0.13, z = j > 0 ? r.z0 + 0.13 : r.z1 - 0.13, y = topOf(a) - 0.02, L = () => rng.range(0.5, 1.25) * size;
  const p = V(x + i * L(), y - rng.range(0, 0.15), z), q = V(x, y - rng.range(0, 0.15), z + j * L()); silk.tangle(p, q, V(i * 0.05, -L() * 0.9, j * 0.05)); if (rng.chance(0.6)) silk.tangle(V(x + i * L() * 0.7, y - 0.3, z), V(x, y - 0.35, z + j * L() * 0.7), V(-i * 0.1, -L(), -j * 0.1));
  for (let k = 0; k < 4; k++) silk.strand(V(x + i * L(), y - rng.range(0, 0.7), z), V(x, y - rng.range(0, 1.2), z + j * L()), 0.05); return V(x + i * 0.1, y - 0.25, z + j * 0.1);
}
// Eggs hung in silk. Returns a mesh that can be burst.
export function eggs(w, p, rng, n = 9) {
  const g = new THREE.Group(), s = new THREE.SphereGeometry(1, 10, 8); for (let i = 0; i < n; i++) { const m = new THREE.Mesh(s, mats.egg), k = rng.range(0.018, 0.034); m.scale.set(k, k * 1.18, k); m.position.set(rng.range(-0.07, 0.07), rng.range(-0.09, 0.05), rng.range(-0.07, 0.07)); m.castShadow = true; g.add(m); } g.position.copy(p); w.group.add(g); return g;
}

// ---- plants
export function ivy(w, a, rng, side, t, h, width, kind = 'ivy') {
  const { b } = w, r = a.room, n = sideNormal(side), N = V(n[0], 0, n[1]), T = V().crossVectors(UP, N); b.zone = a.zone.key;
  const at = (u, y, o) => { const q = wallPoint(r, side, clamp(u, 0.2, wallLen(r, side) - 0.2), 0.13 + o); return V(q[0], a.y + y, q[1]); };
  for (let s = 0; s < 2 + width * 1.6; s++) { // stems climbing, leaves on both sides
    let u = t + rng.range(-0.5, 0.5) * width * 0.6, y = 0.02, p = at(u, y, 0.02); const H1 = h * rng.range(0.55, 1); let da = rng.range(-0.25, 0.25);
    while (y < H1) { da += rng.range(-0.35, 0.35); da *= 0.8; const u2 = u + da * 0.3, y2 = y + rng.range(0.16, 0.3), e = at(u2, y2, 0.02 + rng.range(0, 0.03)); if (a.doors.some((d) => dist2(d.px, d.pz, e.x, e.z) < 0.95)) break; b.tube('stem', p, e, 0.009 * (1.3 - y / h), { seg: 4 }); const k = rng.range(0.24, 0.44) * (1.15 - 0.5 * (y / h)); const c = e.clone().addScaledVector(N, rng.range(0.02, 0.1)), ro = rng.range(-0.6, 0.6); b.card('leaf', c.clone().add(V(0, -k / 2, 0)), T.clone().multiplyScalar(k * Math.cos(ro)).addScaledVector(N, k * Math.sin(ro)), V(0, k, 0).addScaledVector(N, rng.range(-0.1, 0.12)), N.clone().add(V(0, 0.5, 0)).normalize(), LEAF[kind]); u = u2; y = y2; p = e; }
  }
}
export function fern(w, a, rng, x, z, k = 1, kind = 'fern') { const { b } = w; b.zone = a.zone.key; const n = kind === 'grass' ? 3 : 4, y0 = rng.range(0, 3); for (let i = 0; i < n; i++) { const t = y0 + (i / n) * (kind === 'grass' ? Math.PI : Math.PI * 2), c = Math.cos(t), s = Math.sin(t), sz = k * rng.range(0.5, 0.85); b.card('leaf', V(x + (kind === 'fern' ? s * 0.05 : 0), a.y, z + (kind === 'fern' ? c * 0.05 : 0)), V(c * sz, 0, -s * sz), kind === 'grass' ? V(rng.range(-0.05, 0.05), sz * 0.7, rng.range(-0.05, 0.05)) : V(s * sz * 0.65, sz * 0.62, c * sz * 0.65), V(s * 0.3, 0.9, c * 0.3).normalize(), LEAF[kind]); } }
export function creeper(w, a, rng, x, z, R, kind) { const { b } = w; b.zone = a.zone.key; for (let i = 0; i < R * 26; i++) { const t = rng.range(0, 6.28), d = Math.sqrt(rng.f()) * R, k = rng.range(0.22, 0.42), px = x + Math.cos(t) * d, pz = z + Math.sin(t) * d; if (w.solidAt(a, px, pz)) continue; const yw = rng.range(0, 6.28), U = V(Math.cos(yw) * k, rng.range(-0.05, 0.05), Math.sin(yw) * k), W2 = V(-Math.sin(yw) * k, rng.range(0.02, 0.22), Math.cos(yw) * k); b.card('leaf', V(px, a.y + rng.range(0.03, 0.16), pz).addScaledVector(W2, -0.5), U, W2, UP, LEAF[kind]); } }
export function bramble(w, a, rng, x, z) { const { b } = w; b.zone = a.zone.key; for (let i = 0; i < 8; i++) { const t = rng.range(0, 6.28), L = rng.range(0.6, 1.2), h = rng.range(0.25, 0.6), s = V(x + rng.range(-0.3, 0.3), a.y, z + rng.range(-0.3, 0.3)), at = (k) => s.clone().add(V(Math.cos(t) * L * k, Math.sin(k * Math.PI) * h, Math.sin(t) * L * k)); if (w.solidAt(a, at(1).x, at(1).z)) continue; for (let k = 0; k < 7; k++) { const p = at(k / 7), q = at((k + 1) / 7); b.tube('stem', p, q, 0.01, { seg: 5 }); for (let j = 0; j < 2; j++) { const c = p.clone().lerp(q, rng.f()), e = V(rng.range(-1, 1), rng.range(-0.4, 1), rng.range(-1, 1)).normalize(); b.tube('thorn', c, c.clone().addScaledVector(e, 0.045), 0.006, { seg: 4, r1: 0.0005 }); } if (rng.chance(0.5)) { const c = p.clone(), kk = rng.range(0.12, 0.2); b.card('leaf', c, V(kk, 0, 0), V(0, kk, kk * 0.4), UP, LEAF.ivy); } } } }
export function vines(w, a, rng, x, z) { const { b } = w, y = topOf(a); b.zone = a.zone.key; const L = rng.range(0.7, 2.3); let p = V(x, y, z), d = 0; while (d < L) { const e = p.clone().add(V(rng.range(-0.05, 0.05), -0.2, rng.range(-0.05, 0.05))); b.tube('stem', p, e, 0.007, { seg: 4 }); if (rng.chance(0.75)) { const k = rng.range(0.16, 0.3), t = rng.range(0, 6.28); b.card('leaf', e, V(Math.cos(t) * k, 0, Math.sin(t) * k), V(0, k, 0), V(-Math.sin(t), 0.6, Math.cos(t)).normalize(), LEAF.ivy); } p = e; d += 0.2; } }
export function jungle(w, a, rng) {
  const { b } = w, r = a.room; b.zone = a.zone.key; const area = (r.x1 - r.x0) * (r.z1 - r.z0);
  for (let s = 0; s < 4; s++) { const L = wallLen(r, s); for (let t = 0.6; t < L; t += rng.range(0.7, 1.3)) ivy(w, a, rng, s, t, rng.range(1.8, 4), 1.1); for (let t = 0.6; t < L; t += 1.3) { const q = wallPoint(r, s, t, 0.137), n = sideNormal(s); if (a.doors.some((d) => dist2(d.px, d.pz, q[0], q[1]) < 1.6)) continue; const k = rng.range(1.2, 2); b.decal(rng.pick(['moss', 'mouldG']), V(q[0], a.y + rng.range(0.6, 2.8), q[1]), V(n[0], 0, n[1]), UP, k, k); } }
  for (let i = 0; i < area * 0.55; i++) { const p = w.freeSpot(a, 0.15, { mark: false, tries: 8, allowReserved: true }); if (!p) continue; const k = rng.weighted({ fern: 3, grass: 4, moss: 3, vine: 2 }); if (k === 'moss') { const q = rng.range(0.8, 1.9); b.decal('moss', V(p.x, a.y + 0.007 + rng.f() * 0.004, p.z), UP, V(rng.f() - 0.5, 0, 0.5).normalize(), q, q); } else if (k === 'vine') vines(w, a, rng, p.x, p.z); else fern(w, a, rng, p.x, p.z, rng.range(0.7, 1.4), k); }
}

// ---- the dead
const geo = (b, mat, g, p, s, q) => b.geom(mat, g, new THREE.Matrix4().compose(p, q || new THREE.Quaternion(), s), 1.5);
export function body(w, a, rng, x, z, nn, bones) {
  const { b } = w; b.zone = a.zone.key; const N = V(nn[0], 0, nn[1]), T = V().crossVectors(UP, N), S = new THREE.SphereGeometry(1, 16, 12), yaw = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), N), at = (u, y, o) => V(x, a.y + y, z).addScaledVector(T, u).addScaledVector(N, o), tilt = rng.range(-0.08, 0.08);
  const L = [-1, 1].map((s) => ({ sh: at(s * 0.19 + tilt, 0.57, 0.15), el: at(s * rng.range(0.28, 0.36), 0.29, rng.range(0.14, 0.3)), ha: at(s * rng.range(0.24, 0.38), 0.05, rng.range(0.3, 0.45)), hi: at(s * 0.09, 0.11, 0.22), kn: at(s * rng.range(0.1, 0.24), rng.pick([0.1, 0.34]), 0.62), fo: at(s * rng.range(0.12, 0.26), 0.06, 1.02) }));
  const head = at(tilt * 2.2, 0.74, 0.22);
  if (bones) {
    const knob = (p, r) => geo(b, 'bone', S, p, V(r, r, r)), bone = (p, q, r) => { b.tube('bone', p, q, r * 0.75, { seg: 7 }); knob(p, r * 1.35); knob(q, r * 1.35); };
    let p = at(0, 0.1, 0.16); for (let i = 1; i < 11; i++) { const q = at(tilt * (i / 10), 0.1 + i * 0.052, 0.14 + Math.sin(i * 0.35) * 0.025); b.tube('bone', p, q, 0.014, { seg: 6 }); knob(q, 0.021); p = q; }
    for (let i = 0; i < 7; i++) { const y = 0.3 + i * 0.042, R = 0.105 + 0.03 * Math.sin((i / 6) * 2.6); if (rng.chance(0.12)) continue; const c = at(tilt * 0.7, y, 0.2); b.torus('bone', c, V(0, 1, 0).addScaledVector(N, 0.35).normalize(), R, 0.0065, 18, Math.PI * 1.85, 5); }
    b.torus('bone', at(0, 0.11, 0.19), V(0, 0.8, 0).addScaledVector(N, 0.6).normalize(), 0.085, 0.024, 16);
    for (const l of L) { bone(l.sh, l.el, 0.014); bone(l.el.clone().addScaledVector(T, 0.012), l.ha.clone().addScaledVector(T, 0.012), 0.009); b.tube('bone', l.el, l.ha, 0.007, { seg: 5 }); for (let k = 0; k < 4; k++) b.tube('bone', l.ha, l.ha.clone().addScaledVector(N, 0.09).addScaledVector(T, (k - 1.5) * 0.02).add(V(0, -0.03, 0)), 0.004, { seg: 4 }); bone(l.hi, l.kn, 0.02); bone(l.kn, l.fo, 0.015); b.tube('bone', l.fo, l.fo.clone().addScaledVector(N, 0.13).add(V(0, 0.02, 0)), 0.013, { seg: 5 }); }
    geo(b, 'bone', S, head, V(0.076, 0.092, 0.096), yaw); geo(b, 'bone', S, head.clone().addScaledVector(N, 0.052).add(V(0, -0.075, 0)), V(0.044, 0.03, 0.046), yaw); for (const s of [-1, 1]) geo(b, 'dark', S, head.clone().addScaledVector(N, 0.082).addScaledVector(T, s * 0.03).add(V(0, -0.002, 0)), V(0.02, 0.022, 0.018), yaw); geo(b, 'dark', S, head.clone().addScaledVector(N, 0.094).add(V(0, -0.036, 0)), V(0.009, 0.013, 0.008), yaw); for (let i = 0; i < 6; i++) b.boxAt('bone', head.x + N.x * 0.092 + T.x * (i - 2.5) * 0.011, head.y - 0.062, head.z + N.z * 0.092 + T.z * (i - 2.5) * 0.011, 0.008, 0.014, 0.008);
  } else {
    geo(b, 'sCloth', S, at(tilt * 0.6, 0.38, 0.17), V(0.18, 0.28, 0.125), yaw); geo(b, 'sJeans', S, at(0, 0.11, 0.21), V(0.17, 0.11, 0.14), yaw); b.tube('sSkin', at(tilt, 0.6, 0.16), head, 0.045, { seg: 8 });
    geo(b, 'sSkin', S, head, V(0.077, 0.103, 0.09), yaw); geo(b, 'sHair', S, head.clone().addScaledVector(N, -0.018).add(V(0, 0.028, 0)), V(0.083, 0.088, 0.086), yaw); geo(b, 'sSkin', S, head.clone().addScaledVector(N, 0.088).add(V(0, -0.012, 0)), V(0.012, 0.02, 0.016), yaw); for (const s of [-1, 1]) geo(b, 'dark', S, head.clone().addScaledVector(N, 0.078).addScaledVector(T, s * 0.028).add(V(0, 0.012, 0)), V(0.014, 0.009, 0.008), yaw); geo(b, 'dark', S, head.clone().addScaledVector(N, 0.078).add(V(0, -0.052, 0)), V(0.022, 0.012, 0.01), yaw);
    for (const l of L) { b.tube('sCloth', l.sh, l.el, 0.056, { seg: 10, r1: 0.046 }); geo(b, 'sCloth', S, l.sh, V(0.06, 0.06, 0.06)); geo(b, 'sCloth', S, l.el, V(0.047, 0.047, 0.047)); b.tube('sCloth', l.el, l.ha, 0.045, { seg: 10, r1: 0.034 }); geo(b, 'sSkin', S, l.ha.clone().addScaledVector(N, 0.045), V(0.036, 0.022, 0.055), yaw); for (let k = 0; k < 4; k++) b.tube('sSkin', l.ha.clone().addScaledVector(N, 0.08).addScaledVector(T, (k - 1.5) * 0.016), l.ha.clone().addScaledVector(N, 0.135).addScaledVector(T, (k - 1.5) * 0.02).add(V(0, -0.025, 0)), 0.008, { seg: 5 }); b.tube('sJeans', l.hi, l.kn, 0.08, { seg: 10, r1: 0.062 }); geo(b, 'sJeans', S, l.kn, V(0.063, 0.063, 0.063)); b.tube('sJeans', l.kn, l.fo, 0.06, { seg: 10, r1: 0.046 }); geo(b, 'sHair', S, l.fo.clone().addScaledVector(N, 0.03).add(V(0, 0.03, 0)), V(0.047, 0.085, 0.062), yaw); }
    b.decal('blood', at(tilt * 2, 0.72, 0.004 + 0.13 - 0.13).addScaledVector(N, 0.012), N, UP, 0.9, 0.9); b.decal('blood', at(0.1, 0.01, 0.5), UP, N, 1.4, 1.4);
  }
}

// ---- what swims
export function worms(w, list) {
  const P = [], B = [], F = [], I = []; for (const q of list) { const k = P.length / 3; for (let i = 0; i <= 9; i++) for (const s of [-1, 1]) { P.push(i / 9, s, 0); B.push(q.x, q.y, q.z); F.push(q.sp, q.ph, q.len, q.a); } for (let i = 0; i < 9; i++) { const o = k + i * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
  if (!I.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('base', new THREE.Float32BufferAttribute(B, 3)); g.setAttribute('ph', new THREE.Float32BufferAttribute(F, 4)); g.setIndex(I); const m = new THREE.Mesh(g, mats.worm); m.frustumCulled = false; m.renderOrder = 2; w.group.add(m); return m;
}
export function cells(w, list) { const P = [], F = []; for (const q of list) { P.push(q.x, q.y, q.z); F.push(q.ph, q.ph * 1.7, q.dr, q.size); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('ph', new THREE.Float32BufferAttribute(F, 4)); const m = new THREE.Points(g, mats.cell); m.frustumCulled = false; m.renderOrder = 2; w.group.add(m); return m; }
// Rubbish that has floated up and stayed. `bob` keeps it moving a little.
export function flotsam(w, rng, box, y, n, MAKE) {
  const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; }, list = [];
  for (let i = 0; i < n; i++) {
    const k = rng.weighted({ plank: 5, can: 2, bag: 1, barrel: 0.6, paper: 2, rat: 0.7, bottle: 2, slab: 1.4, leaf: 2 }), g = new THREE.Group(); let sink = 0.012;
    if (k === 'plank') { const l = rng.range(0.4, 1.5); g.add(mesh(new THREE.BoxGeometry(rng.range(0.1, 0.2), 0.035, l), mats.dWood)); if (rng.chance(0.4)) { const q = mesh(new THREE.BoxGeometry(0.14, 0.03, l * 0.6), mats.dWood); q.position.set(0.08, 0.03, 0); q.rotation.y = 0.9; g.add(q); } } else if (k === 'can') { const q = mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.1, 12), rng.pick([mats.red, mats.dRust])); q.rotation.z = 1.5; g.add(q); } else if (k === 'bag') { g.add(MAKE.garbage(rng).children[0]); g.children[0].position.y = 0; sink = 0.05; } else if (k === 'barrel') { const q = mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.88, 16), mats.dRust); q.rotation.z = Math.PI / 2; g.add(q); sink = 0.13; } else if (k === 'paper') { const q = mesh(new THREE.PlaneGeometry(0.2, 0.26, 3, 3), mats.paper); q.rotation.x = -Math.PI / 2; g.add(q); sink = -0.004; } else if (k === 'rat') { const q = MAKE.rat(rng); q.position.y = -0.03; g.add(q); } else if (k === 'bottle') { const q = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.17, 10), rng.pick([mats.green, mats.orange, mats.white])); q.rotation.z = 1.45; g.add(q); } else if (k === 'slab') g.add(mesh(new THREE.BoxGeometry(rng.range(0.3, 0.6), 0.05, rng.range(0.2, 0.5)), mats.trash)); else { for (let j = 0; j < 7; j++) { const q = mesh(new THREE.CircleGeometry(rng.range(0.02, 0.045), 7), mats.green); q.rotation.set(-1.5, 0, rng.range(0, 6)); q.position.set(rng.range(-0.25, 0.25), 0.008, rng.range(-0.25, 0.25)); g.add(q); } }
    const x = rng.range(box[0] + 0.4, box[2] - 0.4), z = rng.range(box[1] + 0.4, box[3] - 0.4); g.position.set(x, y - sink, z); g.rotation.set(rng.range(-0.06, 0.06), rng.range(0, 6), rng.range(-0.06, 0.06)); w.group.add(g); list.push({ g, x, z, y: y - sink, ph: rng.range(0, 6), sp: rng.range(0.3, 0.8) });
  }
  let t = 0; w.anims.push((dt) => { t += dt; for (const o of list) { o.g.position.set(o.x + Math.sin(t * 0.07 * o.sp + o.ph) * 0.22, o.y + Math.sin(t * o.sp + o.ph) * 0.007, o.z + Math.cos(t * 0.06 * o.sp + o.ph) * 0.22); o.g.rotation.z = Math.sin(t * o.sp * 0.8 + o.ph) * 0.045; } });
}
// Mould on walls, ceilings and floors.
export function mould(w, rng, areas, n, haz) {
  const { b } = w; for (let i = 0; i < n; i++) { const a = rng.pick(areas), r = a.room, k = rng.pick(['mouldB', 'mouldB', 'mouldG', 'mouldW']), s = rng.int(0, 3), t = rng.range(0.8, wallLen(r, s) - 0.8), nn = sideNormal(s), c = rng.pick([0.3, 0.6, 2.2, 3.2]); b.zone = a.zone.key; let ok = 0; if (r.kind === 'pool' && s === w.L.pool.side) continue;
    for (let j = 0; j < 4; j++) { const tt = t + rng.range(-0.8, 0.8), d = rng.range(0.5, 1.5), q = wallPoint(r, s, clamp(tt, d / 2, wallLen(r, s) - d / 2), 0.131 + j * 0.001); if (a.doors.some((e) => dist2(e.px, e.pz, q[0], q[1]) < 0.85 + d / 2)) continue; b.decal(k, V(q[0], a.y + Math.max(d / 2, c + rng.range(-0.5, 0.5)), q[1]), V(nn[0], 0, nn[1]), UP, d, d); ok++; }
    if (c < 1 && ok) { const q = wallPoint(r, s, t, 0.7); if (!w.solidAt(a, q[0], q[1])) b.decal(k, V(q[0], a.y + 0.008, q[1]), UP, V(nn[0], 0, nn[1]), 1.1, 1.1); } if (ok && k === 'mouldB') { const q = wallPoint(r, s, t, 0.5); haz({ type: 'mould', x: q[0], y: a.y, z: q[1], r: 1.2, area: a }); } }
}
