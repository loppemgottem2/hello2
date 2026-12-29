// The rarest things in the building: an iron press that never stops, a saw in the floor, roaches, a bat, and a bench of glowing chemistry.
import { junk } from './player.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mats } from './textures.js';
import { WATER_Y } from './layout.js';
import { MAKE } from './items.js';
import { Crowd, killCritter } from './critters.js';
import { roachGeo, bat } from './bugs.js';
import { Rng, clamp, dist2, pickr, rnd } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI2 = Math.PI / 2;
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const box = (x, y, z) => { const g = new THREE.BoxGeometry(x, y, z), u = g.attributes.uv, n = g.attributes.normal; for (let i = 0; i < u.count; i++) { const a = Math.abs(n.getX(i)) > 0.5 ? [z, y] : Math.abs(n.getY(i)) > 0.5 ? [x, z] : [x, y]; u.setXY(i, u.getX(i) * a[0], u.getY(i) * a[1]); } return g; };
const cyl = (r, h, n = 16) => new THREE.CylinderGeometry(r, r, h, n);
export const CHEMS = ['acid', 'toxin', 'virus'], SHAPES = ['tube', 'tube', 'tube', 'round', 'cone'];

// ---- putting them in the building
export function perils(w, { rng, at, haz, pick, plain, g }) {
  const F = globalThis.__force, some = (p) => rng.chance(F ? 1 : p), rooms = (...k) => { const l = plain.filter((a) => k.includes(a.room.kind)); return l.length ? l : plain; };
  if (some(0.14)) { const p = at(0.65, { door: 1.5 }, rooms('workshop', 'pump', 'boiler', 'storage', 'electrical')); if (p) press(w, p, rng, haz, pick); }
  if (some(0.001)) { const p = at(0.95, { door: 1.6 }, rooms('workshop', 'waste', 'storage', 'sewage')); if (p) grinder(w, p, rng, haz); }
  if (some(0.08)) { const p = at(0.7, { door: 1.4 }, rooms('lab', 'chemical')); if (p) bench(w, p, rng, haz, pick, g); }
  if (some(0.17)) { const p = at(0.3, { far: 5 }); if (p) { const n = rng.int(12, 26), a = p.area, r = a.room, R2 = 2.2; new Crowd(w, a, n, (R) => { const x = clamp(p.x + (R() - 0.5) * 2 * R2, r.x0 + 0.4, r.x1 - 0.4), z = clamp(p.z + (R() - 0.5) * 2 * R2, r.z0 + 0.4, r.z1 - 0.4), h = w.ray(V(x, a.y + 0.7, z), R() < 0.75 ? V(0, -1, 0) : V(R() - 0.5, -0.3, R() - 0.5).normalize(), 2); return h && { p: h.p, n: h.n }; }, { geo: roachGeo(), mat: mats.roach, k: 1, roach: true, leash: 3.4 }); } }
  if (some(0.035)) for (let i = 0; i < 12; i++) { const p = at(0.3, { mark: false, far: 5 }); if (!p) break; const h = w.ray(V(p.x, p.y + 1.5, p.z), V(0, 1, 0), 7); if (!h || h.n.y > -0.8 || h.p.y < p.y + 2.5 || h.p.y > p.y + 4.5) continue; const m = bat(); w.group.add(m); haz({ type: 'bat', x: p.x, y: p.y, z: p.z, r: 0.2, area: p.area, top: h.p.y, home: h.p.clone(), p: h.p.clone(), v: V(), mesh: m, st: 'hang', t: 0, bite: 3 }); break; }
}
const turned = (q, x, z) => (q & 1 ? [z, x] : [x, z]);
function press(w, p, rng, haz, pick) {
  const q = rng.int(0, 1), G = new THREE.Group(), ram = new THREE.Group(), fly = new THREE.Group(); G.position.set(p.x, p.y, p.z); G.rotation.y = q * PI2;
  G.add(mesh(box(0.92, 0.1, 0.62), mats.dRust, 0, 0.05), mesh(box(0.8, 0.68, 0.5), mats.dPaint, 0, 0.44), mesh(box(0.5, 0.08, 0.42), mats.worn, 0, 0.82), mesh(box(1, 0.26, 0.34), mats.dPaint, 0, 2.06), mesh(box(0.3, 0.34, 0.3), mats.dRust, 0, 2.36));
  for (const s of [-1, 1]) { G.add(mesh(cyl(0.045, 1.2), mats.worn, s * 0.37, 1.36), mesh(cyl(0.075, 0.07, 6), mats.dRust, s * 0.37, 2.22), mesh(cyl(0.075, 0.07, 6), mats.dRust, s * 0.37, 0.82)); }
  ram.add(mesh(box(0.62, 0.12, 0.2), mats.dRust, 0, 0.24), mesh(box(0.42, 0.22, 0.36), mats.dOil, 0, 0.11), mesh(cyl(0.055, 0.98), mats.worn, 0, 0.78)); G.add(ram);
  const rim = new THREE.TorusGeometry(0.3, 0.035, 8, 30).rotateY(PI2); fly.add(mesh(rim, mats.dRust), mesh(cyl(0.05, 0.12).rotateZ(PI2), mats.worn)); for (let i = 0; i < 3; i++) { const s = mesh(box(0.03, 0.6, 0.04), mats.dRust); s.rotation.x = (i * Math.PI) / 3; fly.add(s); } fly.position.set(0.5, 0.62, 0); G.add(fly); w.group.add(G);
  const c = (x0, y0, z0, x1, y1, z1) => { const [a, b] = turned(q, x0, z0), [d, e] = turned(q, x1, z1); w.col(p.x + Math.min(a, d), p.y + y0, p.z + Math.min(b, e), p.x + Math.max(a, d), p.y + y1, p.z + Math.max(b, e), 'metal'); };
  c(-0.46, 0, -0.31, 0.46, 0.86, 0.31); c(-0.42, 0.86, -0.05, -0.32, 1.95, 0.05); c(0.32, 0.86, -0.05, 0.42, 1.95, 0.05); c(-0.5, 1.93, -0.17, 0.5, 2.5, 0.17);
  const h = haz({ type: 'press', ...p, r: 0.4, q, mesh: G, ram, fly, T: rng.range(0, 3), reach: 0, mid: V(p.x, p.y + 1.08, p.z) });
  pick({ kind: 'press', pos: h.mid, r: 0.26, hold: 0.35, act: 'press', label: () => 'Put your arm in the press', use: () => { h.reach = 1.3; } });
}
const toothed = (r, n, w) => { const s = new THREE.Shape(); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 0.72) / n) * 6.2832; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86); s.lineTo(Math.cos(b) * r, Math.sin(b) * r); } s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(PI2); };
function grinder(w, p, rng, haz) {
  const q = rng.int(0, 1), G = new THREE.Group(), spin = [], pit = mesh(new THREE.PlaneGeometry(1.4, 0.94).rotateX(-PI2), mats.pit, 0, 0.012); G.position.set(p.x, p.y, p.z); G.rotation.y = q * PI2; pit.castShadow = false; G.add(pit);
  for (const s of [-1, 1]) G.add(mesh(box(1.7, 0.07, 0.13), mats.dYellow, 0, 0.035, s * 0.53), mesh(box(0.13, 0.07, 1.18), mats.dYellow, s * 0.78, 0.036)); for (const z of [-0.23, 0.23]) { const d = new THREE.Group(); d.add(mesh(cyl(0.07, 1.44).rotateZ(PI2), mats.dRust)); for (let i = 0; i < 7; i++) { const b = mesh(toothed(i % 2 ? 0.3 : 0.25, 18, 0.018), i % 2 ? mats.worn : mats.dRust, -0.6 + i * 0.2); b.rotation.x = i * 0.4; d.add(b); } d.position.set(0, 0.05, z); d.dir = Math.sign(z); G.add(d); spin.push(d); }
  w.group.add(G); haz({ type: 'grinder', ...p, r: 0.95, hx: q ? 0.5 : 0.74, hz: q ? 0.74 : 0.5, mesh: G, spin, sp: 1 });
}
function bench(w, p, rng, haz, pick, g) {
  const q = rng.int(0, 1), G = new THREE.Group(), H = 0.86; G.position.set(p.x, p.y, p.z); G.rotation.y = q * PI2; G.add(mesh(box(1.1, 0.03, 0.52), mats.worn, 0, H - 0.015), mesh(box(1.04, 0.02, 0.46), mats.dRust, 0, 0.26)); for (const x of [-1, 1]) for (const z of [-1, 1]) G.add(mesh(cyl(0.018, H - 0.03, 10), mats.dRust, x * 0.51, (H - 0.03) / 2, z * 0.22));
  for (const z of [-0.035, 0.035]) G.add(mesh(box(0.42, 0.012, 0.018), mats.dWood, -0.28, H + 0.09, z)); for (const x of [-0.49, -0.07]) G.add(mesh(box(0.014, 0.1, 0.09), mats.dWood, x, H + 0.05)); // the rack the tubes stand in
  { const c = new THREE.CatmullRomCurve3([V(0.16, H + 0.17), V(0.165, H + 0.3), V(0.25, H + 0.33), V(0.36, H + 0.27), V(0.42, H + 0.13)]); G.add(mesh(new THREE.TubeGeometry(c, 20, 0.007, 8), mats.vial), mesh(cyl(0.004, 0.4, 8), mats.dRust, 0.5, H + 0.2), mesh(cyl(0.05, 0.012), mats.dRust, 0.5, H + 0.006)); } w.group.add(G);
  const [bx, bz] = turned(q, 0.55, 0.26), c = w.col(p.x - bx, p.y, p.z - bz, p.x + bx, p.y + H, p.z + bz, 'metal', { bench: true }), B = { x: p.x, y: p.y, z: p.z, bx, bz, c, l: [] };
  const put = (x, z, shape) => { const chem = rng.pick(CHEMS), m = MAKE.flask(rng, chem, shape), a = V(x, H, z).applyAxisAngle(V(0, 1, 0), q * PI2).add(G.position); m.position.copy(a); w.group.add(m); const h = haz({ type: 'flask', x: a.x, y: a.y, z: a.z, r: 0.06, area: p.area, mesh: m, chem, shape, B, tilt: 0 }); B.l.push(h); const o = pick({ kind: 'item', item: 'flask', pos: V(a.x, a.y + 0.07, a.z), r: 0.1, skip: c, mesh: m, act: 'grab', label: () => (h.done ? '' : shape === 'tube' ? 'Take the glowing tube' : 'Take the glowing flask'), use: () => { g.take(o); g.give('flask', 1); (g.chems ??= []).push([chem, shape]); g.rare('chem'); } }); o.gone = () => { h.done = true; }; h.it = o; };
  for (let i = 0; i < 6; i++) if (rng.chance(0.85)) put(-0.45 + i * 0.068, 0, 'tube'); put(0.16, 0.02, 'round'); put(0.42, -0.02, 'cone'); if (rng.chance(0.6)) put(0.28, 0.17, rng.pick(['round', 'cone']));
}

// ---- every frame
const T = 2.7;
export const PERIL = {
  press(h, g, dt, d) {
    const { s, a, pl, w } = g, on = !w.powerCut; h.reach = Math.max(0, h.reach - dt); const u0 = (h.T % T) / T; if (on) h.T += dt; const u = (h.T % T) / T, k = u < 0.1 ? 0 : u < 0.62 ? (1 - Math.cos(((u - 0.1) / 0.52) * Math.PI)) / 2 : u < 0.86 ? 1 + Math.sin(h.T * 60) * 0.004 : 1 - ((u - 0.86) / 0.14) ** 2; h.ram.position.y = 0.87 + k * 0.62; h.fly.rotation.x = h.T * 4.6; h.k = k;
    if (on && u0 < 0.62 && u >= 0.62 && d < 9) a.burst({ f: 2600, dur: 0.22, vol: 0.12, pos: h }); const slam = on && u < u0; if (slam) { a.metal({ f: 95, vol: 0.75, dur: 1.1, pos: h, bright: 0.6 }); a.burst({ f: 140, dur: 0.22, vol: 0.8, pos: h, brown: true }); if (d < 3) pl.kick = Math.max(pl.kick, 0.25 * (1 - d / 3)); g.fx.puff({ x: h.x, y: h.y + 0.9, z: h.z }, 2, { r: 0.3, gr: 0.28, b: 0.25, a: 0.2, s1: 0.4 }); }
    if (d < 4 && on) s.say('press' + h.hid, 'The press comes down hard enough to shake the floor', 200);
    if (g.watch || s.dead) return; const e = pl.eyePos, to = h.mid.clone().sub(e), l = to.length(), hand = pl.body.main, p = hand < 0 ? 'armL' : 'armR', aimed = l < 1.45 && to.divideScalar(l || 1).dot(pl.fwd) > 0.82, act = pl.body.act; if (l > 1.6) h.reach = 0;
    if (h.reach > 0) { if (!act || act.type !== 'grab') pl.body.play('grab', 0.7); } const inside = aimed && !g.noHands && (h.reach > 0 || pl.pressing || g.hitT > 0.1); if (slam && inside) { h.reach = 0; crush(g, h, p, hand); }
  },
  grinder(h, g, dt, d) {
    const { s, a, pl, w, fx } = g; h.sp += ((w.powerCut ? 0 : 1) - h.sp) * Math.min(1, dt * 0.7); for (const q of h.spin) q.rotation.x += dt * 9 * h.sp * q.dir; h.loop ??= a.loop({ kind: 'rumble', pos: V(h.x, h.y + 0.1, h.z) }); h.loop2 ??= a.loop({ kind: 'buzz', pos: V(h.x, h.y + 0.1, h.z) }); h.loop?.gain(0.5 * h.sp); h.loop2?.gain(0.16 * h.sp); if (d < 4) { g.rare('grinder'); s.say('grinder', 'The floor is turning. There are teeth in it.', 200, 'bad'); }
    if (g.watch || s.dead || h.sp < 0.15) return; const P = pl.pos; if (Math.abs(P.x - h.x) > h.hx || Math.abs(P.z - h.z) > h.hz || P.y > h.y + 0.3 || P.y < h.y - 0.3) { h.in = 0; return; }
    h.in = (h.in || 0) + dt; g.slow = Math.min(g.slow, 0.45); pl.kick = Math.max(pl.kick, 0.5); h.next = (h.next || 0) - dt; if (h.next > 0) return; h.next = 0.28; const low = pl.prone || pl.tumble > 0, q = low ? pickr(['legL', 'legR', 'belly', 'armL', 'armR', 'chest']) : pickr(['legL', 'legR']);
    a.burst({ f: 900, dur: 0.24, vol: 0.7, pos: h }); a.metal({ f: 420, vol: 0.35, dur: 0.3, pos: h }); g.gush(V(P.x, h.y + 0.25, P.z), 16); g.hitAt = { p: q, k: 'cut', a: low ? rnd(0.2, 0.9) : rnd(0.6, 1), n: 3 }; s.hurt(9, 'a floor grinder'); g.hitAt = null; s.cut(9, 0.4); if (Math.random() < 0.3) s.catch('tetanus'); s.say('grind', 'It has your foot. Get out of it.', 3, 'bad'); fx.sparks(V(P.x, h.y + 0.1, P.z), 8, [6, 4, 1.5]); if (h.in > 0.5 && Math.random() < 0.16) { const f = ['legL', 'legR'].filter((n) => !g.lost[n] || g.fake[n]); if (f.length) g.loseLimb(pickr(f), 'a floor grinder'); }
  },
  flask(h, g, dt, d) {
    if (h.done || g.watch) return; const { pl, a } = g, B = h.B; if (h.tilt) { h.tilt += dt * 6; h.mesh.rotation.set(Math.sin(h.tilt) * 0.16, 0, Math.cos(h.tilt) * 0.12); if (h.tilt > 6) { h.tilt = 0; h.mesh.rotation.set(0, 0, 0); if (h.go) topple(h, g); } return; }
    if (B.l.find((q) => !q.done && !q.tilt) !== h || d > 2.2 || Math.abs(pl.pos.y - B.y) > 0.6) return; if (d < 2) g.s.say('chem', 'Glass, and something in it that gives off light', 200); // one of them watches for the whole bench
    const gap = Math.hypot(Math.max(0, Math.abs(pl.pos.x - B.x) - B.bx), Math.max(0, Math.abs(pl.pos.z - B.z) - B.bz)), sp = Math.hypot(pl.vel.x, pl.vel.z), to = V(B.x - pl.pos.x, 0, B.z - pl.pos.z).normalize(), lean = (pl.vel.x * to.x + pl.vel.z * to.z) > 0.3 || pl.moving && pl.fwd.x * to.x + pl.fwd.z * to.z > 0.6; B.cool = Math.max(0, (B.cool || 0) - dt); const r = pl.pressing ? g.aim(1.6) : null, hand = r?.c === B.c;
    if (B.cool || (!hand && !(gap < 0.4 && lean))) return; B.cool = hand ? 0.5 : 0.7; const hard = hand || pl.running || sp > 2.6; jolt(g, B, hand ? r.p : pl.pos, hard ? 0.75 : 0.2);
  },
  bat(h, g, dt, d) { flap(h, g, dt, d); },
  virus(h, g, dt, d) { const { s, fx, pl } = g; h.life -= dt; if (h.life <= 0) { h.dead = true; return; } if (Math.random() < dt * 16) fx.add({ x: h.x + rnd(-0.7, 0.7), y: h.y + rnd(0.1, 1.5), z: h.z + rnd(-0.7, 0.7), vx: rnd(-0.3, 0.3), vz: rnd(-0.3, 0.3), vy: 0.12, drag: 0.6, life: 3.2, s0: 0.35, s1: 1.2, a: 0.2, r: 0.62, gr: 0.16, b: 0.2, zone: h.zone }); if (d > h.r || Math.abs(pl.pos.y - h.y) > 1.4 || g.watch) return; const k = s.filter; s.raw('infection', 5 * k * dt, 'Something in the air'); s.say('virus', 'You breathe it in. It tastes sweet.', 12, 'bad'); if (Math.random() < dt * 0.22 * k) s.catch(pickr(['lung', 'rat', 'pinkeye', 'dengue', 'blood'])); },
};
function crush(g, h, p, side) {
  const { s, a, pl } = g, at = h.mid.clone().setY(h.y + 0.92); g.rare('press'); a.burst({ f: 700, dur: 0.1, vol: 1, pos: at }); a.burst({ f: 1900, dur: 0.05, vol: 0.9, pos: at }); g.gush(at, 40); pl.kick = 1.6; if (g.lost[p] ? g.fake[p] : Math.random() < 0.6) { s.log('The press comes down on your arm and does not give it back', 'bad'); g.loseLimb(p, 'an iron press'); return; }
  s.log('The press comes down on your arm. Everything in it breaks.', 'bad'); g.hitAt = { p, k: 'cut', a: 0.8, n: 3 }; s.hurt(24, 'an iron press'); g.hitAt = null; g.wound(p, 60, 'bruise', 0.95); s.cut(10, 0.3); s.add('bones', 30, true, 'A crushed arm'); if (!s.dead) g.breakHand(side);
}
// ---- glass
const smash = (h, g, quiet) => { h.done = true; h.mesh.visible = false; if (h.it) g.drop(h.it); if (!quiet) g.net?.tell('trap', { i: h.hid, k: 'smash' }, true); };
function jolt(g, B, p, chance) { const l = B.l.filter((q) => !q.done && !q.tilt).sort((a, b) => dist2(a.x, a.z, p.x, p.z) - dist2(b.x, b.z, p.x, p.z)); if (!l.length) return; g.a.glass(0.05, l[0]); l.slice(0, 4).forEach((q, i) => { q.tilt = 0.01 + i * 0.4; q.go = Math.random() < chance / (1 + i * 0.7); q.from = p; }); }
function topple(h, g) { // off the edge furthest from you, and down
  const m = h.mesh, B = h.B, w = g.w, P = h.from || g.pl.pos, long = B.bx > B.bz, v = long ? V(0, 0, Math.sign(B.z - P.z) || 1) : V(Math.sign(B.x - P.x) || 1, 0, 0); smash(h, g); m.visible = true; const u = v.clone().multiplyScalar(1.15); w.anims.push((dt) => { const out = Math.abs(m.position.x - B.x) > B.bx || Math.abs(m.position.z - B.z) > B.bz; if (out) u.y -= 9.8 * dt; m.position.addScaledVector(u, dt); m.rotation.x += v.z * dt * 9; m.rotation.z -= v.x * dt * 9; const f = w.groundAt(m.position.x, m.position.z, Math.min(m.position.y, B.y + 0.5), 0.05).y; if (m.position.y > f + 0.04) return false; m.visible = false; g.soon.push(() => { g.net?.tell('shatter', { c: h.chem, p: [m.position.x, f, m.position.z] }); g.shatter(h.chem, V(m.position.x, f + 0.02, m.position.z)); }); return true; });
}
const SPLAT = { acid: [0.55, 1.1, 0.15], toxin: [0.15, 0.6, 1.2], virus: [1.2, 0.18, 0.22] };
export const Perils = {
  // Glass everywhere, and whatever was in it.
  shatter(chem, p) {
    const { w, s, fx, a, pl } = this, f = w.groundAt(p.x, p.z, p.y + 0.1, 0.1).y, C = SPLAT[chem], Z = w.zoneAt(p.x, f + 0.5, p.z), area = w.areas.find((q) => q.zone === Z); a.glass(0.5, p); a.burst({ f: 3600, dur: 0.5, vol: 0.2, pos: p });
    for (let i = 0; i < 34; i++) { const q = i % 2; fx.add({ x: p.x, y: p.y + 0.05, z: p.z, vx: rnd(-2.2, 2.2), vy: rnd(0.4, 2.4), vz: rnd(-2.2, 2.2), g: 9.8, life: 1.4, s0: q ? 0.012 : 0.022, s1: 0.012, a: 0.95, glow: q ? 0 : 1, r: q ? 0.5 : C[0], gr: q ? 0.56 : C[1], b: q ? 0.54 : C[2], floor: f + 0.01 }); }
    shards(w, p, f); w.hazards.push({ type: 'glass', x: p.x, y: f, z: p.z, r: 0.45, area }); if (w.hazards.length > 900) w.hazards.splice(w.hazards.findIndex((h) => h.hid === undefined), 1);
    if (chem === 'acid') { this.spill(p.x, f, p.z, 1.3, 'acid'); w.hazards.push({ type: 'acid', x: p.x, y: f, z: p.z, r: 0.5, area }); fx.puff(V(p.x, f + 0.1, p.z), 6, { r: 0.6, gr: 0.75, b: 0.35, a: 0.35, vy: 0.5 }); } else if (chem === 'toxin') w.hazards.push({ type: 'gascloud', x: p.x, y: f, z: p.z, r: 1.7, life: 11, zone: Z }); else w.hazards.push({ type: 'virus', x: p.x, y: f, z: p.z, r: 1.5, life: 10, zone: Z, area });
    const near = p.distanceTo(V(pl.pos.x, clamp(p.y, pl.pos.y, pl.eyePos.y), pl.pos.z)); if (near < 0.95 && !this.watch && !s.dead) { const k = 1 - near / 1.4; if (chem === 'acid') { s.hurt(11 * k, 'splashed acid'); s.add('chemical', 16 * k, true, 'Splashed acid'); s.add('skin', 12 * k, true, 'Splashed acid'); if (p.y > pl.pos.y + 1) s.add('vision', 18 * k, true, 'Acid in the eyes'); s.log('It splashes you, and it burns', 'bad'); } else { s.hurt(3 * k, 'flying glass'); s.cut(3, 0.05); } }
    for (const c of w.critters) if (!c.dead && !c.in && !c.held && !c.rider && Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) < (chem === 'acid' ? 0.7 : 0.3)) killCritter(c, w, this); for (const c of w.crowds || []) c.squash(p, 0.6);
    const W = this.worker; if (W && !W.dead && !W.puppet && W.pos.distanceTo(V(p.x, W.pos.y, p.z)) < 1.1 && Math.abs(W.pos.y + 0.9 - p.y) < 1.3) W.shot(chem === 'acid' ? 26 : 12, W.pos.y + 0.9, null); this.worker?.hear(p, 14);
  },
  // Thrown glass breaks on the first body it meets.
  flaskHits(t, dt) {
    if (!t.m.chem) return false; t.age = (t.age || 0) + dt; const p = t.m.position, on = (x, y, z, h = 1.8) => Math.hypot(x - p.x, z - p.z) < 0.34 && p.y > y && p.y < y + h, W = this.worker, P = this.pl.pos; let hit = W && !W.dead && on(W.pos.x, W.pos.y, W.pos.z) || this.ent.state === 'hunt' && on(this.ent.pos.x, this.ent.pos.y, this.ent.pos.z, 2.1); if (t.age > 0.15) for (const q of this.net?.others || []) hit ||= q.live && on(q.x, q.y, q.z); if (t.ghost && t.age > 0.1) hit ||= !this.watch && on(P.x, P.y, P.z, this.pl.eye + 0.1); if (!hit) return false; junk(t.m); this.shatter(t.m.chem, p.clone()); return true;
  },
  throwFlask(soft) { const [c, sh] = this.chems?.pop() || [pickr(CHEMS), 'tube']; this.items.flask--; this.hud.inv(this.items); this.pl.body.play('hit', 0.35); this.lob(MAKE.flask(null, c, sh), 'flask', { soft }); },
  // A bullet, a fist or a blast that meets a bat or a flask.
  hitPeril(o, d, max, r = 0.12) {
    let n = 0; for (const h of this.w.hazards) { if (h.done || (h.type !== 'bat' && h.type !== 'flask')) continue; const c = h.type === 'bat' ? h.p : V(h.x, h.y + 0.07, h.z), q = c.clone().sub(o), t = q.dot(d); if (t < 0 || t > max || q.lengthSq() - t * t > r * r) continue; n++; if (h.type === 'bat') downBat(h, this); else { smash(h, this); const p = V(h.x, h.y, h.z); this.net?.tell('shatter', { c: h.chem, p: p.toArray() }); this.shatter(h.chem, p); } } return n;
  },
  blastPerils(p, R) { for (const h of this.w.hazards.slice()) { if (h.done) continue; const c = h.type === 'bat' ? h.p : h; if (h.type === 'bat' && c.distanceTo(p) < R * 0.7) downBat(h, this); else if (h.type === 'flask' && Math.hypot(h.x - p.x, h.y - p.y, h.z - p.z) < R * 0.7) { smash(h, this, true); this.shatter(h.chem, V(h.x, h.y, h.z)); } } },
};
let shardG = null;
function shards(w, p, f) {
  shardG ??= [0, 1, 2].map((n) => { const R = new Rng(n + 5), l = []; for (let i = 0; i < 15; i++) { const s = R.range(0.012, 0.05), a = R.range(0, 6.28), d = Math.sqrt(R.f()) * 0.42; const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, s, 0, s * 0.3, s * 0.2, 0, s], 3)); t.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2)); t.rotateX(R.range(-0.4, 0.4)).rotateY(R.range(0, 6)).translate(Math.cos(a) * d, 0.012, Math.sin(a) * d); t.computeVertexNormals(); l.push(t); } return mergeGeometries(l); });
  const m = new THREE.Mesh(pickr(shardG), mats.glass); m.position.set(p.x, f, p.z); m.rotation.y = rnd(6.28); m.renderOrder = 2; w.group.add(m);
}

// ---- the bat
const wake = (h, g, quiet) => { if (h.st !== 'hang') return; h.st = 'fly'; h.t = rnd(25, 45); h.dive = rnd(3, 7); h.p.y -= 0.18; h.v.set(rnd(-1, 1), -0.6, rnd(-1, 1)); g.a.burst({ f: 900, dur: 0.3, vol: 0.3, pos: h.p }); if (!quiet) { g.net?.tell('trap', { i: h.hid, k: 'wake' }); g.rare('bat'); g.s.say('bat1', 'Something lets go of the ceiling', 60, 'bad'); } };
function downBat(h, g, quiet) { if (h.done) return; h.done = true; if (!quiet) { g.net?.tell('trap', { i: h.hid, k: 'smash' }, true); g.s.log('The bat drops out of the air', 'good'); } g.a.tone({ f: 6200, f2: 3000, dur: 0.18, vol: 0.12, pos: h.p }); const m = h.mesh; let v = 0; m.fold(0.55); g.soon.push(() => g.w.anims.push((dt) => { v += 9.8 * dt; m.position.y -= v * dt; m.rotation.x += dt * 5; const f = g.w.groundAt(m.position.x, m.position.z, m.position.y + 0.05, 0.05).y; if (m.position.y > f + 0.03) return m.position.y < -30; m.position.y = f + 0.03; m.rotation.set(Math.PI, rnd(6), 0); return true; })); }
// ---- the big mosquito: a punch that lands on it kills it, and what falls can be eaten
export function bigBug(g, max = 1.75) { const e = g.pl.eyePos, f = g.pl.fwd; return g.w.hazards.find((h) => { if (!h.big || h.type !== 'mosq' || h.done || !h.m) return false; const q = h.m.position.clone().sub(e), t = q.dot(f); return t > 0.05 && t < max && q.lengthSq() - t * t < 0.11 * 0.11 && g.w.clear(e, h.m.position); }); }
export function swatBig(h, g, quiet) {
  if (h.done || !h.m) return; h.done = h.gone = true; h.loop?.gain(0); const m = h.m, w = g.w, p = m.position; if (!quiet) { if (h.hid !== undefined) g.net?.tell('trap', { i: h.hid, k: 'smash' }, true); g.s.log('You crush the mosquito in the air', 'good'); }
  g.a.burst({ f: 520, dur: 0.09, vol: 0.4, pos: p.clone() }); g.fx.puff(p, 3, { r: 0.24, gr: 0.02, b: 0.02, a: 0.5, s1: 0.1 }); m.wings.forEach((q, i) => (q.rotation.z = (i ? -1 : 1) * 1.1)); let v = 0;
  g.soon.push(() => w.anims.push((dt) => {
    v = Math.min(v + 9.8 * dt, 5); p.y -= v * dt; m.rotation.x += dt * 6; const Z = w.zoneAt(p.x, p.y + 0.1, p.z); let f = w.groundAt(p.x, p.z, p.y + 0.05, 0.05).y; if (Z?.flood) f = Math.max(f, Z.y0 + Z.flood); if (f < -1) f = Math.max(f, WATER_Y); if (p.y > f + 0.02) return p.y < -30;
    p.y = f; m.rotation.set(0, rnd(6), Math.PI); m.updateMatrixWorld(true); p.y += f + 0.004 - new THREE.Box3().setFromObject(m, true).min.y; const o = { kind: 'item', nid: h.hid !== undefined ? `mq${h.hid}` : undefined, pos: V(p.x, f + 0.03, p.z), r: 0.24, mesh: m, hold: 0.8, act: 'eat', label: () => 'Eat the mosquito', use: () => { g.take(o); g.eat(3, { gut: 0.12 }, 'It crunches, and then it bursts. Some of that blood was yours.', { mental: 8, infection: 5 }, 'Eating a mosquito', 0.2); } }; w.interactables.push(o); return true; }));
}
function flap(h, g, dt, d) {
  if (h.done) return; const { w, pl, s, a } = g, m = h.mesh, e = pl.eyePos, near = h.p.distanceTo(e), R = h.area.room; if (h.st === 'hang') { m.position.copy(h.p); m.rotation.set(0, h.hid || 0, 0); m.hang(s.time); if (!g.watch && near < 4.2 && Math.random() < dt * (pl.running ? 1.1 : near < 2.6 ? 0.45 : 0.1)) wake(h, g); return; }
  h.t -= dt; h.dive -= dt; h.bite -= dt; h.turn = (h.turn || 0) - dt; const same = g.zone === h.area.zone && !g.watch && !s.dead && !pl.under; if (h.turn <= 0) { h.turn = rnd(0.25, 0.8); h.to = V(rnd(R.x0 + 0.7, R.x1 - 0.7), rnd(h.area.y + 1.3, h.top - 0.4), rnd(R.z0 + 0.7, R.z1 - 0.7)); } if (h.dive <= 0) { h.dive = rnd(4, 9); if (same) h.swoop = 1.6; }
  let goal = h.to, sp = 3.1; if (h.swoop > 0) { h.swoop -= dt; goal = V(e.x, e.y - 0.05, e.z); sp = 4.6; if (near < 0.42) { h.swoop = 0; h.turn = 0; pl.kick = Math.max(pl.kick, 0.7); a.burst({ f: 1200, dur: 0.22, vol: 0.4 }); if (h.bite <= 0 && Math.random() < 0.6) { h.bite = rnd(5, 9); s.hurt(3.2, 'a bat'); s.cut(3, 0.08); s.add('infection', 8, true, 'A bat bite'); if (Math.random() < 0.25) s.catch('rat'); s.log('The bat bites you and is gone again', 'bad'); } else s.say('batwing', 'Wings beat against your face', 5, 'bad'); s.add('mental', 5, true, 'A bat in your face'); } } else if (h.t <= 0) { goal = h.home; if (h.p.distanceTo(h.home) < 0.35) { h.p.copy(h.home); h.v.set(0, 0, 0); h.st = 'hang'; h.swoop = 0; return; } }
  const want = goal.clone().sub(h.p).normalize().multiplyScalar(sp); h.v.lerp(want, 1 - Math.exp(-dt * (h.swoop > 0 ? 6 : 3.4))); const l = h.v.length() * dt; if (l > 1e-5) { const q = w.ray(h.p, h.v.clone().normalize(), l + 0.16); if (q) { h.v.reflect(q.n).multiplyScalar(0.8); h.turn = 0; h.swoop = 0; } else h.p.addScaledVector(h.v, dt); } h.p.x = clamp(h.p.x, R.x0 + 0.25, R.x1 - 0.25); h.p.z = clamp(h.p.z, R.z0 + 0.25, R.z1 - 0.25); h.p.y = clamp(h.p.y, h.area.y + 0.4, h.top - 0.05); h.x = h.p.x; h.z = h.p.z;
  m.position.copy(h.p); m.position.y += Math.sin(s.time * 24) * 0.02; m.rotation.set(0, Math.atan2(-h.v.x, -h.v.z), clamp(h.v.x * 0.1, -0.4, 0.4)); m.flap(s.time); if (Math.random() < dt * 9) a.burst({ f: rnd(500, 900), dur: 0.05, vol: 0.09, pos: h.p }); if (Math.random() < dt * 1.6) a.tone({ f: rnd(6500, 8200), f2: 5200, dur: 0.05, vol: 0.05, pos: h.p });
}
// What a friend did to one of these.
export function perilSprung(h, g, k, late) { if (h.type === 'mosq') { if (late) { h.done = h.gone = true; if (h.m) h.m.visible = false; } else swatBig(h, g, true); return true; } if (h.type === 'bat') { if (k === 'wake') wake(h, g, true); else if (late) { h.done = true; h.mesh.visible = false; } else downBat(h, g, true); return true; } if (h.type === 'flask') { smash(h, g, true); return true; } return false; }
