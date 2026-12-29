// Where the water on the floor ends, so that rings on it stop at its edge and never run out over dry floor.
import * as THREE from 'three';
import { mats } from './textures.js';
import { WATER_Y } from './layout.js';

const N = 64, TAU = Math.PI * 2, LIQUID = ['puddle', 'sewage', 'oil', 'waste', 'acid'];
const inside = (l, x, z) => { let on = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = l[i], b = l[j]; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) on = !on; } return on; };
const box = (l) => l.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
// Water with this outline lies on the floor.
export function wetPoly(w, mat, l, y) { if (/ice/i.test(mat)) return; (w.b.wets ??= []).push({ l, y, b: box(l) }); }
// A painted puddle: its outline is the one that was drawn in the picture, turned and stretched like the picture is.
export function wetBlob(b, mat, c, up, w, h) {
  if (!LIQUID.includes(mat)) return; const ph = mats[mat].map?.image?.blob; if (!ph) return; const l = [], k = Math.hypot(up.x, up.z) || 1, vx = up.x / k, vz = up.z / k;
  for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU, r = (88 + 14 * Math.sin(a * 2 + ph[0]) + 11 * Math.sin(a * 3 + ph[1]) + 7 * Math.sin(a * 5 + ph[2])) / 256, u = Math.cos(a) * r * w, v = -Math.sin(a) * r * h; l.push([c.x - vz * u + vx * v, c.z + vx * u + vz * v]); }
  (b.wets ??= []).push({ l, y: c.y, b: box(l) });
}
// Everything wet within r of a place, as one question: is there water at x, z?
export function wetNear(w, x, y, z, r) {
  const near = (w.b.wets || []).filter((q) => Math.abs(q.y - y) < 0.3 && x + r > q.b[0] && x - r < q.b[2] && z + r > q.b[1] && z - r < q.b[3]), rooms = [];
  for (const Z of w.zones.values()) if ((Z.flood || Z.shallow || Z.drained) && Math.abs(Z.y0 + (Z.flood || Z.shallow || 0) - y) < 0.3) rooms.push([Z.x0 + 0.13, Z.z0 + 0.13, Z.x1 - 0.13, Z.z1 - 0.13]);
  if (Math.abs(y - WATER_Y) < 0.012 || y < WATER_Y) { const p = w.L.pool; rooms.push([p.x0, p.z0, p.x1, p.z1]); }
  const wet = (a, c) => rooms.some((b) => a > b[0] && a < b[2] && c > b[1] && c < b[3]) || near.some((q) => a > q.b[0] && a < q.b[2] && c > q.b[1] && c < q.b[3] && inside(q.l, a, c));
  wet.lines = [...near.map((q) => q.l), ...rooms.map((b) => [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]])]; return wet;
}
// For every ring on the water: how far it can run in each direction before the water ends.
export class Reach {
  constructor(rows) { this.d = new Uint8Array(N * rows); this.t = new THREE.DataTexture(this.d, N, rows, THREE.RedFormat); this.t.wrapS = THREE.RepeatWrapping; this.t.magFilter = this.t.minFilter = THREE.LinearFilter; this.t.unpackAlignment = 1; this.t.needsUpdate = true; mats.ring.uniforms.reach.value?.dispose(); mats.ring.uniforms.reach.value = this.t; }
  // false: there is no water at the middle at all
  set(row, w, x, y, z, r) {
    const wet = wetNear(w, x, y, z, r); if (!wet(x, z)) return false;
    const E = []; for (const l of wet.lines) for (let m = 0, n = l.length - 1; m < l.length; n = m++) { const p = l[n], q = l[m]; if (Math.min(p[0], q[0]) < x + r && Math.max(p[0], q[0]) > x - r && Math.min(p[1], q[1]) < z + r && Math.max(p[1], q[1]) > z - r) E.push(p[0] - x, p[1] - z, q[0] - p[0], q[1] - p[1]); } // only the edges it can reach
    if (!E.length) { this.d.fill(255, row * N, row * N + N); this.t.needsUpdate = true; return true; }
    // every edge that a line from the middle crosses, in order: the water ends at the first one with nothing wet behind it, however thin the gap is
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU, c = Math.cos(a) * r, s = Math.sin(a) * r, cut = [1]; let k = 1;
      for (let m = 0; m < E.length; m += 4) { const ax = E[m], az = E[m + 1], ex = E[m + 2], ez = E[m + 3], D = c * ez - s * ex; if (Math.abs(D) < 1e-9) continue; const f = (ax * ez - az * ex) / D, g = (ax * s - az * c) / D; if (f > 0 && f < 1 && g >= 0 && g <= 1) cut.push(f); }
      cut.sort((p, q) => p - q); for (let m = 0, was = 0; m < cut.length; was = cut[m++]) if (cut[m] - was > 1e-4 && !wet(x + (c * (was + cut[m])) / 2, z + (s * (was + cut[m])) / 2)) { k = was; break; }
      this.d[row * N + i] = Math.floor(k * 255);
    }
    this.t.needsUpdate = true; return true;
  }
}
