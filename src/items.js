// Things you can pick up, read, eat or regret.
import * as THREE from 'three';
import { mats } from './textures.js';
import { boxUV } from './world.js';

const M = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; return o; };
const cyl = (r, h, s = 14, r2 = r) => new THREE.CylinderGeometry(r2, r, h, s);
const G = (...a) => { const g = new THREE.Group(); if (a.length) g.add(...a); return g; };
const PI2 = Math.PI / 2;

export const INV = {
  battery: { name: 'Batteries', verb: 'Load into flashlight' }, can: { name: 'Canned food', verb: 'Eat' }, scrap: { name: 'Scrap', verb: 'Throw' },
  bandage: { name: 'Bandage', verb: 'Use' }, antibiotics: { name: 'Antibiotics', verb: 'Take' }, antidote: { name: 'Antidote', verb: 'Inject' },
  iodine: { name: 'Iodine', verb: 'Take' }, painkillers: { name: 'Painkillers', verb: 'Take' }, splint: { name: 'Splint', verb: 'Use' }, handcuffs: { name: 'Handcuffs', verb: 'Use on the thing' },
};

export function rat(dead = true) {
  const b = new THREE.SphereGeometry(0.05, 14, 10); b.scale(0.85, 0.8, 1.9); const g = G(M(b, mats.fur, 0, 0.045, 0));
  const h = new THREE.SphereGeometry(0.03, 12, 8); h.scale(0.9, 0.85, 1.5); g.add(M(h, mats.fur, 0, 0.045, -0.105)); g.add(M(new THREE.SphereGeometry(0.006, 6, 5), mats.skin, 0, 0.043, -0.15));
  for (const s of [-1, 1]) { g.add(M(new THREE.CircleGeometry(0.015, 10), mats.skin, s * 0.02, 0.072, -0.09, -0.2)); g.add(M(new THREE.SphereGeometry(0.0045, 6, 5), mats.black, s * 0.02, 0.055, -0.125)); for (const z of [-0.05, 0.055]) g.add(M(cyl(0.007, 0.05, 6), mats.skin, s * 0.045, dead ? 0.03 : 0.018, z, 0, 0, dead ? 1.2 * s : 0.2 * s)); }
  const c = new THREE.CatmullRomCurve3([0, 0.06, 0.12, 0.18].map((t, i) => new THREE.Vector3(Math.sin(i * 1.3) * 0.025, 0.022, 0.085 + t))); g.add(M(new THREE.TubeGeometry(c, 10, 0.0055, 5), mats.skin));
  if (dead) { g.rotation.z = 1.35; g.position.y = 0.03; } return G(g);
}
export function spider(big, dead = false) {
  const k = big ? 1 : 0.2, m = big ? mats.spiderBig : mats.spider, g = new THREE.Group(), ab = new THREE.SphereGeometry(0.13 * k, 14, 10); ab.scale(1, 0.85, 1.3); g.add(M(ab, m, 0, 0.15 * k, 0.16 * k)); g.add(M(new THREE.SphereGeometry(0.075 * k, 12, 8), m, 0, 0.13 * k, -0.03 * k));
  if (big) { for (const [x, y] of [[-0.02, 0.17], [0.02, 0.17], [-0.045, 0.155], [0.045, 0.155]]) g.add(M(new THREE.SphereGeometry(0.009, 6, 5), mats.red, x, y, -0.088)); for (const s of [-1, 1]) g.add(M(new THREE.ConeGeometry(0.01, 0.05, 6), mats.black, s * 0.02, 0.095, -0.095, Math.PI)); g.add(M(new THREE.OctahedronGeometry(0.035), mats.red, 0, 0.255, 0.16)); }
  g.legs = [];
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const l = new THREE.Group(); l.position.set(s * 0.05 * k, 0.13 * k, (-0.07 + i * 0.04) * k); l.rotation.y = s * (0.75 - i * 0.5); l.base = l.rotation.y; const u = M(cyl(0.011 * k, 0.2 * k, 6, 0.014 * k), m, s * 0.08 * k, 0.055 * k, 0, 0, 0, -s * 1.0), d = M(cyl(0.005 * k, 0.28 * k, 6, 0.011 * k), m, s * 0.215 * k, -0.015 * k, 0, 0, 0, s * 0.42); l.add(u, d); l.phase = i * 1.7 + (s > 0 ? 2.4 : 0); if (dead) { l.rotation.z = s * 0.9; } g.add(l); g.legs.push(l); }
  if (dead) { g.rotation.z = Math.PI; g.position.y = 0.27 * k; return G(g); } return g;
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
  note: () => { const g = new THREE.PlaneGeometry(0.2, 0.26, 6, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.006 * Math.sin(p.getX(i) * 30 + p.getY(i) * 22)); g.computeVertexNormals(); return G(M(g, mats.paper, 0, 0.014, 0, -PI2)); },
  rat: () => rat(true), deadspider: () => spider(false, true), deadbig: () => spider(true, true),
  garbage: (r) => { const b = new THREE.IcosahedronGeometry(0.2, 3), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.09 * Math.sin(x * 31 + y * 17) + 0.07 * Math.sin(z * 41 + x * 9); p.setXYZ(i, x * k, y * 0.8 * k, z * k); } b.computeVertexNormals(); return G(M(b, mats.trash, 0, 0.15, 0), M(cyl(0.02, 0.07, 8, 0.05), mats.trash, 0, 0.33, 0), M(cyl(0.033, 0.1), mats.dRust, 0.27, 0.034, 0.08, PI2, 0, 0.6), M(boxUV(0.12, 0.08, 0.1), mats.dWood, -0.24, 0.04, 0.14, 0, r.range(0, 3), 0)); },
  poop: () => G(...[0, 1, 2].map((i) => M(new THREE.TorusGeometry(0.045 - i * 0.014, 0.021 - i * 0.003, 8, 16), mats.poop, 0, 0.02 + i * 0.024, 0, PI2)), M(new THREE.ConeGeometry(0.012, 0.03, 8), mats.poop, 0, 0.085, 0)),
  carbattery: () => G(M(boxUV(0.26, 0.17, 0.17), mats.black, 0, 0.085, 0), M(cyl(0.014, 0.03), mats.steel, -0.08, 0.185, -0.04), M(cyl(0.014, 0.03), mats.brass, 0.08, 0.185, -0.04), M(boxUV(0.1, 0.003, 0.05), mats.acid, 0.03, 0.172, 0.04)),
  bucket: () => { const g = G(M(new THREE.CylinderGeometry(0.15, 0.115, 0.27, 20, 1, true), mats.dRustD, 0, 0.135, 0), M(new THREE.CircleGeometry(0.135, 20), mats.puddle, 0, 0.2, 0, -PI2), M(new THREE.TorusGeometry(0.15, 0.006, 6, 24), mats.dRust, 0, 0.27, 0, PI2)); g.add(M(new THREE.CircleGeometry(0.133, 20), mats.poop, 0, 0.19, 0, -PI2)); return g; },
  needle: () => G(M(cyl(0.007, 0.07, 8), mats.white, 0, 0.008, 0, 0, 0, PI2), M(cyl(0.0012, 0.035, 4), mats.steel, 0.052, 0.008, 0, 0, 0, PI2), M(cyl(0.01, 0.004, 8), mats.white, -0.04, 0.008, 0, 0, 0, PI2)),
};
