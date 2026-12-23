// Things you can pick up, read, eat or regret.
import * as THREE from 'three';
import { rat, spider } from './bugs.js';
import { mats } from './textures.js';
import { boxUV } from './world.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const M = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; return o; };
const cyl = (r, h, s = 14, r2 = r) => new THREE.CylinderGeometry(r2, r, h, s);
const G = (...a) => { const g = new THREE.Group(); if (a.length) g.add(...a); return g; };
const PI2 = Math.PI / 2;

export const INV = {
  battery: { name: 'Batteries', verb: 'Load into flashlight' }, can: { name: 'Canned food', verb: 'Eat' }, scrap: { name: 'Scrap', verb: 'Throw' },
  bandage: { name: 'Bandage', verb: 'Use' }, antibiotics: { name: 'Antibiotics', verb: 'Take' }, antidote: { name: 'Antidote', verb: 'Inject' },
  iodine: { name: 'Iodine', verb: 'Take' }, painkillers: { name: 'Painkillers', verb: 'Take' }, splint: { name: 'Splint', verb: 'Use' }, handcuffs: { name: 'Handcuffs', verb: 'Use on the thing' }, wrench: { name: 'Rusty wrench', verb: 'You hit with this' },
};

export { rat, spider };
export function mosquito() {
  const g = new THREE.Group(), b = mats.black, thin = (x0, y0, z0, x1, y1, z1, r) => { const a = new THREE.Vector3(x0, y0, z0), d = new THREE.Vector3(x1, y1, z1).sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r, d.length(), 5), b); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m; };
  g.add(M(new THREE.SphereGeometry(0.0062, 12, 10).scale(0.85, 1.1, 1.25), b), M(new THREE.SphereGeometry(0.0036, 10, 8), b, 0, -0.004, 0.0095), thin(0, -0.005, 0.012, 0, -0.016, 0.027, 0.0006)); for (const s of [-1, 1]) g.add(M(new THREE.SphereGeometry(0.0019, 8, 6), mats.red, s * 0.0025, -0.0032, 0.0115), thin(s * 0.001, -0.002, 0.012, s * 0.007, 0.002, 0.022, 0.0003));
  for (let i = 0; i < 8; i++) { const k = i / 7, r = 0.0033 * Math.sin(0.55 + k * 2.2) + 0.0006; g.add(M(new THREE.SphereGeometry(r, 10, 8).scale(1, 1, 1.25), i % 2 ? b : mats.bandage, 0, -0.001 - k * 0.012, -0.007 - k * 0.026)); } g.add(M(new THREE.SphereGeometry(0.0036, 10, 8).scale(0.95, 1, 2), mats.red, 0, -0.0085, -0.018, 0.4)); // the belly full of blood
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const z0 = 0.003 - i * 0.003, z1 = 0.014 - i * 0.016, z2 = 0.02 - i * 0.026, kx = 0.017 + (i === 1 ? 0.004 : 0); g.add(thin(s * 0.003, -0.003, z0, s * kx, 0.01 + i * 0.002, z1, 0.0006), thin(s * kx, 0.01 + i * 0.002, z1, s * (kx + 0.009), -0.022, z2, 0.0005), thin(s * (kx + 0.009), -0.022, z2, s * (kx + 0.016), -0.03 + (i === 2 ? 0.02 : 0), z2 - 0.006, 0.0004)); }
  const wm = new THREE.MeshBasicMaterial({ color: 0x9a9c92, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }); g.wings = [-1, 1].map((s) => { const w = new THREE.Group(); w.add(M(new THREE.CircleGeometry(0.017, 14).scale(1, 0.3, 1).translate(0.017, 0, 0).rotateX(-Math.PI / 2).rotateY(s > 0 ? 0.35 : Math.PI - 0.35), wm)); w.position.y = 0.005; g.add(w); return w; }); g.scale.setScalar(1.9); return g;
}
function scrapMesh(rng) {
  const k = rng.int(0, 3);
  if (k === 0) { const g = G(M(cyl(0.07, 0.025, 12), mats.dRust, 0, 0.013, 0)); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; g.add(M(new THREE.BoxGeometry(0.022, 0.024, 0.03), mats.dRust, Math.cos(a) * 0.075, 0.013, Math.sin(a) * 0.075, 0, -a + PI2, 0)); } return g; }
  if (k === 1) return G(M(cyl(0.022, 0.24, 10), mats.dRust, 0, 0.022, 0, 0, 0, PI2), M(cyl(0.032, 0.04, 10), mats.dRust, 0.1, 0.03, 0, 0, 0, PI2));
  if (k === 2) return G(M(boxUV(0.2, 0.01, 0.13), mats.dPlate, 0, 0.02, 0, 0.12, 0.4, 0.1), M(boxUV(0.12, 0.01, 0.1), mats.dRust, 0.05, 0.035, 0.03, -0.2, 1, 0));
  const g = G(); for (let i = 0; i < 5; i++) g.add(M(cyl(0.008, 0.05, 6), mats.dRust, rng.range(-0.06, 0.06), 0.012, rng.range(-0.06, 0.06), PI2, 0, rng.range(0, 3)), M(cyl(0.015, 0.01, 6), mats.steel, rng.range(-0.07, 0.07), 0.006, rng.range(-0.07, 0.07))); return g;
}
const bottle = (m) => G(M(cyl(0.026, 0.06), m, 0, 0.03, 0), M(cyl(0.024, 0.018), mats.white, 0, 0.069, 0), M(cyl(0.0265, 0.03), mats.white, 0, 0.03, 0));
export const cuffs = () => { const t = () => new THREE.TorusGeometry(0.036, 0.006, 8, 22), g = G(M(t(), mats.steel, -0.055, 0.008, 0, PI2), M(t(), mats.steel, 0.055, 0.012, 0.01, PI2, 0.1)); for (const s of [-1, 1]) g.add(M(new THREE.BoxGeometry(0.022, 0.014, 0.024), mats.steel, s * 0.022, 0.01, 0)); g.add(M(new THREE.TorusGeometry(0.007, 0.002, 6, 10), mats.steel, 0, 0.01, 0, 0.5)); return g; };
export const MAKE = {
  battery: () => G(...[-0.02, 0.02].flatMap((x) => [M(cyl(0.015, 0.055), mats.black, x, 0.015, 0, PI2), M(cyl(0.0152, 0.018), mats.brass, x, 0.015, -0.019, PI2), M(cyl(0.005, 0.006), mats.steel, x, 0.015, -0.031, PI2)])),
  can: () => G(M(cyl(0.038, 0.1, 18), mats.steel, 0, 0.05, 0), M(cyl(0.0385, 0.07, 18), mats.red, 0, 0.05, 0), M(cyl(0.04, 0.005, 18), mats.steel, 0, 0.1, 0)),
  scrap: scrapMesh, bandage: () => G(M(cyl(0.035, 0.06, 18), mats.bandage, 0, 0.035, 0, 0, 0, PI2)),
  antibiotics: () => bottle(mats.orange), iodine: () => bottle(mats.brass), painkillers: () => bottle(mats.blue),
  antidote: () => G(M(cyl(0.011, 0.09), mats.green, 0, 0.012, 0, 0, 0, PI2), M(cyl(0.003, 0.05, 6), mats.steel, 0.065, 0.012, 0, 0, 0, PI2), M(cyl(0.006, 0.04), mats.white, -0.06, 0.012, 0, 0, 0, PI2)),
  splint: () => G(M(boxUV(0.04, 0.012, 0.34), mats.dWood, -0.03, 0.01, 0), M(boxUV(0.04, 0.012, 0.34), mats.dWood, 0.03, 0.01, 0), M(boxUV(0.12, 0.02, 0.03), mats.bandage, 0, 0.014, 0.1), M(boxUV(0.12, 0.02, 0.03), mats.bandage, 0, 0.014, -0.1)),
  handcuffs: cuffs,
  respirator: () => { const f = new THREE.SphereGeometry(0.075, 16, 12); f.scale(1, 0.75, 0.8); return G(M(f, mats.rubber, 0, 0.055, 0), ...[-1, 1].map((s) => M(cyl(0.034, 0.03), mats.steel, s * 0.062, 0.045, -0.04, 1.1, 0, s * 0.8))); },
  note: () => { const g = new THREE.PlaneGeometry(0.2, 0.26, 12, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.007 * Math.sin(p.getX(i) * 30 + p.getY(i) * 22) + 0.004 * Math.sin(p.getX(i) * 71 - p.getY(i) * 58) + (Math.abs(p.getX(i)) > 0.09 ? 0.012 * Math.abs(p.getY(i) * 6) : 0)); g.computeVertexNormals(); return G(M(g, mats.paper, 0, 0.014, 0, -PI2)); },
  rat: () => rat(true), deadtar: () => spider('tarantula', true), deadspider: () => spider(false, true), deadbig: () => spider(true, true),
  garbage: (r) => { const b = new THREE.IcosahedronGeometry(0.2, 3), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.09 * Math.sin(x * 31 + y * 17) + 0.07 * Math.sin(z * 41 + x * 9); p.setXYZ(i, x * k, y * 0.8 * k, z * k); } b.computeVertexNormals(); return G(M(b, mats.trash, 0, 0.15, 0), M(cyl(0.02, 0.07, 8, 0.05), mats.trash, 0, 0.33, 0), M(cyl(0.033, 0.1), mats.dRust, 0.27, 0.034, 0.08, PI2, 0, 0.6), M(boxUV(0.12, 0.08, 0.1), mats.dWood, -0.24, 0.04, 0.14, 0, r.range(0, 3), 0)); },
  wrench: () => { const g = new THREE.Group(), jaw = new THREE.TorusGeometry(0.026, 0.0095, 6, 14, 4.3).rotateX(Math.PI / 2).rotateY(2.5); g.add(M(boxUV(0.022, 0.011, 0.2), mats.dRust, 0, 0.012, 0), M(jaw, mats.dRust, 0, 0.012, -0.122), M(new THREE.TorusGeometry(0.018, 0.008, 6, 14).rotateX(Math.PI / 2), mats.dRust, 0, 0.012, 0.112)); return G(g); },
  poop: () => G(...[0, 1, 2].map((i) => M(new THREE.TorusGeometry(0.045 - i * 0.014, 0.021 - i * 0.003, 8, 16), mats.poop, 0, 0.02 + i * 0.024, 0, PI2)), M(new THREE.ConeGeometry(0.012, 0.03, 8), mats.poop, 0, 0.085, 0)),
  carbattery: () => G(M(boxUV(0.26, 0.17, 0.17), mats.black, 0, 0.085, 0), M(cyl(0.014, 0.03), mats.steel, -0.08, 0.185, -0.04), M(cyl(0.014, 0.03), mats.brass, 0.08, 0.185, -0.04), M(boxUV(0.1, 0.003, 0.05), mats.acid, 0.03, 0.172, 0.04)),
  bucket: () => { const g = G(M(new THREE.CylinderGeometry(0.15, 0.115, 0.27, 20, 1, true), mats.dRustD, 0, 0.135, 0), M(new THREE.CircleGeometry(0.135, 20), mats.puddle, 0, 0.2, 0, -PI2), M(new THREE.TorusGeometry(0.15, 0.006, 6, 24), mats.dRust, 0, 0.27, 0, PI2)); g.add(M(new THREE.CircleGeometry(0.133, 20), mats.poop, 0, 0.19, 0, -PI2)); return g; },
  needle: () => G(M(cyl(0.007, 0.07, 8), mats.white, 0, 0.008, 0, 0, 0, PI2), M(cyl(0.0012, 0.035, 4), mats.steel, 0.052, 0.008, 0, 0, 0, PI2), M(cyl(0.01, 0.004, 8), mats.white, -0.04, 0.008, 0, 0, 0, PI2)),
  // glass syringe: something still in it, or snapped in half
  syringe: (broken, col) => { const g = G(M(cyl(0.0085, broken ? 0.04 : 0.07, 10), mats.glass, broken ? 0.012 : 0, 0.0095, 0, 0, 0, PI2), M(cyl(0.0014, 0.035, 4), mats.steel, 0.052, 0.0095, 0, 0, 0, PI2), M(cyl(0.0035, 0.04, 6), mats.steel, -0.05, 0.0095, broken ? 0.02 : 0, 0, broken ? 0.7 : 0, PI2), M(cyl(0.011, 0.004, 8), mats.steel, -0.072, 0.0095, broken ? 0.036 : 0, 0, broken ? 0.7 : 0, PI2)); if (col) g.add(M(cyl(0.0068, broken ? 0.022 : 0.04, 8), mats[col], 0.012, 0.0095, 0, 0, 0, PI2)); if (broken) for (let i = 0; i < 4; i++) g.add(M(new THREE.TetrahedronGeometry(0.006), mats.glass, -0.02 - i * 0.008, 0.004, (i - 1.5) * 0.013, i, i * 2, 0)); return g; },
  shotgun: () => G(M(cyl(0.011, 0.7, 10), mats.steel, -0.012, 0, -0.25, PI2), M(cyl(0.011, 0.7, 10), mats.steel, 0.012, 0, -0.25, PI2), M(boxUV(0.05, 0.06, 0.16), mats.dRust, 0, -0.01, 0.16), M(boxUV(0.035, 0.05, 0.3), mats.dWood, 0, -0.045, 0.36, 0.22), M(boxUV(0.04, 0.035, 0.2), mats.dWood, 0, -0.025, -0.05), M(new THREE.TorusGeometry(0.02, 0.003, 5, 12), mats.steel, 0, -0.045, 0.17, 0, PI2)),
};
