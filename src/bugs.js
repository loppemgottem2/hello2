// Models of the small animals: every spider, the rats, leeches and maggots. Each is a few merged meshes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mats } from './textures.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const flatten = (l) => mergeGeometries(l.map((g) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; }));
const M = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };

// ab: belly, th: chest, legs: lengths front to back, knee: how high they arch, r: thickness. Metres, before `k`.
const SPEC = {
  small: { k: 0.8, ab: [0.017, 0.015, 0.024], ay: 0.026, th: [0.012, 0.008, 0.015], legs: [0.105, 0.08, 0.066, 0.095], knee: 0.054, r: 0.0034 },
  big: { k: 1.45, ab: [0.0265, 0.0265, 0.03], ay: 0.034, th: [0.0125, 0.008, 0.0155], legs: [0.115, 0.082, 0.066, 0.1], knee: 0.056, r: 0.0026, red: true },
  daddy: { k: 1.05, ab: [0.0066, 0.006, 0.0115], ay: 0.034, th: [0.005, 0.0045, 0.006], legs: [0.17, 0.145, 0.13, 0.155], knee: 0.088, r: 0.00085 },
  tarantula: { k: 1.5, ab: [0.022, 0.0185, 0.029], ay: 0.026, th: [0.0165, 0.0105, 0.0195], legs: [0.092, 0.08, 0.078, 0.094], knee: 0.043, r: 0.0058, hair: true },
};
const cache = {};
function parts(type) {
  if (cache[type]) return cache[type]; const S = SPEC[type], k = S.k, H = S.hair, sph = (x, y, z, a, b, c) => new THREE.SphereGeometry(1, 16, 12).scale(a * k, b * k, c * k).translate(x * k, y * k, z * k), body = [], ty = S.ay * 0.82 + (H ? 0.003 : 0), az = S.ab[2] + 0.004;
  body.push(sph(0, S.ay, az, ...S.ab), sph(0, ty, -S.th[2] * 0.6, ...S.th), sph(0, ty + S.th[1] * 0.35, -S.th[2] * 1.45, S.th[0] * 0.6, S.th[1] * 0.75, S.th[2] * 0.4));
  for (const s of [-1, 1]) { const w = S.th[0]; body.push(new THREE.ConeGeometry(w * 0.2 * k, w * 1.05 * k, 6).rotateX(Math.PI - 0.3).translate(s * w * 0.34 * k, (ty - S.th[1] * 0.6) * k, -S.th[2] * 1.7 * k)); limb(body, [V(s * w * 0.6, ty, -S.th[2] * 1.4), V(s * w * 0.95, ty + w * 0.5, -S.th[2] * 2.1), V(s * w * 0.8, ty * 0.35, -S.th[2] * 2.7)], S.r * 0.75, k, H ? 0.75 : 0.4); }
  for (const s of [-1, 1]) body.push(sph(s * S.ab[0] * 0.16, S.ay * 0.95, az + S.ab[2] * 1.05, S.ab[0] * 0.1, S.ab[0] * 0.1, S.ab[2] * 0.2));
  if (H) for (let i = 0; i < 230; i++) { const a = i * 2.399, y = 1 - (i / 229) * 1.9, q = Math.sqrt(Math.max(0, 1 - y * y)), n = V(Math.cos(a) * q, y, Math.sin(a) * q), c = i % 3 ? [0, S.ay, az, S.ab] : [0, ty, -S.th[2] * 0.6, S.th], l = 0.006 + (i % 7) * 0.0009; body.push(new THREE.ConeGeometry(0.00035 * k, l * k, 3).translate(0, (l * k) / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, n.clone().add(V(0, 0.1, 0.45)).normalize())).translate(n.x * c[3][0] * k, (c[1] + n.y * c[3][1]) * k, (c[2] + n.z * c[3][2]) * k)); }
  const red = S.red ? flatten([new THREE.ConeGeometry(0.0085 * k, 0.013 * k, 4).rotateX(Math.PI / 2).translate(0, 0.0082 * k, 0.029 * k), new THREE.ConeGeometry(0.0085 * k, 0.013 * k, 4).rotateX(-Math.PI / 2).translate(0, 0.0082 * k, 0.041 * k), ...[0.028, 0.042, 0.054].map((z, i) => new THREE.SphereGeometry((0.0042 - i * 0.0007) * k, 8, 6).scale(0.8, 0.35, 1.5).translate(0, (0.0603 - i * i * 0.0032) * k, z * k))]) : null;
  const sets = [[], []], bands = [];
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const t = [0.95, 0.3, -0.35, -1.0][i], L = S.legs[i], c = Math.cos(t) * s, f = -Math.sin(t), at = (u, y) => V(S.th[0] * 0.6 * s + c * L * u, y, (-0.012 + i * 0.006) * (H ? 1.4 : 1) + f * L * u), P = [at(0, ty), at(0.3, S.knee), at(0.64, S.knee * (H ? 0.7 : 0.56)), at(1, 0.0008)], q = sets[(i + (s > 0 ? 1 : 0)) & 1];
    limb(q, P, S.r, k, H ? 0.62 : 0.22, H);
    if (H) for (const u of [1, 2]) { const p = P[u]; bands.push([(i + (s > 0 ? 1 : 0)) & 1, new THREE.SphereGeometry(S.r * 1.12 * k, 8, 6).translate(p.x * k, p.y * k, p.z * k)]); }
  }
  return (cache[type] = { body: flatten(body), red, sets: sets.map((q) => flatten(q)), bands: H ? [0, 1].map((n) => flatten(bands.filter((b) => b[0] === n).map((b) => b[1]))) : null });
}
function limb(out, P, r, k, end, hair) {
  const n = P.length - 1; for (let i = 0; i < n; i++) {
    const a = P[i].clone().multiplyScalar(k), d = P[i + 1].clone().multiplyScalar(k).sub(a), l = d.length(), r0 = r * k * (1 - (1 - end) * (i / n)), r1 = r * k * (1 - (1 - end) * ((i + 1) / n)), q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize());
    out.push(new THREE.CylinderGeometry(r1, r0, l, 6, 1).translate(0, l / 2, 0).applyQuaternion(q).translate(a.x, a.y, a.z)); if (i) out.push(new THREE.SphereGeometry(r0 * 1.05, 6, 5).translate(a.x, a.y, a.z));
    if (hair) for (let j = 0; j < 9; j++) { const t = (j + 0.5) / 9, g = j * 2.4, o = V(Math.cos(g), 0.5, Math.sin(g)).normalize(); out.push(new THREE.ConeGeometry(0.0003 * k, 0.0055 * k, 3).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, o)).translate(o.x * r0, l * t, o.z * r0).applyQuaternion(q).translate(a.x, a.y, a.z)); }
  }
}
const skin = (type, tint) => (type === 'tarantula' ? mats['tar_' + (tint || 'brown')] : type === 'big' ? mats.spiderBig : type === 'daddy' ? mats.daddy : mats.spider);
export function spider(type, dead = false, tint) {
  type = type === true ? 'big' : type || 'small'; const P = parts(type), m = skin(type, tint), g = new THREE.Group(); g.add(M(P.body, m)); if (P.red) g.add(M(P.red, mats.widow));
  g.sets = P.sets.map((q, i) => { const l = P.bands ? new THREE.Group().add(M(q, m), M(P.bands[i], mats['tarb_' + (tint || 'brown')])) : M(q, m); g.add(l); if (dead) l.scale.set(0.55, 1.1, 0.55); return l; }); g.keep = true;
  if (dead) { g.rotation.z = Math.PI; g.position.y = SPEC[type].ay * SPEC[type].k * 1.9; const o = new THREE.Group(); o.add(g); return o; } return g;
}
let crowdG = null; // one still spider in a single mesh, for the rooms with hundreds of legs in them
export const crowdGeo = () => {
  if (crowdG) return crowdG; const l = [new THREE.SphereGeometry(1, 7, 5).scale(0.0145, 0.013, 0.02).translate(0, 0.02, 0.023), new THREE.SphereGeometry(1, 6, 4).scale(0.0095, 0.007, 0.013).translate(0, 0.017, -0.008)], bar = (a, b, r0, r1) => { const d = b.clone().sub(a), n = d.length(); return new THREE.CylinderGeometry(r1, r0, n, 3, 1, true).translate(0, n / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())).translate(a.x, a.y, a.z); };
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const t = [0.95, 0.3, -0.35, -1.0][i], L = [0.08, 0.062, 0.055, 0.074][i], c = Math.cos(t) * s * L, f = -Math.sin(t) * L, o = -0.01 + i * 0.005, k = V(c * 0.42, 0.042, o + f * 0.42); l.push(bar(V(0, 0.018, o), k, 0.0026, 0.0024), bar(k, V(c, 0.0005, o + f), 0.0024, 0.0008)); }
  return (crowdG = flatten(l));
};

const RG = {};
export function rat(dead = true, fat = false) {
  const key = fat ? 'f' : 'n'; if (!RG[key]) {
    const w = fat ? 1.45 : 1, fur = [], sk = [], bl = [], b = new THREE.SphereGeometry(0.05, 16, 12); b.scale(0.85 * w, 0.8 * (fat ? 1.25 : 1), 1.9 * (fat ? 1.08 : 1)); fur.push(b.translate(0, fat ? 0.055 : 0.045, 0)); if (fat) fur.push(new THREE.SphereGeometry(0.05, 14, 10).scale(1.4, 0.95, 1.2).translate(0, 0.046, 0.035));
    fur.push(new THREE.SphereGeometry(0.03, 12, 8).scale(0.9, 0.85, 1.5).translate(0, 0.045, -0.105), new THREE.ConeGeometry(0.016, 0.04, 8).rotateX(-Math.PI / 2).translate(0, 0.041, -0.148)); sk.push(new THREE.SphereGeometry(0.0055, 6, 5).translate(0, 0.043, -0.167));
    for (const s of [-1, 1]) { sk.push(new THREE.SphereGeometry(0.015, 10, 6).scale(1, 1, 0.25).rotateX(-0.2).translate(s * 0.021, 0.073, -0.09)); bl.push(new THREE.SphereGeometry(0.0045, 6, 5).translate(s * 0.02, 0.055, -0.127)); for (const z of [-0.055, 0.055]) sk.push(new THREE.CylinderGeometry(0.005, 0.008, 0.05, 6).rotateZ(0.25 * s).translate(s * 0.042 * w, 0.022, z), new THREE.SphereGeometry(0.008, 6, 4).scale(1, 0.4, 1.7).translate(s * 0.047 * w, 0.003, z - 0.006)); }
    sk.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 0.06, 0.12, 0.18, 0.23].map((t, i) => V(Math.sin(i * 1.3) * 0.025, 0.022 - i * 0.003, 0.085 + t))), 14, 0.0048, 5)); RG[key] = [flatten(fur), flatten(sk), flatten(bl)];
  }
  const g = new THREE.Group(), i = new THREE.Group(); i.add(M(RG[key][0], fat ? mats.furDark : mats.fur), M(RG[key][1], mats.skin), M(RG[key][2], mats.black)); g.add(i); if (dead) { i.rotation.z = 1.35; i.position.y = 0.035; } if (fat) i.scale.setScalar(1.25); return g;
}
