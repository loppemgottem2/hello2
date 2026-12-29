// Accumulates static geometry per material and zone, then bakes light into it.
import * as THREE from 'three';
import { mats } from './textures.js';
import { wetBlob } from './wet.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UVS = { concrete: 3, plaster: 4, plasterBlue: 4, dado: 3, brick: 2.4, tile: 2, smooth: 3, floorPlate: 1.6, plate: 1.6, wood: 1.6, grate: 1, rust: 1.6, pipe: 1.6, paint: 1.8, paintRed: 1.8, paintYellow: 1.8, shell: 1.6, shellOld: 1.6, pipeOld: 1.8, plasterOld: 4, floorOld: 2.4, plateOld: 1.6, peelBack: 4 };
// What a room that never rusted is made of instead.
export const CLEAN = { rust: 'pipeOld', pipe: 'pipeOld', plaster: 'plasterOld', plasterBlue: 'plasterOld', brick: 'plasterOld', plate: 'plateOld', floorPlate: 'floorOld', concrete: 'concrete', shell: 'shellOld' };

export class Builder {
  constructor() { this.buckets = new Map(); this.zone = 0; this.clean = new Set(); }
  bucket(mat) {
    if (this.clean.has(this.zone)) mat = CLEAN[mat] || mat; if (mat === 'floorPlate') mat = 'plate'; // floors only: tables and machines keep plain steel
    const k = mat + '|' + this.zone;
    let b = this.buckets.get(k);
    if (!b) this.buckets.set(k, (b = { mat, zone: this.zone, pos: [], nor: [], uv: [], idx: [], cut: mat.startsWith('shell') || mat === 'dark' ? [] : null }));
    return b;
  }
  // Grid of (nu x nv) quads; the front faces along cross(u, v).
  quad(mat, o, u, v, nu = 1, nv = 1, uv01 = false) {
    const b = this.bucket(mat), base = b.pos.length / 3;
    const n = V().crossVectors(u, v).normalize(), s = UVS[mat] || 1;
    const ul = u.length(), vl = v.length(), uh = u.clone().divideScalar(ul || 1), vh = v.clone().divideScalar(vl || 1);
    const uo = uv01 ? 0 : o.dot(uh) / s, vo = uv01 ? 0 : o.dot(vh) / s, us = uv01 ? 1 : ul / s, vs = uv01 ? 1 : vl / s;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = i / nu, c = j / nv;
      b.pos.push(o.x + u.x * a + v.x * c, o.y + u.y * a + v.y * c, o.z + u.z * a + v.z * c);
      b.nor.push(n.x, n.y, n.z); b.uv.push(uo + us * a, vo + vs * c);
    }
    const w = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const p = base + j * w + i;
      b.idx.push(p, p + 1, p + w, p + 1, p + w + 1, p + w);
    }
  }
  // Rectangle W x H with an optional rectangular hole, tessellated for baking.
  face(mat, o, ud, vd, W, H, hole, seg = 1) {
    const sub = (u0, v0, u1, v1) => {
      if (u1 - u0 < 1e-3 || v1 - v0 < 1e-3) return;
      this.quad(mat, o.clone().addScaledVector(ud, u0).addScaledVector(vd, v0), ud.clone().multiplyScalar(u1 - u0), vd.clone().multiplyScalar(v1 - v0),
        Math.max(1, Math.round((u1 - u0) / seg)), Math.max(1, Math.round((v1 - v0) / seg)));
    };
    if (!hole) return sub(0, 0, W, H);
    sub(0, 0, hole.u0, H); sub(hole.u1, 0, W, H);
    sub(hole.u0, 0, hole.u1, hole.v0); sub(hole.u0, hole.v1, hole.u1, H);
  }
  box(mat, x0, y0, z0, x1, y1, z1, skip = '') {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, s = (d) => Math.max(1, Math.min(8, Math.round(d / 1.2)));
    const sx = s(dx), sy = s(dy), sz = s(dz);
    if (!skip.includes('E')) this.quad(mat, V(x1, y0, z1), V(0, 0, -dz), V(0, dy, 0), sz, sy);
    if (!skip.includes('W')) this.quad(mat, V(x0, y0, z0), V(0, 0, dz), V(0, dy, 0), sz, sy);
    if (!skip.includes('S')) this.quad(mat, V(x0, y0, z1), V(dx, 0, 0), V(0, dy, 0), sx, sy);
    if (!skip.includes('N')) this.quad(mat, V(x1, y0, z0), V(-dx, 0, 0), V(0, dy, 0), sx, sy);
    if (!skip.includes('T')) this.quad(mat, V(x0, y1, z1), V(dx, 0, 0), V(0, 0, -dz), sx, sz);
    if (!skip.includes('B')) this.quad(mat, V(x0, y0, z0), V(dx, 0, 0), V(0, 0, dz), sx, sz);
  }
  // Box centred at (x, y, z) in a rotated frame (yaw only).
  boxAt(mat, x, y, z, w, h, d, yaw = 0, pitch = 0, roll = 0) {
    this.geom(mat, new THREE.BoxGeometry(w, h, d), new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), V(1, 1, 1)), Math.max(w, h, d) / (UVS[mat] || 1));
  }
  // Tube between two points. `hole` = {t, ang, size} removes a ragged patch.
  // A strip of an upright pipe's own wall, from its rim up, torn to a point and bent outwards by `bend` radians. Metal outside, rust inside.
  petal(c, r, a0, a1, len, bend, skew, rng) {
    const R = 7, C = 4, mid = (a0 + a1) / 2, half = (a1 - a0) / 2, P = [], rag = Array.from({ length: R + 1 }, (_, j) => [j && j < R ? rng.range(-0.13, 0.13) : 0, j && j < R ? rng.range(-0.13, 0.13) : 0]); let out = 0.0006, up = -0.004;
    for (let j = 0; j <= R; j++) {
      const t = j / R, w = 1 - t ** 1.15, th = bend * Math.sqrt(t), row = []; if (j) { const h = bend * Math.sqrt((j - 0.5) / R); out += (Math.sin(h) * len) / R; up += (Math.cos(h) * len) / R; }
      for (let i = 0; i <= C; i++) { const e = (i / C) * 2 - 1, k = e * (w + (e < 0 ? rag[j][0] : rag[j][1]) * w), q = r + out, a = mid + (k * half * r) / q + (skew * t * out) / q; row.push([a, q, up, V(Math.cos(a) * Math.cos(th), Math.sin(th) * -1, Math.sin(a) * Math.cos(th))]); }
      P.push(row);
    }
    for (const [mat, k] of [['pipe', 1], ['rust', -1]]) {
      const b = this.bucket(mat), base = b.pos.length / 3, s = UVS[mat] || 1, w = C + 1;
      P.forEach((row, j) => row.forEach(([a, q, u, n]) => { const f = k < 0 ? 0.0015 : 0; b.pos.push(c.x + Math.cos(a) * q - n.x * f, c.y + u - n.y * f, c.z + Math.sin(a) * q - n.z * f); b.nor.push(n.x * k, n.y * k, n.z * k); b.uv.push((a * r) / s, (c.y + (j / R) * len) / s); }));
      for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const p = base + j * w + i; if (k > 0) b.idx.push(p, p + w, p + 1, p + 1, p + w, p + w + 1); else b.idx.push(p, p + 1, p + w, p + 1, p + w + 1, p + w); }
    }
  }
  tube(mat, p0, p1, r, { seg = 14, caps = false, inside = false, hole = null, fine = 0.07, r1 = r, well = false } = {}) {
    const b = this.bucket(mat), base = b.pos.length / 3, d = V().subVectors(p1, p0), len = d.length();
    d.normalize();
    const { u, v } = basis(d);
    const rows = hole ? Math.max(8, Math.round(len / fine)) : well ? 6 : Math.max(1, Math.round(len / 1.3)), s = UVS[mat] || 1;
    if (hole) seg = fine < 0.05 ? 64 : 40;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
      const t = j / rows, a = (i / seg) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), rr = r + (r1 - r) * t;
      const n = V().addScaledVector(u, c).addScaledVector(v, q);
      let k = 1;
      if (hole) { const e = holeDist(hole, t * len, a, r); if (e < 1.25) k = 1 + 0.12 * Math.max(0, 1.25 - Math.abs(e - 0.95) * 3) * Math.sin(a * 23 + t * 90); }
      b.pos.push(p0.x + d.x * len * t + n.x * rr * k, p0.y + d.y * len * t + n.y * rr * k, p0.z + d.z * len * t + n.z * rr * k);
      if (b.cut) { const k0 = b.pos.length / 3 - 1; if (hole) b.cut[k0] = holeDist(hole, t * len, a, r) - 1; }
      if (inside) n.negate(); if (well) { const k = t ** 5; n.multiplyScalar(k).addScaledVector(d, -(1 - k)).normalize(); (b.dim ??= [])[b.pos.length / 3 - 1] = k; } // light from above reaches only the top of a deep hole
      b.nor.push(n.x, n.y, n.z); b.uv.push((a * r) / s * 1.0, (t * len) / s);
    }
    const w = seg + 1;
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
      if (hole && holeDist(hole, ((j + 0.5) / rows) * len, ((i + 0.5) / seg) * Math.PI * 2, r) < 0.72) continue;
      const p = base + j * w + i;
      if (inside) b.idx.push(p, p + w, p + 1, p + 1, p + w, p + w + 1);
      else b.idx.push(p, p + 1, p + w, p + 1, p + w + 1, p + w);
    }
    if (caps) { this.disc(mat, p1, d, r1, seg); this.disc(mat, p0, d.clone().negate(), r, seg); }
  }
  disc(mat, c, n, r, seg = 14) {
    const b = this.bucket(mat), base = b.pos.length / 3, { u, v } = basis(n), s = UVS[mat] || 1;
    b.pos.push(c.x, c.y, c.z); b.nor.push(n.x, n.y, n.z); b.uv.push(0, 0);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r;
      b.pos.push(c.x + u.x * x + v.x * y, c.y + u.y * x + v.y * y, c.z + u.z * x + v.z * y); b.nor.push(n.x, n.y, n.z); b.uv.push(x / s, y / s);
    }
    for (let i = 1; i <= seg; i++) b.idx.push(base, base + i, base + i + 1);
  }
  geom(mat, g, m, uvScale = 1) {
    const b = this.bucket(mat), base = b.pos.length / 3, p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv;
    const nm = new THREE.Matrix3().getNormalMatrix(m), v = V();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m); b.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); b.nor.push(v.x, v.y, v.z);
      if (t) b.uv.push(t.getX(i) * uvScale, t.getY(i) * uvScale); else b.uv.push(0, 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) b.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) b.idx.push(base + i);
  }
  torus(mat, c, n, R, r, seg = 18, arc = Math.PI * 2, tube = 6) {
    const m = new THREE.Matrix4().compose(c, new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n), V(1, 1, 1));
    this.geom(mat, new THREE.TorusGeometry(R, r, tube, seg, arc), m, R);
  }
  // Loose four-sided piece, turned to face `n`, textured by world position.
  poly(mat, pts, n) {
    const b = this.bucket(mat), k = b.pos.length / 3, s = UVS[mat] || 1, X = Math.abs(n.x), Y = Math.abs(n.y);
    for (const p of pts) { b.pos.push(p.x, p.y, p.z); b.nor.push(n.x, n.y, n.z); if (Y > 0.6) b.uv.push(p.x / s, -p.z / s); else b.uv.push((X > 0.7 ? p.z : p.x) / s, p.y / s); }
    const c = V().crossVectors(V().subVectors(pts[1], pts[0]), V().subVectors(pts[2], pts[0])).dot(n) > 0; for (let i = 2; i < pts.length; i++) c ? b.idx.push(k, k + i - 1, k + i) : b.idx.push(k, k + i, k + i - 1);
  }
  // A picture card showing part of an atlas; seen from both sides, lit as if it faced `n`.
  card(mat, c, u, v, n, [a0, b0, a1, b1]) {
    const b = this.bucket(mat), k = b.pos.length / 3;
    for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { b.pos.push(c.x + u.x * x + v.x * y, c.y + u.y * x + v.y * y, c.z + u.z * x + v.z * y); b.nor.push(n.x, n.y, n.z); b.uv.push(a0 + (a1 - a0) * (x + 0.5), b0 + (b1 - b0) * y); }
    b.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // A leaf or frond in a few pieces, so that it can arch over and hang. `sag` pulls the tip down, `cup` folds it along the middle.
  frond(mat, c, u, v, n, [a0, b0, a1, b1], sag = 0.3, cup = 0.12, N = 5) {
    const b = this.bucket(mat), k = b.pos.length / 3, L = Math.hypot(v.x, v.y, v.z), W = Math.hypot(u.x, u.y, u.z);
    for (let i = 0; i <= N; i++) for (const x of [-0.5, 0, 0.5]) { const y = i / N, d = sag * L * y * y, f = x ? cup * W : 0, sh = 1 - 0.12 * sag * y; b.pos.push(c.x + u.x * x + v.x * y * sh + n.x * f, c.y + u.y * x + v.y * y * sh + n.y * f - d, c.z + u.z * x + v.z * y * sh + n.z * f); const q = { x: n.x + v.x / L * sag * y - u.x / W * x, y: n.y - u.y / W * x + 0.2, z: n.z + v.z / L * sag * y - u.z / W * x }, l = Math.hypot(q.x, q.y, q.z) || 1; b.nor.push(q.x / l, q.y / l, q.z / l); b.uv.push(a0 + (a1 - a0) * (x + 0.5), b0 + (b1 - b0) * y); }
    for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) { const q = k + i * 3 + j; b.idx.push(q, q + 1, q + 4, q, q + 4, q + 3); }
  }
  // Flat decal facing +n, `up` is the image's up direction.
  decal(mat, c, n, up, w, h) {
    if (n.y > 0.9) wetBlob(this, mat, c, up, w, h);
    const u = V().crossVectors(up, n).normalize().multiplyScalar(w), v = up.clone().normalize().multiplyScalar(h);
    this.quad(mat, c.clone().addScaledVector(u, -0.5).addScaledVector(v, -0.5), u, v, 2, 2, true);
  }

  finish(scene, bakeFn) {
    const out = [];
    for (const b of this.buckets.values()) {
      if (!b.idx.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      const lit = bakeFn(b); if (b.dim) b.dim.forEach((k, i) => { for (let c = 0; c < 4; c++) lit[i * 4 + c] *= k; }); g.setAttribute('bake', new THREE.Float32BufferAttribute(lit, 4));
      if (b.cut) { const c = new Float32Array(b.pos.length / 3); for (let i = 0; i < c.length; i++) c[i] = b.cut[i] ?? 9; g.setAttribute('cut', new THREE.BufferAttribute(c, 1)); }
      g.setIndex(b.idx);
      const mat = b.mat.startsWith('words') ? mats.words[+b.mat.slice(5)] : mats[b.mat];
      if (!mat) throw new Error('no material ' + b.mat);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = !mat.transparent && !mat.userData.plant; m.receiveShadow = true;
      m.userData.zone = b.zone; m.matrixAutoUpdate = false; g.computeBoundingBox(); m.userData.box = g.boundingBox;
      if (mat.transparent) m.renderOrder = mat.userData.order ?? 1;
      scene.add(m); out.push(m);
    }
    this.buckets.clear();
    return out;
  }
}
function holeDist(h, t, a, r) {
  if (Array.isArray(h)) { let m = 9; for (const q of h) m = Math.min(m, holeDist(q, t, a, r)); return m; }
  let da = a - h.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); const c = Math.cos(h.rot || 0), s = Math.sin(h.rot || 0), X = t - h.t, Y = da * r;
  const x = (X * c + Y * s) / (h.size * (h.long || 1)), y = (Y * c - X * s) / (h.size * (h.thin || 0.8)), q = Math.atan2(y, x);
  return Math.hypot(x, y) / (1 + 0.2 * Math.sin(q * 3 + h.t * 5) + 0.14 * Math.sin(q * 7 + 1));
}
// Right-handed frame with u x v = d. For horizontal tubes u points up, so angle 0 is "up".
export function basis(d) {
  const u = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
  u.addScaledVector(d, -u.dot(d)).normalize();
  return { u, v: V().crossVectors(d, u) };
}
