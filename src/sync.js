// What other players' screens do when somebody else sets something off. Every entry gets (game, details, who, net, late).
import * as THREE from 'three';
import { MAKE, SCRAPS } from './items.js';
import { rnd, pickr, dist2 } from './util.js';
import { cutStrand, tearWeb, sprung } from './hazards.js';
import { killCritter, spawnCritter, shove } from './critters.js';

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
export const scrapOf = (n) => MAKE.scrap({ int: (a, b) => (b === 8 ? Math.max(0, n) : a + ((Math.random() * (b - a + 1)) | 0)), range: rnd, chance: (p) => Math.random() < p, pick: pickr, sign: () => (Math.random() < 0.5 ? -1 : 1), f: Math.random });
export const DO = {
  throw(g, a) { const m = a.k === 'scrap' ? scrapOf(a.s) : MAKE[a.k](a.cn || g.w.crng, a.c, a.sh); m.position.set(...a.p); g.scene.add(m); if (a.fl) g.burn(m, a.fl, true); g.thrown.push({ m, v: V(a.v), n: 0, ghost: true, item: a.k === 'scrap' ? null : a.k }); },
  shatter(g, a) { g.shatter(a.c, V(a.p)); },
  limb(g, a) { g.gush(V(a.at), 40); g.soon.push(() => g.limbFlies(a.p, V(a.at))); },
  scrap(g, a) { const m = scrapOf(a.s); m.position.set(...a.p); g.w.group.add(m); const o = { kind: 'item', item: 'scrap', pos: V(a.p), r: 0.32, mesh: m, act: 'grab', label: () => 'Pick up scrap', use: () => { g.take(o); g.give('scrap', 1); (g.scraps ??= []).push(m.scrap); } }; g.w.interactables.push(o); g.afloat(m, 'scrap', o); },
  str(g, a) { cutStrand(g.w, a.i); },
  mess(g, a) { g.spill(a.x, a.y, a.z, a.s, a.k); },
  turd(g, a) { g.turd(a.x, a.y, a.z, a.a, a.id); },
  leak(g, a, id, net) { let t = 0; g.w.anims.push((dt) => { t += dt; const q = net.others.find((o) => o.id === id && o.live); if (!q) return true; g.drops(a.k, q.x, q.y + (q.prone ? 0.15 : q.crouch ? 0.5 : 0.85), q.z, g.w.groundAt(q.x, q.z, q.y + 0.1, 0.3).y, dt); return t > 5; }); },
  fall(g, a) { g.fallFrom(a.k, a.x, a.z, a.y, { ...a, n: { y: -1 } }); },
};

// ---- things anybody can work, found again on the other side by their place in the list
const LISTS = {
  turnValve: (g) => g.w.valves, setGauge: (g) => g.w.gauges, locker: (g) => g.w.lockers, lightBarrel: (g) => g.w.barrels, breakCover: (g) => g.w.spots, tipBucket: (g) => [g.w.bucket], burstEggs: (g) => g.w.haz0, hitBoards: (g) => g.w.boards0, breakLock: (g) => g.w.L.doors.map((d) => d.door), collapse: (g) => g.w.weak0,
};
const KEEP = new Set(['turnValve', 'setGauge', 'breakCover', 'tipBucket', 'burstEggs', 'hitBoards', 'breakLock', 'collapse', 'locker']);
// Somebody else did it: it happens here, but nothing about it is felt or said.
export function muted(g, fn) {
  const s = g.s, k = ['raw', 'add', 'say', 'log', 'hurt', 'cut', 'catch', 'warm'], was = k.map((n) => Object.getOwnPropertyDescriptor(s, n)), kick = g.pl.kick; for (const n of k) s[n] = () => {};
  try { return fn(); } finally { k.forEach((n, i) => { delete s[n]; if (was[i]) Object.defineProperty(s, n, was[i]); }); g.pl.kick = kick; }
}
export function shareable(P, W) {
  for (const n of Object.keys(LISTS)) {
    const T = n === 'collapse' ? W : P, f = T[n]; if (!f) throw new Error('nothing to share: ' + n);
    T[n] = function (x, ...r) { const g = n === 'collapse' ? this.g0 : this, N = g?.net; if (N?.on && !N.quiet && !(n === 'collapse' ? x.broken : n === 'breakCover' ? x.open || !x.cover : n === 'burstEggs' || n === 'locker' ? x.dead || x.gone : n === 'hitBoards' ? !x.l.length : n === 'breakLock' ? !x.lock : n === 'tipBucket' ? x.done : n === 'lightBarrel' ? x.gone || (x.fuse && x.fuse <= r[0]) : false)) { const i = LISTS[n](g).indexOf(x); if (i >= 0) N.tell('call', { n, i, o: x.open ?? null, r: r.map((v) => (v && typeof v === 'object' ? { v: [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)] } : v)) }, KEEP.has(n)); } return f.call(this, x, ...r); };
  }
}
// Both sides build the same place from the same number, so a place in a list is a name.
export function bind(g) {
  const w = g.w; w.g0 = g; w.haz0 = w.hazards.slice(); w.haz0.forEach((h, i) => (h.hid = i)); w.critters.forEach((c, i) => (c.key = i)); w.boards0 = w.L.doors.map((d) => d.door?.boards || null); w.weak0 = [...new Set([...w.weak, ...w.cols.map((c) => c.weak).filter(Boolean)])];
}
Object.assign(DO, {
  call(g, a) {
    const x = LISTS[a.n](g)[a.i]; if (!x) return; if (a.o !== null && x.open !== undefined && x.open !== a.o) return; const r = a.r.map((v) => (v?.v ? V(v.v) : v));
    if (a.n === 'locker') x.looked = true; if (a.n === 'burstEggs') { if (x.dead) return; x.dead = true; g.w.group.remove(x.mesh); g.fx.puff(x, 8, { r: 0.6, gr: 0.58, b: 0.5, a: 0.4, s1: 0.4 }); g.a.burst({ f: 700, dur: 0.2, vol: 0.35, pos: x, sweep: 0.5 }); return; }
    muted(g, () => (a.n === 'collapse' ? g.w.collapse(x) : g[a.n](x, ...r)));
  },
  trap(g, a, id, net, late) { const h = g.w.haz0[a.i]; if (h) sprung(h, g, a.k, late); },
  web(g, a) { const h = g.w.haz0[a.i]; if (h && !h.done) tearWeb(h, g, V(a.p)); },
  box(g, a) { const q = g.w.voltage[a.i]; if (!q || q.live === false) return; muted(g, () => g.boxBlows(q, true)); },
  dead(g, a) { const c = g.w.critters.find((q) => q.key === a.k); if (!c || c.dead) return; if (c.held && g.carry === c) return; c.pup = null; c.p.set(...a.p); c.x = a.p[0]; c.y = a.p[1]; c.z = a.p[2]; killCritter(c, g.w, g); },
  took(g, a) { const c = g.w.critters.find((q) => q.key === a.k); if (c?.rider) { muted(g, () => shove(c, g)); g.s.log('Your friend picks the spider off you', 'good'); } },
  gone(g, a) { const c = g.w.critters.find((q) => q.key === a.k); if (c && !c.dead && !c.held) { c.dead = true; g.w.group.remove(c.m); } },
  born(g, a) { const c = spawnCritter(g.w, a.t, { x: a.p[0], y: a.p[1], z: a.p[2], area: g.w.areas[a.a] }, null, a.o); c.key = a.k; },
});
export function born(g, c) { c.key = `${g.net?.id || 0}-${(g.bornN = (g.bornN || 0) + 1)}`; g.net?.tell('born', { t: c.type, p: [c.x, c.y, c.z], a: g.w.areas.indexOf(c.area), k: c.key, o: { friend: c.friend, tint: c.tint, fat: c.fat } }, true); return c; }

// ---- animals: whoever is nearest one runs it, everybody else sees what that one's screen says
const f2 = (v) => +v.toFixed(2);
export function herd(net, g) {
  if (g.s.dead) return; const P = g.pl.pos, l = [], t = g.s.time;
  for (const c of g.w.critters) {
    if (c.dead || c.pup || c.hang || c.key === undefined) continue; const f = c.held ? 2 : c.rider ? 1 : c.in ? 3 : 0; if (!f && (dist2(P.x, P.z, c.x, c.z) > 13 || Math.abs(c.y - P.y) > 5)) continue;
    const q = f ? P : c.m.position, moved = !c.snt || c.sf !== f || t - c.sT > (f === 1 || f === 2 ? 0.3 : 1) || Math.abs(c.snt[0] - q.x) + Math.abs(c.snt[1] - q.y) + Math.abs(c.snt[2] - q.z) > 0.012; if (!moved) continue; c.snt = [q.x, q.y, q.z]; c.sf = f; c.sT = t;
    l.push([c.key, f, f2(q.x), +q.y.toFixed(3), f2(q.z), f2(c.vn.x), f2(c.vn.y), f2(c.vn.z), f2(c.d.x), f2(c.d.y), f2(c.d.z), f === 1 ? c.side : f === 2 ? (g.pl.body.main === 'L' || g.pl.body.main < 0 ? -1 : 1) : c.th ? f2(c.th.top) : 0]); if (l.length >= 40) break;
  }
  if (l.length) net.send({ t: 'c', id: net.id, l });
}
export function herded(net, g, m, id) {
  const q = net.others.find((o) => o.id === id), P = g.pl.pos; if (!q) return; const byKey = (g.w.critK ??= new Map()); 
  for (const e of m.l) {
    let c = byKey.get(e[0]); if (!c || c.dead) { c = g.w.critters.find((o) => o.key === e[0]); if (!c) continue; byKey.set(e[0], c); } if (c.dead || c.held || c.rider) continue; const f = e[1];
    if (!c.pup && !g.s.dead && f !== 1 && f !== 2 && dist2(P.x, P.z, c.x, c.z) < Math.min(13, dist2(q.x, q.z, e[2], e[4]) + (id < net.id ? -0.3 : 0.3))) continue; // ours: we are nearer
    c.pup = { id, f, t: g.s.time, p: [e[2], e[3], e[4]], n: [e[5], e[6], e[7]], d: [e[8], e[9], e[10]], x: e[11] }; c.air = c.th = c.web = null; c.on = null; c.in = 0; c.mad = false;
  }
}
const age0 = (c, dt) => (c.rt2 = (c.rt2 || 0) + dt);
export function puppet(c, g, dt, sync, legs, line) {
  const p = c.pup, q = g.net?.on && g.net.others.find((o) => o.id === p.id), age = g.s.time - p.t, P = g.pl.pos;
  if (!q || age > (p.f === 1 || p.f === 2 ? 1.2 : 2.6) || (!p.f && !g.s.dead && age > 0.5 && dist2(P.x, P.z, c.x, c.z) < 13 && dist2(P.x, P.z, c.x, c.z) + 0.5 < dist2(q.x, q.z, c.x, c.z))) { c.pup = null; if (p.f === 3) c.in = 5; else if (p.f) { c.n.set(0, 1, 0); c.air = new THREE.Vector3(); c.airT = 0; c.toss = true; c.home.copy(c.p); } c.t = 1; return false; }
  c.m.visible = p.f !== 3; if (p.f === 3) { c.p.set(...p.p); return true; }
  if (p.f && q.fig) {
    const F = q.fig, L = F.limbs.find((l) => l.s === (p.x < 0 ? -1 : 1)) || F.limbs[0], up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), f = new THREE.Vector3(); if (p.f === 2) F.hold = true;
    if (p.f === 1) { const u = 0.5 + 0.5 * Math.sin(age0(c, dt) * 1.1), y = f.set(0, 1, 0).applyQuaternion(L.fa.quaternion).clone(), o = up.set(L.s * 0.5, 1, 0).addScaledVector(y, -up.dot(y)).normalize(); at.copy(L.fa.position).addScaledVector(y, 0.06 + 0.15 * u).addScaledVector(o, 0.042); f.copy(y).multiplyScalar(Math.cos(c.rt2 * 1.1) > 0 ? 1 : -1); } else { at.copy(L.ha.position); at.y += 0.05; at.z -= 0.05; f.set(0, 0, -1); }
    F.g.updateMatrixWorld(true); c.p.copy(F.g.localToWorld(at)); const r = F.g.quaternion; c.n.copy(up.applyQuaternion(r)); c.d.copy(f.applyQuaternion(r)); c.vn.copy(c.n); sync(c, 1); legs(c, p.f === 1 ? 0.22 : 0.1, dt); return true;
  }
  const k = 1 - Math.exp(-dt * 12), ox = c.p.x, oz = c.p.z, oy = c.p.y, T = p.p, far = Math.abs(T[0] - ox) + Math.abs(T[1] - oy) + Math.abs(T[2] - oz); if (far > 3) c.p.set(...T); else c.p.set(ox + (T[0] - ox) * k, oy + (T[1] - oy) * k, oz + (T[2] - oz) * k); c.n.set(...p.n); c.d.set(...p.d); if (p.x > 0) line(g.w, c.p.x, c.p.y, c.p.z, c.p.x, p.x, c.p.z);
  const sp = Math.min(3, Math.hypot(c.p.x - ox, c.p.y - oy, c.p.z - oz) / Math.max(dt, 0.001)); sync(c, k); legs(c, sp, dt); return true;
}
