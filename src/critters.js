// Spiders that walk on anything, rats, flies and mosquitoes.
import * as THREE from 'three';
import { mats } from './textures.js';
import { mosquito } from './items.js';
import { rat, spider, crowdGeo } from './bugs.js';
import { nearify } from './player.js';
import { clamp, dist2, rnd } from './util.js';
import { puppet } from './sync.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

// near: how close you must get before it may come. bold: how readily. dmg, poison, cut: one bite.
export const KIND = {
  small: { name: 'spider', hp: 1, dmg: 0.7, poison: 1.5, cut: 0.6, near: 0.42, bold: 0.5, chase: 1.15, walk: 0.2, run: 1.9, eat: [6, { gut: 0.08 }, 'Bitter, and it pops.', { poison: 3, mental: 4 }] },
  daddy: { name: 'daddy long legs', hp: 1, dmg: 0, poison: 0, cut: 0, near: 0, bold: 0, chase: 0.8, walk: 0.24, run: 1.3, eat: [2, {}, 'Mostly legs.', { mental: 3 }] },
  big: { name: 'black widow', hp: 2, dmg: 3.6, poison: 9, cut: 1.6, near: 0.85, bold: 1, chase: 1.7, walk: 0.18, run: 2.3, eat: [16, { gut: 0.3 }, 'The legs crunch. Your tongue goes numb.', { poison: 20, mental: 10 }] },
  tarantula: { name: 'tarantula', hp: 3, dmg: 3, poison: 3, cut: 2, near: 0.75, bold: 0.7, chase: 1.4, walk: 0.13, run: 1.9, eat: [24, { gut: 0.12 }, 'Hairs stick in your throat. The body is mostly meat.', { mental: 8 }] },
  rat: { name: 'rat', hp: 1 },
};
export const TINTS = ['brown', 'brown', 'brown', 'black', 'black', 'black', 'blue', 'blue', 'red', 'red'];
const called = (c) => (c.tint === 'red' ? 'red tarantula' : c.type === 'rat' ? (c.huge ? 'huge rat' : c.fat ? 'fat rat' : c.mouse ? 'mouse' : 'rat') : KIND[c.type].name);
const sized = (m, c) => { m.children[0].scale.multiplyScalar(c.huge ? 1.75 : c.mouse ? 0.62 : 1); return m; };
const model = (c) => (c.type === 'rat' ? sized(rat(false, c.fat), c) : spider(c.type, false, c.tint));
export function spawnCritter(w, type, p, n = null, o = {}) {
  const R = () => (w.crng ? w.crng.f() : Math.random()), r2 = () => R() * 2 - 1; const pos = V(p.x, p.y, p.z), N = n ? n.clone() : UP.clone(), d = V(r2(), r2(), r2()); d.addScaledVector(N, -d.dot(N)); if (d.lengthSq() < 1e-3) d.set(N.y, N.z, N.x); d.normalize();
  const c = { type, x: p.x, y: p.y, z: p.z, p: pos, n: N, d, area: p.area, t: R() * 3, hp: KIND[type].hp, home: pos.clone(), bite: 1, sp: 0, gait: R() * 9, q: new THREE.Quaternion(), vn: N.clone(), bold: 0.4 + R() * 1.2, calm: 0, id: (w.critN = (w.critN || 0) + 1) };
  if (type === 'tarantula') c.tint = o.tint || TINTS[(R() * TINTS.length) | 0]; if (type === 'rat') { c.fat = o.fat ?? R() < 0.28; c.mean = R() < 0.12; c.mouse = !c.fat && R() < 0.45; c.huge = !c.mouse && R() < 0.1; if (c.fat) c.hp = 2; if (c.huge) c.hp += 2; } else c.friend = o.friend ?? (type === 'daddy' ? R() < 0.7 : R() < 0.22);
  c.m = model(c); w.group.add(c.m); sync(c, 1); w.critters.push(c); return c;
}
// Start somewhere on a wall, a ceiling or the floor of an area.
export function spawnClimber(w, type, area, rng, near = null) {
  for (let i = 0; i < 12; i++) { const s = near ? { x: near.x, z: near.z } : w.freeSpot(area, 0.15, { mark: false, tries: 10, allowReserved: true }); if (!s) return null; const o = V(s.x, near ? near.y : area.y + rng.range(0.4, 2.4), s.z), d = V(rng.range(-1, 1), rng.range(-0.5, 1), rng.range(-1, 1)).normalize(), r = w.ray(o, d, 5); if (r && !r.c.gallery) return spawnCritter(w, type, { ...r.p, area }, r.n); } return null;
}
const mx = new THREE.Matrix4(), ax = V(), qa = new THREE.Quaternion();
function sync(c, k) {
  c.x = c.p.x; c.y = c.p.y; c.z = c.p.z; const pos = c.m.position.copy(c.p); let n = c.n; const P = c.on?.pipe, R = c.on; // round things have square colliders: sit on the curve instead
  if (P) { const a = V().subVectors(c.p, P.p), al = a.dot(P.d); a.addScaledVector(P.d, -al); if (a.lengthSq() > 1e-4) { a.normalize(); pos.copy(P.p).addScaledVector(P.d, al).addScaledVector(a, P.r); n = a; } } else if (R?.r && Math.abs(c.n.y) < 0.5) { const a = V(c.p.x - R.cx, 0, c.p.z - R.cz).normalize(); pos.x = R.cx + a.x * R.r; pos.z = R.cz + a.z * R.r; n = a; }
  c.vn.lerp(n, k).normalize(); const f = c.d.clone().addScaledVector(c.vn, -c.d.dot(c.vn)); if (f.lengthSq() < 1e-4) return; f.normalize(); ax.crossVectors(c.vn, f.negate()); mx.makeBasis(ax, c.vn, f); qa.setFromRotationMatrix(mx); c.m.quaternion.slerp(qa, k);
}
const pass = (c) => c.mat === 'flesh';
// One step over any surface: up walls met head on, around edges, never through anything.
export function crawl(c, w, step) {
  const { p, n, d } = c, o = p.clone().addScaledVector(n, 0.045); d.addScaledVector(n, -d.dot(n)); if (d.lengthSq() < 1e-5) d.set(n.y, n.z, n.x).addScaledVector(n, -(n.x * n.y + n.y * n.z + n.z * n.x)); d.normalize();
  const h = w.ray(o, d, step + 0.045, pass); if (h) { const old = n.clone(); p.copy(h.p); n.copy(h.n); d.copy(old).addScaledVector(n, -old.dot(n)); if (d.lengthSq() < 1e-4) d.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); d.addScaledVector(n, -d.dot(n)).normalize(); c.on = h.c; return true; }
  const q = o.clone().addScaledVector(d, step), g = w.ray(q, n.clone().negate(), 0.13, pass); if (g) { p.copy(g.p); n.copy(g.n); c.on = g.c; return true; }
  const e = q.clone().addScaledVector(n, -0.1), k = w.ray(e, d.clone().negate(), step + 0.16, pass); if (k) { const old = n.clone(); p.copy(k.p); n.copy(k.n); d.copy(old).negate(); c.on = k.c; return true; }
  d.negate(); return false;
}
// Turn towards a direction at a limited rate; returns how much of it lies along the surface.
function steer(c, to, dt, rate = 7) {
  const L = to.length() || 1, t = to.clone().addScaledVector(c.n, -to.dot(c.n)), l = t.length(); if (l < 1e-3) return 0; t.divideScalar(l); const a = c.d.angleTo(t), m = rate * dt; if (a <= m) c.d.copy(t); else { const x = V().crossVectors(c.d, t); if (x.lengthSq() < 1e-6) x.copy(c.n); c.d.applyAxisAngle(x.normalize(), m); } c.d.addScaledVector(c.n, -c.d.dot(c.n)); if (c.d.lengthSq() < 1e-6) c.d.copy(t); c.d.normalize(); return l / L;
}
const turn = (c, a) => c.d.applyAxisAngle(c.n, a).addScaledVector(c.n, -c.d.dot(c.n)).normalize();
const walk = (c, w, dist) => { let ok = true; for (let k = Math.ceil(dist / 0.04), i = 0; i < k; i++) if (!crawl(c, w, dist / k)) { ok = false; break; } c.lost = ok ? 0 : (c.lost || 0) + 1; if (!ok) { turn(c, rnd(0.6, 2.2) * (Math.random() < 0.5 ? -1 : 1)); c.detour = rnd(0.35, 0.8); if (c.lost > 7) { c.air = V(); c.lost = 0; } } return ok; };
// Rats keep to the floor and look for the clearest way round, but a wall will do.
function scurry(c, w, step) {
  const p = c.p, eye = V(p.x, p.y + 0.09, p.z); let i = 0; for (const t of [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.5, -2.5]) { const a = c.d.clone().applyAxisAngle(UP, t), h = w.ray(eye, a, 0.26, pass); if (h) { if (!i++ && h.n.y < 0.2 && !c.held && !c.mouse && Math.random() < 0.05 && !['smooth', 'glass'].includes(h.c.mat)) { c.climb = rnd(2.5, 7); c.n.copy(UP); return true; } continue; } const x = p.x + a.x * 0.12, z = p.z + a.z * 0.12, g = w.groundAt(x, z, p.y, 0.05, 0.03).y; if (Math.abs(g - p.y) > 0.06) continue; c.d.lerp(a, t ? 0.35 : 1).normalize(); const q = { x: p.x + c.d.x * step, z: p.z + c.d.z * step }; w.resolve(q, 0.1, p.y + 0.03, p.y + 0.14); p.x = q.x; p.z = q.z; p.y = w.groundAt(p.x, p.z, p.y, 0.07, 0.03).y; if (p.y < c.area.y - 1.2 && p.y < -1.2) { p.copy(c.home); } return true; }
  c.d.negate(); return false;
}
// Off the surface: thrown, jumped or dropped, until it meets something or somebody.
function fly(c, w, g, dt) {
  const v = c.air, P = g.pl.pos; v.y -= 9.8 * dt; const s = v.clone().multiplyScalar(dt), l = s.length(); c.airT = (c.airT || 0) + dt; if (l > 1e-5) { const h = w.ray(c.p, s.divideScalar(l), l + 0.02, pass); if (h) { c.p.copy(h.p); c.n.copy(h.n); c.on = h.c; c.air = null; c.airT = 0; c.d.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); c.d.addScaledVector(c.n, -c.d.dot(c.n)).normalize(); if (c.type === 'rat' && c.n.y < 0.7) { if (c.mouse) { c.p.addScaledVector(c.n, 0.05); c.air = c.n.clone().multiplyScalar(0.7); c.n.copy(UP); } else c.climb = 0.1; } /* a mouse cannot hold on to a wall */ sync(c, 1); return; } c.p.addScaledVector(s, l); }
  if (c.type !== 'rat' && !c.toss && dist2(c.p.x, c.p.z, P.x, P.z) < 0.24 && c.p.y > P.y + 0.3 && c.p.y < P.y + g.pl.eye + 0.1) { c.air = null; mount(c, g); g.a.burst({ f: 700, dur: 0.07, vol: 0.2 }); g.s.say('dropon', 'Something drops on you. It has legs.', 6, 'bad'); return; }
  if (c.airT > 3 || c.p.y < -40) { c.p.copy(c.home); c.air = null; c.airT = 0; } c.vn.lerp(UP, Math.min(1, dt * 8)); sync(c, 0.3); legs(c, 1, dt);
}
const leap = (c, dir, up = 1.6) => { c.air = dir.clone().normalize().multiplyScalar(rnd(0.9, 1.7)).addScaledVector(c.n, 0.9); c.air.y += up * Math.max(0, c.n.y); c.airT = 0; c.toss = false; c.p.addScaledVector(c.n, 0.05); };
const startle = (c, away) => { c.flee = rnd(0.7, 1.9); c.mad = false; c.spin = 0; c.calm = rnd(3, 6); c.detour = 0; c.away = away.clone().normalize(); if (Math.random() < 0.22) leap(c, away, 1.1); };
// Letting itself down on a thread, legs working, and climbing back up it.
function dangle(c, w, g, dt, d) {
  const T = c.th, P = g.pl.pos; T.t -= dt; if (T.ph === 0) { c.p.y -= (T.v = damp1(T.v, T.t % 1.6 > 0.35 ? 0.3 : 0.02, dt)) * dt; if (c.p.y <= T.to) { T.ph = 1; T.t = rnd(4, 14); } } else if (T.ph === 1) { if (T.t <= 0) T.ph = 2; } else { c.p.y += 0.17 * dt; if (c.p.y >= T.top - 0.03) { c.p.y = T.top; c.th = null; c.n.set(0, -1, 0); c.t = 1; c.go = true; sync(c, 1); return; } }
  c.x = c.p.x = T.x + Math.sin(g.s.time * 0.9 + c.id) * 0.02 * (T.top - c.p.y); c.z = c.p.z = T.z + Math.cos(g.s.time * 0.7 + c.id) * 0.02 * (T.top - c.p.y); c.y = c.p.y; c.m.position.copy(c.p); c.m.rotation.set(Math.PI / 2, g.s.time * 0.25 + c.id, 0, 'YXZ'); legs(c, T.ph === 1 ? 0.03 : 0.3, dt); line(w, c.p.x, c.p.y, c.p.z, T.x, T.top, T.z);
  if (d < 0.27 && c.p.y > P.y + 0.4 && c.p.y < P.y + g.pl.eye + 0.12) { c.th = null; mount(c, g); g.s.say('walkin', 'You walk into a spider hanging on its thread', 6, 'bad'); }
}
const damp1 = (a, b, dt) => (a || 0) + (b - (a || 0)) * Math.min(1, dt * 5);
// Every hanging thread, and the lines they have spun, in one draw.
const DYN = 32, MAXL = 260;
function threads(w) { if (w.thr) return w.thr; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((DYN + MAXL) * 6), 3)); const m = new THREE.LineSegments(g, mats.thread); m.frustumCulled = false; m.renderOrder = 4; w.group.add(m); return (w.thr = { g, a: g.attributes.position, n: 0, s: 0 }); }
function line(w, ...q) { const T = threads(w); if (T.n >= DYN) return; T.a.array.set(q, T.n++ * 6); }
export function spun(w, a, b) { const T = threads(w); T.a.array.set([a.x, a.y, a.z, b.x, b.y, b.z], (DYN + (T.s++ % MAXL)) * 6); }

export function critters(w, g, dt) {
  const { pl, s, a } = g, P = pl.pos, T = threads(w); T.n = 0; g.rushT = pl.running && !pl.crouch ? 1 : 0;
  for (const c of w.critters) {
    if (c.dead || c.held) continue; if (c.pup && puppet(c, g, dt, sync, legs, line)) continue; if (g.watch) continue; if (c.rider) { ride(c, w, g, dt); continue; } if (c.hang) { c.m.position.set(c.x, c.y + Math.sin(s.time * 0.8) * 0.02, c.z); c.m.rotation.set(Math.PI / 2, s.time * 0.2, 0, 'YXZ'); legs(c, 0.08, dt); continue; }
    { const q = w.L.pool; c.lost = c.p.y < -0.4 && (c.p.x < q.x0 - 0.1 || c.p.x > q.x1 + 0.1 || c.p.z < q.z0 - 0.1 || c.p.z > q.z1 + 0.1); } if (c.lost || c.p.y < -26.2 || !isFinite(c.p.x + c.p.y + c.p.z)) { const A = c.area || w.areas[0], q = w.freeSpot(A, 0.12, { mark: false, allowReserved: true }) || { x: A.room.cx, z: A.room.cz }; c.p.set(q.x, A.y + 0.02, q.z); c.n.copy(UP); c.air = c.th = c.web = null; }
    const dy = c.y - P.y, d = dist2(P.x, P.z, c.x, c.z); if (c.air) { c.m.visible = true; fly(c, w, g, dt); continue; } if (d > 13 || Math.abs(dy) > 5) { c.m.visible = d < 24 && Math.abs(dy) < 5 && !c.in; if (c.th) line(w, c.x, c.y, c.z, c.th.x, c.th.top, c.th.z); continue; }
    if (c.in) { c.m.visible = false; c.in -= dt; if (c.in > 0 || (d < 1 && c.type === 'rat')) continue; c.in = 0; const D = c.den; c.p.copy(D.p); if (D.d) c.n.copy(D.d); else c.n.copy(UP); c.d.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); if (D.out) c.d.copy(D.out); c.d.addScaledVector(c.n, -c.d.dot(c.n)).normalize(); c.go = true; c.t = rnd(3, 7); c.on = null; c.stay = rnd(25, 70); if (D.pipe && c.type === 'rat') { c.air = D.d.clone().multiplyScalar(0.7); } sync(c, 1); if (d < 5) a.burst({ f: 2400, dur: 0.12, vol: 0.05, pos: c }); }
    c.m.visible = true; if (c.th) { dangle(c, w, g, dt, d); continue; } c.t -= dt; c.bite -= dt; c.calm -= dt; c.detour = Math.max(0, (c.detour || 0) - dt); if (c.stay) c.stay = Math.max(0, c.stay - dt);
    // nearest point of the player's body, not just the feet
    const hy = clamp(c.y, P.y, P.y + pl.eye), to = V(P.x - c.x, hy - c.y, P.z - c.z), reach = to.length(); let sp;
    if (c.type === 'rat') sp = ratMind(c, w, g, dt, d, dy, to, reach); else sp = c.web ? onWeb(c, w, g, dt, reach) : spiderMind(c, w, g, dt, d, dy, to, reach); if (sp < 0 || c.air || c.rider || c.held || c.in) continue;
    if (sp && !c.web) { if (c.type === 'rat' && !c.climb) scurry(c, w, sp * dt); else walk(c, w, sp * dt); if (Math.random() < dt * sp * 3 && d < 6) a.burst({ f: rnd(3000, 5000), dur: 0.012, vol: c.type === 'small' ? 0.02 : c.type === 'daddy' ? 0.006 : 0.05, pos: c }); }
    if (c.web) { c.x = c.p.x; c.y = c.p.y; c.z = c.p.z; } sync(c, Math.min(1, dt * 11)); legs(c, sp, dt);
  }
  T.a.array.fill(0, T.n * 6, DYN * 6); T.a.needsUpdate = true; for (const k of w.crowds || []) k.update(w, g, dt);
}
function spiderMind(c, w, g, dt, d, dy, to, reach) {
  const { pl, s, a } = g, K = KIND[c.type], ceil = c.n.y < -0.6;
  if (c.flee > 0) { c.flee -= dt; if (!c.detour) steer(c, c.away, dt, 10); return K.run; }
  if (!c.mad && reach < 1.5 && g.rushT && Math.random() < dt * 1.3) { startle(c, to.clone().negate()); return 0; }
  if (ceil && d < 0.3 && dy > 0.8 && !pl.swim && Math.random() < dt * 0.05) { c.air = V(0, -0.1, 0); c.toss = false; c.airT = 0; return 0; }
  if (c.mad) {
    c.sure = Math.max(0, (c.sure || 0) - dt); if (reach > (c.sure ? 6 : 1.9) || pl.swim) { c.mad = false; c.calm = rnd(3, 6); c.t = rnd(1, 2.5); c.go = false; return 0; }
    // give up, or go round, when it is getting no nearer
    c.chk = (c.chk ?? 0.8) - dt; if (c.chk <= 0) { c.chk = 0.8; if (c.was && reach > c.was - 0.05 && reach > 0.5) { c.bad = (c.bad || 0) + 1; turn(c, rnd(0.9, 1.8) * (Math.random() < 0.5 ? 1 : -1)); c.detour = 0.6; if (c.bad > 3) { c.mad = false; c.bad = 0; c.calm = rnd(5, 10); c.go = true; c.t = 2; return 0; } } else c.bad = 0; c.was = reach; }
    if (ceil && d < 0.5 && dy > 0) { c.air = V(0, -0.1, 0); c.toss = false; c.airT = 0; return 0; }
    if (reach < 0.4) { if (c.bite <= 0) { if (Math.random() < 0.35) { mount(c, g); return -1; } c.bite = rnd(2.2, 4); bite(c, g); if (Math.random() < 0.45) { startle(c, to.clone().negate()); return 0; } } return 0; }
    if (reach > 0.5 && reach < 1.1 && Math.random() < dt * 0.18) { leap(c, to, 1.4); return 0; }
    const f = c.detour ? 1 : steer(c, to, dt, 8); c.pace = (c.pace ?? 0) - dt; if (c.pace < -0.22) c.pace = rnd(0.4, 1.4); return c.pace < 0 ? 0 : K.chase * (f < 0.25 ? 0.5 : 1);
  }
  if (c.friend && K.near && reach < 0.9 && !g.rushT && !pl.swim && c.calm <= 0 && Math.random() < dt * 0.12) { mount(c, g); return -1; }
  if (!c.friend && K.near && c.calm <= 0 && !pl.swim && reach < K.near * (pl.crouch ? 0.75 : 1) && Math.random() < dt * K.bold * c.bold) { if (Math.random() < 0.3) { startle(c, to.clone().negate()); return 0; } c.mad = true; c.chk = 0.8; c.was = reach; c.bad = 0; c.pace = 1; if (c.type === 'big') a.burst({ f: 5200, dur: 0.4, vol: 0.13, pos: c, q: 2 }); if (c.type !== 'small') s.say('big' + c.type, `You got too close to a ${called(c)}`, 8, 'bad'); return 0; }
  if (c.den && !c.stay && !c.nest && Math.random() < dt * 0.02 && c.p.distanceTo(c.den.p) < 0.5) { c.in = rnd(10, 40); return -1; }
  if (ceil && !c.nest && d < 9 && dy > 1.2 && Math.random() < dt * 0.014) { const top = c.p.y, low = w.groundAt(c.p.x, c.p.z, top - 0.4, 0).y; if (top - low > 1.4) { c.th = { x: c.p.x, z: c.p.z, top, to: Math.max(low + rnd(0.5, 1.2), top - rnd(0.6, 2.6)), ph: 0, t: 9, v: 0 }; return 0; } }
  // Wandering: bursts of walking with pauses, curving a little, through any door that is open.
  if (c.t <= 0) { c.t = rnd(0.8, 5); c.go = Math.random() < (c.nest ? 0.4 : 0.62); if (c.go) { const h = V().subVectors(c.home, c.p); if (c.nest && h.length() > 1) steer(c, h, 1, 9); else turn(c, rnd(-1.4, 1.4)); c.bend = rnd(-0.5, 0.5); c.webbing = Math.random() < 0.1 && c.type !== 'tarantula' ? c.p.clone().addScaledVector(c.n, 0.02) : null; } else if (c.webbing) { spun(w, c.webbing, c.p); c.webbing = null; } }
  if (c.webbing) { const q = c.webbing; line(w, q.x, q.y, q.z, c.p.x, c.p.y, c.p.z); if (q.distanceTo(c.p) > 1.4) { spun(w, q, c.p.clone().addScaledVector(c.n, 0.02)); c.webbing = c.p.clone().addScaledVector(c.n, 0.02); } } if (c.go) turn(c, c.bend * dt); return c.go ? K.walk : 0;
}
// On a sheet of web it runs about in the plane of it, and out of it if the web goes.
function onWeb(c, w, g, dt, reach) {
  const q = c.web, K = KIND[c.type]; if (q.h.done || q.h.torn > 1) { c.web = null; c.air = V(rnd(-0.3, 0.3), 0, rnd(-0.3, 0.3)); c.airT = 0; return 0; }
  if (!c.friend && K.near && reach < 0.7 && Math.random() < dt * 0.25) { c.web = null; leap(c, V(g.pl.pos.x - c.x, 0.2, g.pl.pos.z - c.z), 0.6); c.mad = true; c.was = reach; return 0; }
  if (c.t <= 0) { c.t = rnd(0.6, 4); c.go = Math.random() < 0.5; q.a = rnd(6.28); } if (c.go) { q.s += Math.cos(q.a) * 0.28 * dt; q.t += Math.sin(q.a) * 0.28 * dt; const l = Math.hypot(q.s, q.t); if (l > 0.62) { q.s *= 0.62 / l; q.t *= 0.62 / l; q.a += 2.4; } }
  c.n.copy(q.n); c.d.copy(q.u).multiplyScalar(Math.cos(q.a)).addScaledVector(q.v, Math.sin(q.a)).normalize(); c.p.copy(q.o).addScaledVector(q.u, q.s).addScaledVector(q.v, q.t).addScaledVector(q.n, 0.01); c.on = null; return c.go ? 0.28 : 0;
}
function ratMind(c, w, g, dt, d, dy, to, reach) {
  const { pl, s, a } = g, slow = c.fat ? 0.72 : 1, squeak = (v = 0.05) => a.squeak(c, v, c.fat ? 0.75 : 1);
  if (c.climb) { c.climb -= dt; const high = c.p.y > c.area.y + 2.3; if (c.n.y > 0.9 && c.climb < 0.2) { c.climb = 0; c.n.copy(UP); c.d.y = 0; c.d.normalize(); return 0; } if (!c.detour) steer(c, V(0, c.climb > 0 && !high ? 1 : -1, 0).addScaledVector(c.d, 0.9), dt, 4); if (c.climb < -9) { c.climb = 0.1; c.air = V(); c.airT = 0; } if (c.n.y < -0.5) { c.air = V(); c.airT = 0; c.climb = 0; } return 0.8 * slow; }
  if (c.den && c.flee > 0 && c.p.distanceTo(c.den.p) < 0.32 && !c.den.pipe) { c.flee = 0; c.in = rnd(9, 30); if (d < 6) a.burst({ f: 1800, dur: 0.15, vol: 0.06, pos: c }); return -1; }
  /* running off is the plain dash of 1.0.0: straight away from you for as long as you are close, then back to pottering */
  const dash = () => { c.d.lerp(V(-to.x, 0, -to.z).normalize(), 1 - Math.exp(-13.4 * dt)).setY(0).normalize(); c.t = 1; if (Math.random() < dt * 1.5) squeak(); return 2.6; };
  if (c.flee > 0) { c.flee -= dt; return dash(); }
  if (c.mad) { if (reach > 4.5 || pl.swim || Math.abs(dy) > 1) { c.mad = false; c.calm = 8; return 0; } c.d.lerp(V(to.x, 0, to.z).normalize(), Math.min(1, dt * 7)).normalize(); if (Math.random() < dt * 2) squeak(0.08); if (d < 0.42 && c.bite <= 0) { c.bite = rnd(1.4, 2.6); s.hurt(c.huge ? 5.5 : c.fat ? 3.4 : c.mouse ? 1.2 : 2.2, `a ${called(c)}`); s.cut(c.fat ? 6 : 4, 0.12); s.add('infection', 5); if (Math.random() < 0.25) s.catch('rat'); squeak(0.12); s.say('ratbite', `A ${called(c)} sinks its teeth into your leg`, 3, 'bad'); if (Math.random() < 0.35) c.flee = 2; } return d < 0.34 ? 0 : 2.3 * slow; }
  if (Math.abs(dy) < 1 && !pl.crouch && d < 2.6) { if (c.mean && c.calm <= 0 && d < 2.1) { c.mad = true; squeak(0.14); s.say('meanrat', `A ${called(c)} runs straight at you`, 8, 'bad'); return 0; } if (d < 0.35 && c.bite <= 0 && Math.random() < dt) { c.bite = 6; s.hurt(1.6, 'a rat bite'); s.cut(4, 0.1); s.add('infection', 5); if (Math.random() < 0.3) s.catch('rat'); s.log('A rat bites your ankle', 'bad'); } return dash(); }
  if (c.t <= 0) { c.t = rnd(1, 5); c.d.applyAxisAngle(UP, rnd(-1.6, 1.6)); c.go = Math.random() < 0.55; } return c.go ? 0.9 : 0;
}
function legs(c, sp, dt) { c.gait += dt * (4 + sp * 16) * Math.min(1, sp * 8); if (c.m.sets) { const z = KIND[c.type].hp > 1 || c.type === 'daddy' ? 1.6 : 1; c.m.sets.forEach((l, i) => { const t = c.gait + i * Math.PI, k = Math.min(1, sp * 6); l.rotation.y = Math.sin(t) * 0.17 * k; l.rotation.z = Math.sin(t * 0.5 + i) * 0.03 * k; l.position.y = Math.max(0, Math.cos(t)) * 0.006 * z * k; }); } else if (c.type === 'rat' && sp) { c.m.children[0].position.y = Math.abs(Math.sin(c.gait * 0.6)) * 0.008; c.m.children[0].rotation.y = Math.sin(c.gait * 0.6) * 0.05; } }
export function bite(c, g) {
  const { s, a, pl } = g, K = KIND[c.type], red = c.tint === 'red', n = called(c); if (!K.dmg) return; s.hurt(red ? 6.5 : K.dmg, `a ${n} bite`); s.add('poison', red ? 11 : K.poison); s.cut(red ? 3.5 : K.cut, 0.05); if (c.type === 'small') { s.say('sbite', 'A spider bites you', 3, 'bad'); return; } a.grunt(1); pl.kick = 0.8; s.log(c.type === 'big' ? 'The black widow sinks its fangs into you' : `The ${n} bites. Its fangs go in like needles.`, 'bad');
}
// It is on you now.
export function mount(c, g) { c.rider = true; c.rt = 0; c.mad = false; c.air = c.web = c.th = null; c.bite = rnd(1.5, 3); g.w.group.remove(c.m); c.m = spider(c.type, false, c.tint); nearify(c.m); const arm = Math.random() < 0.7 ? g.pl.body.R : g.pl.body.L; c.side = arm.side; c.arm = arm; arm.lo.add(c.m); if (c.friend) { g.s.say('rider2', `A ${called(c)} climbs up your arm and sits there. It does not bite.`, 5); return; } g.s.say('rider', 'A spider is crawling up your arm. Hit to shove it off.', 5, 'bad'); g.s.add('mental', 6, true, 'A spider on you'); }
function ride(c, w, g, dt) {
  const { s } = g; c.rt += dt; c.bite -= dt; const y = 0.13 + 0.2 * (0.5 + 0.5 * Math.sin(c.rt * 1.1)), dir = Math.cos(c.rt * 1.1) > 0 ? 1 : -1, q = c.arm.lo.getWorldQuaternion(new THREE.Quaternion()).invert(), up = V(0, 1, 0).applyQuaternion(q); up.y = 0; if (up.lengthSq() < 1e-4) up.set(1, 0, 0); up.normalize(); c.m.position.set(up.x * (y > 0.25 ? 0.04 : 0.047), y, up.z * (y > 0.25 ? 0.04 : 0.047)); const f = V(0, -dir, 0); ax.crossVectors(up, f); mx.makeBasis(ax, up, f); c.m.quaternion.setFromRotationMatrix(mx); legs(c, 0.22, dt); if (!c.friend) s.raw('mental', 0.7 * dt, 'A spider on you');
  if (c.bite <= 0 && !c.friend) { c.bite = rnd(3, 6); if (Math.random() < 0.55) bite(c, g); } if (c.rt > (c.friend ? 30 : 16)) shove(c, g);
}
export function shove(c, g) { const { pl } = g; c.arm.lo.remove(c.m); c.rider = false; release(c, g, 0.5); c.bite = 3; c.t = 2; c.go = false; c.calm = rnd(3, 6); if (Math.random() < 0.5) c.flee = rnd(1, 2), c.away = V(pl.fwd.x, 0, pl.fwd.z); }
// Out of the hand and into the air in front of you.
export function release(c, g, v = 0.6) { const { pl, w } = g; c.held = false; c.m = model(c); w.group.add(c.m); const o = pl.eyePos.clone().add(V(0, -0.3, 0)), h = w.ray(o, pl.fwd, 0.45); c.p.copy(o).addScaledVector(pl.fwd, h ? Math.max(0, h.t - 0.1) : 0.35); c.n.copy(UP); c.vn.copy(UP); c.on = null; c.climb = 0; c.home.copy(c.p); c.area = w.areas.find((q) => q.zone === g.zone && Math.abs(q.y - pl.pos.y) < 1) || c.area; c.air = V(pl.fwd.x, 0.15, pl.fwd.z).multiplyScalar(1.6 * v + 0.4); c.airT = 0; c.toss = true; c.d.set(pl.fwd.x, 0, pl.fwd.z).normalize(); sync(c, 1); }
// Pick a live one up. Rats squeal; the wrong spider makes you pay.
export function grab(c, g) {
  const { s, a, pl, w } = g; if (g.noHands) { s.log('Your fingers will not close', 'bad'); return; } if (g.carry) g.letGo(0.3); g.unhand?.(); w.group.remove(c.m); if (c.pup?.f === 1) g.net?.tell('took', { k: c.key }); c.pup = null; c.held = true; c.mad = false; c.flee = 0; c.climb = 0; c.air = c.th = c.web = null; c.m = model(c); nearify(c.m); g.carry = c; pl.carrying = true; pl.body.arm(pl.body.main).hand.add(c.m); c.m.rotation.set(0, 0, Math.PI); c.m.position.set(0, -0.032, -0.06); pl.body.play('grab', 0.4); c.bite = rnd(4, 9);
  if (c.type === 'tarantula' && c.tint === 'red') g.rare?.('redtar');
  if (c.type === 'rat') { a.squeak(c, 0.3, c.fat ? 0.75 : 1); s.add('mental', -12); s.log(c.huge ? 'You pick up the rat. It is the size of a cat.' : c.fat ? 'You pick up the fat rat. It is warm and heavy.' : !c.mouse ? 'You pick up the rat. Its tail wraps around your wrist.' : 'You pick up the mouse. It squeaks, and you feel a little less alone.', 'good'); } else s.log(c.friend ? `The ${called(c)} settles in your palm` : `You close your hand around the ${called(c)}`);
}
// What is in the hand goes on living there.
export function holding(c, g, dt) {
  const { s, a } = g; legs(c, 0.1, dt); c.bite -= dt; if (c.type === 'rat') { if (Math.random() < dt * 0.1) a.squeak(g.pl.pos, 0.12, c.fat ? 0.75 : 1); s.raw('mental', -0.05 * dt); if (c.bite <= 0) { c.bite = rnd(9, 20); if (c.mean || Math.random() < 0.1) { s.hurt(1.5, 'a rat bite'); s.cut(4, 0.15); s.add('infection', 4); a.squeak(g.pl.pos, 0.3); s.log('It bites your thumb and you drop it', 'bad'); g.letGo(0.2); } } } else { if (c.friend) s.raw('mental', -0.04 * dt); if (c.bite <= 0) { c.bite = rnd(4, 9); if (!c.friend && KIND[c.type].dmg) { bite(c, g); g.letGo(0.3); } } }
}
export function killCritter(c, w, g) {
  c.dead = true; if (c.key !== undefined) g.net?.tell('dead', { k: c.key, p: [+c.x.toFixed(2), +c.y.toFixed(3), +c.z.toFixed(2)] }, true); if (c.rider) c.arm.lo.remove(c.m); w.group.remove(c.m); const isRat = c.type === 'rat', kind = isRat ? 'rat' : c.type === 'big' ? 'deadbig' : c.type === 'tarantula' ? 'deadtar' : 'deadspider', m = isRat ? sized(rat(true, c.fat), c) : spider(c.type, true, c.tint), y = w.groundAt(c.x + c.n.x * 0.1, c.z + c.n.z * 0.1, c.y + 0.02, 0.1).y; m.position.set(c.x + c.n.x * 0.1, y, c.z + c.n.z * 0.1); m.rotation.y = rnd(6); w.group.add(m); g.a.burst({ f: 500, dur: 0.14, vol: 0.4, pos: c, sweep: 0.5 }); if (isRat) g.a.squeak(c, 0.25);
  const o = { kind: 'item', item: kind, pos: V(m.position.x, y + 0.06, m.position.z), r: 0.3, mesh: m, act: 'eat' }, n = called(c); o.label = () => `Eat dead ${n}`;
  o.use = () => { g.take(o); if (isRat) g.eat(c.fat ? 42 : 30, { gut: 0.3, rat: 0.12 }, 'Still warm.', { mental: 9, infection: 6 }, 'Eating a raw rat', 0.35); else { const e = KIND[c.type].eat, q = { ...e[3] }; if (c.tint === 'red') q.poison = 14; g.eat(e[0], e[1], e[2], q, `Eating a ${n}`, 0.15); } }; w.interactables.push(o);
}
// A carpet of small ones that move as a crowd: one mesh, cheap steps, a third of them each frame.
export class Crowd {
  constructor(w, area, n, at, o = {}) {
    this.im = new THREE.InstancedMesh(o.geo || crowdGeo(), o.mat || mats.spider, n); this.im.frustumCulled = false; this.im.castShadow = false; this.im.receiveShadow = true; this.l = []; this.area = area; this.f = 0; this.o = o; const R = () => (w.crng ? w.crng.f() : Math.random());
    for (let i = 0; i < n * 3 && this.l.length < n; i++) { const q = at(R); if (!q) continue; const N = q.n.clone(), d = V(R() - 0.5, R() - 0.5, R() - 0.5).addScaledVector(N, 0); d.addScaledVector(N, -d.dot(N)); if (d.lengthSq() < 1e-4) continue; this.l.push({ p: q.p.clone(), n: N, vn: N.clone(), d: d.normalize(), t: R() * 3, go: R() < 0.6, k: (o.k || 1) * (0.7 + R() ** 3 * (o.roach ? 0.7 : 1.7)), home: q.p.clone() }); }
    this.im.count = this.l.length; w.group.add(this.im); (w.crowds ??= []).push(this); this.l.forEach((c, i) => this.put(c, i));
  }
  put(c, i) { c.vn.lerp(c.n, 0.4).normalize(); const f = c.d.clone().addScaledVector(c.vn, -c.d.dot(c.vn)); if (f.lengthSq() < 1e-6) f.set(c.vn.y, c.vn.z, c.vn.x); f.normalize(); ax.crossVectors(c.vn, f.negate()); mx.makeBasis(ax, c.vn, f).scale(V(c.k, c.dead ? c.k * 0.25 : c.k, c.k)).setPosition(c.p); this.im.setMatrixAt(i, mx); }
  squash(p, r) { let n = 0; this.l.forEach((c, i) => { if (!c.dead && c.p.distanceTo(p) < r) { c.dead = true; n++; this.put(c, i); } }); if (n) this.im.instanceMatrix.needsUpdate = true; return n; }
  update(w, g, dt) {
    const P = g.pl.pos, r = this.area.room, d0 = Math.hypot(Math.max(r.x0 - P.x, 0, P.x - r.x1), Math.max(r.z0 - P.z, 0, P.z - r.z1)); this.im.visible = d0 < 9 && Math.abs(P.y - this.area.y) < 4.6; if (d0 > 5 || !this.im.visible) return; const N = this.l.length > 200 ? 6 : 3; this.f = (this.f + 1) % N; const h = dt * N; let near = 0;
    for (let i = this.f; i < this.l.length; i += N) { const c = this.l[i]; if (c.dead) continue; const dx = c.p.x - P.x, dz = c.p.z - P.z, d = Math.hypot(dx, dz), dy = c.p.y - P.y; c.t -= h; if (d < 0.55 && dy < 1.8 && dy > -0.2) near++; let sp = c.go ? 0.22 : 0; if (this.o.roach ? d < 1.7 && dy < 1.8 && (g.pl.walk > 0.3 || g.torchOnNow && d < 1.3) : d < 0.9 && g.pl.walk > 0.3 && dy < 1.8) { steer(c, V(dx, 0, dz), h, this.o.roach ? 14 : 6); sp = this.o.roach ? 1.5 : 0.9; } else if (c.t <= 0) { c.t = rnd(0.5, 4); c.go = Math.random() < 0.6; if (this.o.leash && c.p.distanceTo(c.home) > this.o.leash) steer(c, c.home.clone().sub(c.p), 1, 9); else turn(c, rnd(-1.6, 1.6)); } if (sp && !crawl(c, w, Math.min(this.o.roach ? 0.1 : 0.06, sp * h))) turn(c, rnd(1, 2.4)); this.put(c, i); }
    this.im.instanceMatrix.needsUpdate = true; if (g.pl.ground && g.pl.walk > 0.3) { const n = this.squash(P, 0.16); if (n) { g.a.burst({ f: 900, dur: 0.06, vol: 0.12 }); g.s.say('squash', 'They crunch under your shoes', 25); } }
    if (this.o.roach) { if (d0 < 2.5) { if (near) g.s.raw('mental', 0.5 * dt, 'Roaches'); g.s.say('roach', 'Roaches scatter away from you', 120); if (Math.random() < dt * 2) g.a.burst({ f: rnd(3500, 6000), dur: 0.014, vol: 0.03, pos: this.l[0]?.p }); } return; }
    if (near) { g.s.raw('mental', Math.min(2.2, near * 0.5) * dt, 'Spiders all over you'); if (Math.random() < dt * near * 0.12) { g.s.hurt(0.4, 'spiders'); g.s.add('poison', 1); g.s.say('swarm', 'They are on your legs. They are biting.', 9, 'bad'); } }
  }
}

// Clouds of small wings. Flies only gather; mosquitoes come for you.
export function swarm(h, g, dt, d) {
  const { pl, s, a } = g, fly = h.type === 'flies'; if (h.lay) { // resting on the water until something disturbs it
    if (h.rest && (d < 1.25 || (d < 2.4 && pl.walk > 0.8 && pl.running) || h.scatter > 0)) { h.rest = false; h.yy = h.lay + 0.1; h.up = 0; } else if (!h.rest && d > 6 && Math.random() < dt * 0.15) { h.rest = true; h.x = h.home.x; h.z = h.home.z; }
    if (h.rest) { if (d > 14) return; h.loop?.gain(0); if (!h.pts) { const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(new Float32Array(h.bugs.length * 3), 3)); h.pts = new THREE.Points(ge, mats.bug); h.pts.frustumCulled = false; h.pts.renderOrder = 4; g.w.group.add(h.pts); } const p = h.pts.geometry.attributes.position; h.bugs.forEach((b, i) => { p.setXYZ(i, h.x + Math.cos(b[0] * 3) * b[3] + Math.sin(s.time * 0.3 + b[1]) * 0.03, h.lay + 0.012, h.z + Math.sin(b[0] * 3) * b[3] + Math.cos(s.time * 0.26 + b[0]) * 0.03); }); p.needsUpdate = true; if (d < 5 && Math.random() < dt * 0.5) { const b = h.bugs[(Math.random() * h.bugs.length) | 0]; g.w.ripples?.add(h.x + Math.cos(b[0] * 3) * b[3], h.lay, h.z + Math.sin(b[0] * 3) * b[3], 0.09); } return; } } h.loop = h.loop || a.loop({ kind: 'buzz', pos: h }); h.scatter = Math.max(0, h.scatter - dt); const R = h.area.room;
  const see = (!fly || h.tail) && d < 6 && Math.abs(pl.pos.y - h.area.y) < 1.5 && h.scatter <= 0 && !pl.under && g.zone === h.area.zone, tx = see ? pl.eyePos.x : h.home.x, tz = see ? pl.eyePos.z : h.home.z, ty = see ? pl.eyePos.y - 0.1 : h.home.y, l = Math.hypot(tx - h.x, tz - h.z) || 1, sp = Math.min((h.big ? 1.9 : 1.5) * dt, l); if (l > 0.3) { h.x = clamp(h.x + ((tx - h.x) / l) * sp, R.x0 + 0.3, R.x1 - 0.3); h.z = clamp(h.z + ((tz - h.z) / l) * sp, R.z0 + 0.3, R.z1 - 0.3); } if (h.up < 1) h.up += dt * 0.7; h.yy = (h.yy ?? ty) + (ty - (h.yy ?? ty)) * dt * 2;
  h.loop?.move({ x: h.x, y: h.yy, z: h.z }); h.loop?.gain(h.scatter > 0 ? 0.004 : h.big ? 0.035 : fly ? 0.012 : 0.02); const k = 1 + h.scatter * 0.6;
  if (h.big) { if (!h.m) { h.m = mosquito(); g.w.group.add(h.m); } const t = s.time; h.m.position.set(h.x + Math.sin(t * 2.3) * 0.22 * k, h.yy + Math.sin(t * 3.1) * 0.12 * k, h.z + Math.cos(t * 1.9) * 0.22 * k); h.m.lookAt(pl.eyePos); h.m.wings.forEach((q, i) => (q.rotation.z = (i ? -1 : 1) * (0.2 + Math.sin(t * 160) * 0.7))); } else {
    if (!h.pts) { const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(new Float32Array(h.bugs.length * 3), 3)); h.pts = new THREE.Points(ge, mats.bug); h.pts.frustumCulled = false; h.pts.renderOrder = 4; g.w.group.add(h.pts); }
    const p = h.pts.geometry.attributes.position; h.bugs.forEach((b, i) => { b[0] += dt * b[2]; b[1] += dt * b[2] * 0.73; p.setXYZ(i, h.x + Math.sin(b[0]) * b[3] * k, h.yy + Math.sin(b[1] * 1.3) * b[3] * 0.6 * k, h.z + Math.cos(b[0] * 0.9 + b[1]) * b[3] * k); }); p.needsUpdate = true; }
  if (fly) { if (d < 1.3) { s.raw('mental', 0.25 * dt, 'Flies'); s.say('flies', 'Flies crawl at your eyes and lips', 40); } return; }
  if (see && d < 0.9) { h.bite -= dt; if (h.bite <= 0) { h.bite = h.big ? rnd(4, 8) : rnd(3, 7); s.hurt(h.big ? 2.6 : 0.4, h.big ? 'a giant mosquito' : 'mosquitoes'); s.add('infection', h.big ? 6 : 2.5, true); s.say('mosq', h.big ? 'A mosquito the size of your finger drinks from your neck' : 'Mosquitoes are biting you. Swat them.', 10, 'bad'); if (h.big) { s.cut(1, 0.05); if (Math.random() < 0.5) s.catch(Math.random() < 0.55 ? 'malaria' : 'dengue'); } else if (Math.random() < 0.06) s.catch('malaria'); } }
}
