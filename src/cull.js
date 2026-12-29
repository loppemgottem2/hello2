// What cannot be seen is not drawn. Worked out afresh for every single picture, from the room you stand in out through every opening that is in view,
// so nothing is ever late: the moment any bit of a doorway or a thing comes into view, it is in that same picture.
import * as THREE from 'three';
import { H, DOOR_W, DOOR_H } from './layout.js';
import { U } from './textures.js';

const V = () => new THREE.Vector3(), P = V(), T = V(), S = V(), B = new THREE.Box3(), M = new THREE.Matrix4(), ALL = [-1, -1, 1, 1];

export class Cull {
  constructor(w, scene, torch) {
    this.torch = torch; this.w = w; this.scene = scene; this.off = []; this.n = 0; this.breaches = 0; this.vp = new THREE.Matrix4(); this.hidden = 0;
    this.cells = new Map(); for (const z of w.zones.values()) this.cells.set(z, { z, out: [], r: null, b: [z.x0, z.level ? H - 0.9 : -30, z.z0, z.x1, z.room.dbl || z.level ? 99 : H + 0.05, z.z1] });
    const at = (id, l) => w.zones.get(id * 2 + (w.L.rooms[id].dbl ? 0 : l));
    for (const d of w.L.doors) { const y = d.level * H, a = d.axis === 'x' ? 0.3 : DOOR_W / 2, c = d.axis === 'x' ? DOOR_W / 2 : 0.3; this.link(at(d.a, d.level), at(d.b, d.level), [d.px - a, y - 0.05, d.pz - c, d.px + a, y + DOOR_H, d.pz + c]); }
    for (const h of w.floorHoles.values()) this.link(h.area.zone, w.zones.get(h.area.room.id * 2), [h.x0, H - 0.9, h.z0, h.x1, H + 0.05, h.z1]);
  }
  link(a, b, box) { a = this.cells.get(a); b = this.cells.get(b); if (!a || !b || a === b) return; a.out.push({ to: b, box }); b.out.push({ to: a, box }); }
  // Holes blown through walls since the last picture.
  holes() {
    for (; this.breaches < U.uHoleN.value; this.breaches++) {
      const p = U.uHoleP.value[this.breaches], d = U.uHoleD.value[this.breaches], R = p.w * 1.35, box = [p.x - (d.x ? 0.3 : R), p.y - R, p.z - (d.x ? R : 0.3), p.x + (d.x ? 0.3 : R), p.y + R, p.z + (d.x ? R : 0.3)], near = new Set();
      // a hole near a corner or a floor can open into more than two rooms
      for (const s of [0.6, -0.6]) for (const o of [-R, 0, R]) for (const u of [-R, 0, R]) { const z = this.w.zoneAt(p.x + d.x * s + d.y * o, p.y + u, p.z + d.y * s + d.x * o); if (z) near.add(z); }
      const l = [...near]; for (let i = 0; i < l.length; i++) for (let k = i + 1; k < l.length; k++) this.link(l[i], l[k], box);
    }
  }
  // The part of the screen a box covers, grown by `m` metres. null: none of it. Too close to say: all of it.
  rect(b, m) {
    const e = this.eye; if (e.x > b[0] - m - 0.2 && e.x < b[3] + m + 0.2 && e.y > b[1] - m - 0.2 && e.y < b[4] + m + 0.2 && e.z > b[2] - m - 0.2 && e.z < b[5] + m + 0.2) return ALL;
    const k = this.vp.elements; let x0 = 9, y0 = 9, x1 = -9, y1 = -9, back = 0;
    for (let i = 0; i < 8; i++) { const x = i & 1 ? b[3] + m : b[0] - m, y = i & 2 ? b[4] + m : b[1] - m, z = i & 4 ? b[5] + m : b[2] - m, q = k[3] * x + k[7] * y + k[11] * z + k[15]; if (q < 0.02) { back++; continue; } const u = (k[0] * x + k[4] * y + k[8] * z + k[12]) / q, v = (k[1] * x + k[5] * y + k[9] * z + k[13]) / q; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
    if (back === 8) return null; if (back) return ALL; return [x0, y0, x1, y1];
  }
  // Which rooms are in view, and through which part of the screen.
  look(m) {
    for (const c of this.cells.values()) c.r = null; const e = this.eye, from = this.cells.get(this.w.zoneAt(e.x, e.y, e.z)); if (!from) return false; from.r = ALL; const todo = [from]; this.seen = [];
    for (let n = 0; todo.length && n < 400; n++) { const c = todo.shift(); for (const o of c.out) {
      const q = this.rect(o.box, m); if (!q) continue; const a = c.r, x0 = Math.max(a[0], q[0]), y0 = Math.max(a[1], q[1]), x1 = Math.min(a[2], q[2]), y1 = Math.min(a[3], q[3]); if (x0 >= x1 || y0 >= y1) continue; const r = o.to.r;
      if (!r) o.to.r = [x0, y0, x1, y1]; else if (x0 < r[0] - 1e-6 || y0 < r[1] - 1e-6 || x1 > r[2] + 1e-6 || y1 > r[3] + 1e-6) o.to.r = [Math.min(x0, r[0]), Math.min(y0, r[1]), Math.max(x1, r[2]), Math.max(y1, r[3])]; else continue; todo.push(o.to);
    } }
    if (todo.length) return false; for (const c of this.cells.values()) if (c.r) this.seen.push(c); return true;
  }
  // `in`: how far the box has to reach into a room to count as being in it.
  sees(b, m, reach) { let q; for (const c of this.seen) { const z = c.b; if (b[3] <= z[0] + reach || b[0] >= z[3] - reach || b[5] <= z[2] + reach || b[2] >= z[5] - reach || b[4] <= z[1] || b[1] >= z[4]) continue; if (c.r === ALL) return true; if (q === undefined) q = this.rect(b, m); if (q && q[0] < c.r[2] && q[2] > c.r[0] && q[1] < c.r[3] && q[3] > c.r[1]) return true; } return false; }
  // How big a thing is, measured again now and then because things move their limbs. false: never hide it.
  size(o) {
    const u = o.userData; let ok = true, limbs = 0; o.traverse((q) => { if (q !== o) limbs++; if (q.isLight || q.isCamera || q.isPoints || q.isSprite || q.isLine || q.frustumCulled === false || q.geometry?.attributes.position?.version > 0) ok = false; if (q.isInstancedMesh && q !== o) ok = false; });
    if (!ok) return (u.cull = false); if (o.isInstancedMesh) return (u.cull = { im: 1 });
    o.updateMatrixWorld(true); B.setFromObject(o); if (B.isEmpty()) return (u.cull = false); B.getCenter(P); const r = B.getSize(S).length() / 2; M.copy(o.matrixWorld).invert(); return (u.cull = { c: P.clone().applyMatrix4(M), r: r * (limbs ? 1.2 : 1) + (limbs ? 0.35 : 0.05), t: this.n + (limbs ? 40 + (o.id % 40) : 500 + (o.id % 300)) });
  }
  // All that the flashlight on the floor can shine on.
  cone(t) { const c = (this.cc ??= new THREE.PerspectiveCamera()), s = t.shadow.camera; c.fov = (t.angle * 360) / Math.PI + 1; c.near = s.near; c.far = s.far; c.updateProjectionMatrix(); t.updateWorldMatrix(true, false); t.target.updateWorldMatrix(true, false); c.position.setFromMatrixPosition(t.matrixWorld); c.lookAt(S.setFromMatrixPosition(t.target.matrixWorld)); c.updateMatrixWorld(); return (this.fr ??= new THREE.Frustum()).setFromProjectionMatrix(M.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); }
  hide(cam) {
    const torch = this.torch; this.n++; this.off.length = 0; this.eye = cam.getWorldPosition(this.e ??= V()); const m = torch && torch.intensity > 0 && !torch.userData.loose ? torch.getWorldPosition(T).distanceTo(this.eye) + 0.1 : 0.15; const loose = torch?.userData.loose; if (!loose && m > 1.5) return; // a shadow may fall into view from something just out of it
    const cone = loose && torch.castShadow && torch.shadow.needsUpdate ? this.cone(torch) : null;
    this.vp.multiplyMatrices(cam.projectionMatrix, M.copy(cam.matrixWorld).invert()); this.holes(); if (!this.look(m)) return; const b = (this.b ??= [0, 0, 0, 0, 0, 0]);
    for (const l of [this.w.group.children, this.scene.children]) for (const o of l) {
      if (!o.visible || o === this.w.group) continue; const u = o.userData, x = u.box; let show;
      if (x) { b[0] = x.min.x; b[1] = x.min.y; b[2] = x.min.z; b[3] = x.max.x; b[4] = x.max.y; b[5] = x.max.z; const z = this.cells.get(this.w.zones.get(u.zone)); show = z?.r === ALL || this.sees(b, m, z ? 0.2 : 0); if (!show && z?.r) { const q = this.rect(b, m), r = z.r; show = q && q[0] < r[2] && q[2] > r[0] && q[1] < r[3] && q[3] > r[1]; } }
      else {
        let s = u.cull; if (s === undefined || (s && s.t < this.n)) s = this.size(o); if (!s) continue; let r; if (s.im) { P.copy(o.boundingSphere.center); r = o.boundingSphere.radius; } else { if (!o.matrixAutoUpdate) P.copy(s.c).applyMatrix4(o.matrix); else P.copy(s.c).multiply(o.scale).applyQuaternion(o.quaternion).add(o.position); r = s.r; }
        b[0] = P.x - r; b[1] = P.y - r; b[2] = P.z - r; b[3] = P.x + r; b[4] = P.y + r; b[5] = P.z + r; show = this.sees(b, m, -0.12);
      }
      if (!show && cone?.intersectsBox(B.set(S.set(b[0], b[1], b[2]), T.set(b[3], b[4], b[5])))) continue; // it can still throw a shadow from the flashlight that lies there
      if (!show) { o.visible = false; this.off.push(o); }
    }
    this.hidden = this.off.length;
  }
  back() { for (const o of this.off) o.visible = true; this.off.length = 0; }
}
