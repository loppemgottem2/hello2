// What other players' screens do when somebody else sets something off. Every entry gets (game, details, who, net, late).
import * as THREE from 'three';
import { MAKE, SCRAPS } from './items.js';
import { rnd, pickr } from './util.js';
import { cutStrand } from './hazards.js';

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
export const scrapOf = (n) => MAKE.scrap({ int: (a, b) => (b === 8 ? Math.max(0, n) : a + ((Math.random() * (b - a + 1)) | 0)), range: rnd, chance: (p) => Math.random() < p, pick: pickr, sign: () => (Math.random() < 0.5 ? -1 : 1), f: Math.random });
export const DO = {
  throw(g, a) { const m = a.k === 'scrap' ? scrapOf(a.s) : MAKE[a.k](g.w.crng); m.position.set(...a.p); g.scene.add(m); g.thrown.push({ m, v: V(a.v), n: 0, ghost: true, item: a.k === 'scrap' ? null : a.k }); },
  scrap(g, a) { const m = scrapOf(a.s); m.position.set(...a.p); g.w.group.add(m); const o = { kind: 'item', item: 'scrap', pos: V(a.p), r: 0.32, mesh: m, act: 'grab', label: () => 'Pick up scrap', use: () => { g.take(o); g.give('scrap', 1); (g.scraps ??= []).push(m.scrap); } }; g.w.interactables.push(o); },
  str(g, a) { cutStrand(g.w, a.i); },
  mess(g, a) { g.spill(a.x, a.y, a.z, a.s, a.k); },
  turd(g, a) { g.turd(a.x, a.y, a.z, a.a, a.id); },
  leak(g, a, id, net) { let t = 0; g.w.anims.push((dt) => { t += dt; const q = net.others.find((o) => o.id === id && o.live); if (!q) return true; g.drops(a.k, q.x, q.y + (q.prone ? 0.15 : q.crouch ? 0.5 : 0.85), q.z, g.w.groundAt(q.x, q.z, q.y + 0.1, 0.3).y, dt); return t > 5; }); },
  fall(g, a) { g.fallFrom(a.k, a.x, a.z, a.y, { ...a, n: { y: -1 } }); },
};
