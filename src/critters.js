// Spiders that walk on anything, rats, flies and mosquitoes.
import * as THREE from 'three';
import { mats } from './textures.js';
import { MAKE, rat, spider, mosquito } from './items.js';
import { nearify } from './player.js';
import { clamp, dist2, rnd } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

export function spawnCritter(w, type, p, n = null) {
  const m = type === 'rat' ? rat(false) : spider(type === 'big'); w.group.add(m); const pos = V(p.x, p.y, p.z), N = n ? n.clone() : UP.clone(), d = V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); d.addScaledVector(N, -d.dot(N)); if (d.lengthSq() < 1e-3) d.set(N.y, N.z, N.x); d.normalize();
  const c = { type, m, x: p.x, y: p.y, z: p.z, p: pos, n: N, d, area: p.area, t: rnd(3), hp: type === 'big' ? 2 : 1, home: pos.clone(), bite: 1, sp: 0, gait: rnd(9), q: new THREE.Quaternion(), vn: N.clone() }; sync(c, 1); w.critters.push(c); return c;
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
// Rats keep to the floor and look for the clearest way round.
function scurry(c, w, step) {
  const p = c.p, eye = V(p.x, p.y + 0.09, p.z); for (const t of [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.5, -2.5]) { const a = c.d.clone().applyAxisAngle(UP, t); if (w.ray(eye, a, 0.26, pass)) continue; const x = p.x + a.x * 0.12, z = p.z + a.z * 0.12, g = w.groundAt(x, z, p.y, 0.05, 0.03).y; if (Math.abs(g - p.y) > 0.06) continue; c.d.lerp(a, t ? 0.35 : 1).normalize(); const q = { x: p.x + c.d.x * step, z: p.z + c.d.z * step }; w.resolve(q, 0.1, p.y + 0.03, p.y + 0.14); p.x = q.x; p.z = q.z; p.y = w.groundAt(p.x, p.z, p.y, 0.07, 0.03).y; if (p.y < c.area.y - 1.2) { p.copy(c.home); } return true; }
  c.d.negate(); return false;
}
const face = (c, to) => { c.d.copy(to); c.d.addScaledVector(c.n, -c.d.dot(c.n)); if (c.d.lengthSq() < 1e-4) c.d.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).addScaledVector(c.n, -c.d.dot(c.n)); c.d.normalize(); };

export function critters(w, g, dt) {
  const { pl, s, a } = g, P = pl.pos;
  for (const c of w.critters) {
    if (c.dead) continue; if (c.rider) { ride(c, w, g, dt); continue; } if (c.hang) { c.m.position.set(c.x, c.y + Math.sin(s.time * 0.8) * 0.02, c.z); c.m.rotation.set(Math.PI / 2, s.time * 0.2, 0, 'YXZ'); continue; }
    const dy = c.y - P.y, d = dist2(P.x, P.z, c.x, c.z); if (d > 13 || Math.abs(dy) > 5) { c.m.visible = d < 24 && Math.abs(dy) < 5; continue; } c.m.visible = true; c.t -= dt; c.bite -= dt; let sp = 0; const isRat = c.type === 'rat', big = c.type === 'big';
    // nearest point of the player's body, not just the feet
    const hy = clamp(c.y, P.y, P.y + pl.eye), to = V(P.x - c.x, hy - c.y, P.z - c.z), reach = to.length();
    if (isRat) { if (d < 2.6 && Math.abs(dy) < 1 && !pl.crouch) { c.d.lerp(V(-to.x, 0, -to.z).normalize(), 0.2).normalize(); sp = 2.6; c.t = 1; if (Math.random() < dt * 1.5) a.tone({ f: rnd(2600, 3600), dur: 0.07, vol: 0.05, pos: c }); if (reach < 0.35 && c.bite <= 0 && Math.random() < dt) { c.bite = 6; s.hurt(2, 'a rat bite'); s.cut(4, 0.1); s.add('infection', 5); if (Math.random() < 0.3) s.catch('rat'); s.log('A rat bites your ankle', 'bad'); } } else { if (c.t <= 0) { c.t = rnd(1, 5); c.d.applyAxisAngle(UP, rnd(-1.6, 1.6)); c.go = Math.random() < 0.55; } sp = c.go ? 0.9 : 0; } } else {
      const alert = big ? 1.35 : 0.55; if (c.mad && (reach > 2.4 || pl.swim)) { c.mad = false; c.t = 0; } if (!c.mad && reach < alert && !pl.swim) { c.mad = big || Math.random() < dt * 1.6; if (c.mad && big) { a.burst({ f: 5200, dur: 0.4, vol: 0.13, pos: c, q: 2 }); s.say('big', 'You got too close to a black widow', 8, 'bad'); } }
      if (c.mad) { face(c, to); sp = reach > 0.4 ? (big ? 1.5 : 0.8) : 0; if (c.n.y < -0.5 && d < 0.5 && dy > 0) { mount(c, g); continue; } if (reach < 0.46 && c.bite <= 0) { if (Math.random() < 0.3) { mount(c, g); continue; } c.bite = big ? 1.8 : 3; if (!big) c.mad = Math.random() < 0.5; bite(c, g); } } else { if (c.t <= 0) { c.t = rnd(1, 5); c.go = Math.random() < (c.nest ? 0.4 : 0.6); const h = V().subVectors(c.home, c.p); if (h.length() > (c.nest ? 1 : 3)) face(c, h); else face(c, V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1))); } sp = c.go ? (big ? 0.24 : 0.2) : 0; }
    }
    if (sp) { const st = sp * dt; if (isRat) scurry(c, w, st); else for (let k = Math.ceil(st / 0.04), i = 0; i < k; i++) crawl(c, w, st / k); if (Math.random() < dt * sp * 3 && d < 6) a.burst({ f: rnd(3000, 5000), dur: 0.012, vol: big ? 0.06 : 0.02, pos: c }); }
    sync(c, Math.min(1, dt * 11)); legs(c, sp, dt);
  }
}
function legs(c, sp, dt) { c.gait += dt * (4 + sp * 16) * Math.min(1, sp * 8); if (c.m.sets) c.m.sets.forEach((l, i) => { const t = c.gait + i * Math.PI, k = Math.min(1, sp * 6); l.rotation.y = Math.sin(t) * 0.17 * k; l.position.y = Math.max(0, Math.cos(t)) * 0.006 * k; }); }
function bite(c, g) { const { s, a, pl } = g, big = c.type === 'big'; if (big) { s.hurt(6, 'a black widow bite'); s.add('poison', 20); s.cut(4, 0.08); a.grunt(1); pl.kick = 0.8; s.log('The black widow sinks its fangs into you', 'bad'); } else { s.hurt(1.2, 'a spider bite'); s.add('poison', 4); s.cut(1.5, 0.04); s.say('sbite', 'A spider bites you', 3, 'bad'); } }
// It is on you now.
export function mount(c, g) { c.rider = true; c.rt = 0; c.mad = false; c.bite = rnd(1.5, 3); g.w.group.remove(c.m); c.m = spider(c.type === 'big'); nearify(c.m); const arm = Math.random() < 0.7 ? g.pl.body.R : g.pl.body.L; c.arm = arm; arm.lo.add(c.m); g.s.say('rider', 'A spider is crawling up your arm. Hit to shove it off.', 5, 'bad'); g.s.add('mental', 6, true, 'A spider on you'); }
function ride(c, w, g, dt) {
  const { s } = g; c.rt += dt; c.bite -= dt; const y = 0.13 + 0.2 * (0.5 + 0.5 * Math.sin(c.rt * 1.1)), dir = Math.cos(c.rt * 1.1) > 0 ? 1 : -1, q = c.arm.lo.getWorldQuaternion(new THREE.Quaternion()).invert(), up = V(0, 1, 0).applyQuaternion(q); up.y = 0; if (up.lengthSq() < 1e-4) up.set(1, 0, 0); up.normalize(); c.m.position.set(up.x * (y > 0.25 ? 0.04 : 0.047), y, up.z * (y > 0.25 ? 0.04 : 0.047)); const f = V(0, -dir, 0); ax.crossVectors(up, f); mx.makeBasis(ax, up, f); c.m.quaternion.setFromRotationMatrix(mx); legs(c, 0.22, dt); s.raw('mental', 0.7 * dt, 'A spider on you');
  if (c.bite <= 0) { c.bite = rnd(2.5, 5); if (Math.random() < 0.6) bite(c, g); } if (c.rt > 16) shove(c, g);
}
export function shove(c, g) { const { pl, w } = g; c.arm.lo.remove(c.m); c.m = spider(c.type === 'big'); w.group.add(c.m); c.rider = false; const q = { x: pl.pos.x + pl.fwd.x * 0.7, z: pl.pos.z + pl.fwd.z * 0.7 }; w.resolve(q, 0.1, pl.pos.y + 0.1, pl.pos.y + 0.6); const gr = w.groundAt(q.x, q.z, pl.pos.y, 0.3).y; c.p.set(q.x, gr, q.z); c.n.set(0, 1, 0); c.vn.set(0, 1, 0); c.on = null; c.home.copy(c.p); c.bite = 3; c.t = 2; c.go = false; sync(c, 1); }
export function killCritter(c, w, g) {
  c.dead = true; if (c.rider) c.arm.lo.remove(c.m); w.group.remove(c.m); const kind = c.type === 'rat' ? 'rat' : c.type === 'big' ? 'deadbig' : 'deadspider', m = MAKE[kind](), y = w.groundAt(c.x + c.n.x * 0.1, c.z + c.n.z * 0.1, c.y + 0.02, 0.1).y; m.position.set(c.x + c.n.x * 0.1, y, c.z + c.n.z * 0.1); m.rotation.y = rnd(6); w.group.add(m); g.a.burst({ f: 500, dur: 0.14, vol: 0.4, pos: c, sweep: 0.5 });
  const o = { kind: 'item', item: kind, pos: V(m.position.x, y + 0.06, m.position.z), r: 0.3, mesh: m, act: 'eat' }; o.label = () => (kind === 'rat' ? 'Eat dead rat' : kind === 'deadbig' ? 'Eat dead black widow' : 'Eat dead spider');
  o.use = () => { g.take(o); if (kind === 'rat') g.eat(30, { gut: 0.3, rat: 0.12 }, 'Still warm.', { mental: 9, infection: 6 }, 'Eating a raw rat'); else if (kind === 'deadbig') g.eat(20, { gut: 0.3 }, 'The legs crunch. Your tongue goes numb.', { poison: 24, mental: 10 }, 'Eating a black widow'); else g.eat(6, { gut: 0.08 }, 'Bitter, and it pops.', { poison: 4, mental: 4 }, 'Eating a spider'); }; w.interactables.push(o);
}

// Clouds of small wings. Flies only gather; mosquitoes come for you.
export function swarm(h, g, dt, d) {
  const { pl, s, a } = g, fly = h.type === 'flies'; h.loop = h.loop || a.loop({ kind: 'buzz', pos: h }); h.scatter = Math.max(0, h.scatter - dt); const R = h.area.room;
  const see = !fly && d < 6 && Math.abs(pl.pos.y - h.area.y) < 1.5 && h.scatter <= 0 && !pl.under && g.zone === h.area.zone, tx = see ? pl.eyePos.x : h.home.x, tz = see ? pl.eyePos.z : h.home.z, ty = see ? pl.eyePos.y - 0.1 : h.home.y, l = Math.hypot(tx - h.x, tz - h.z) || 1, sp = Math.min((h.big ? 1.9 : 1.5) * dt, l); if (l > 0.3) { h.x = clamp(h.x + ((tx - h.x) / l) * sp, R.x0 + 0.3, R.x1 - 0.3); h.z = clamp(h.z + ((tz - h.z) / l) * sp, R.z0 + 0.3, R.z1 - 0.3); } h.yy = (h.yy ?? ty) + (ty - (h.yy ?? ty)) * dt * 2;
  h.loop?.move({ x: h.x, y: h.yy, z: h.z }); h.loop?.gain(h.scatter > 0 ? 0.004 : h.big ? 0.035 : fly ? 0.012 : 0.02); const k = 1 + h.scatter * 0.6;
  if (h.big) { if (!h.m) { h.m = mosquito(); g.w.group.add(h.m); } const t = s.time; h.m.position.set(h.x + Math.sin(t * 2.3) * 0.22 * k, h.yy + Math.sin(t * 3.1) * 0.12 * k, h.z + Math.cos(t * 1.9) * 0.22 * k); h.m.lookAt(pl.eyePos); h.m.wings.forEach((q, i) => (q.rotation.z = (i ? -1 : 1) * (0.2 + Math.sin(t * 160) * 0.7))); } else {
    if (!h.pts) { const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(new Float32Array(h.bugs.length * 3), 3)); h.pts = new THREE.Points(ge, mats.bug); h.pts.frustumCulled = false; h.pts.renderOrder = 4; g.w.group.add(h.pts); }
    const p = h.pts.geometry.attributes.position; h.bugs.forEach((b, i) => { b[0] += dt * b[2]; b[1] += dt * b[2] * 0.73; p.setXYZ(i, h.x + Math.sin(b[0]) * b[3] * k, h.yy + Math.sin(b[1] * 1.3) * b[3] * 0.6 * k, h.z + Math.cos(b[0] * 0.9 + b[1]) * b[3] * k); }); p.needsUpdate = true; }
  if (fly) { if (d < 1.3) { s.raw('mental', 0.25 * dt, 'Flies'); s.say('flies', 'Flies crawl at your eyes and lips', 40); } return; }
  if (see && d < 0.9) { h.bite -= dt; if (h.bite <= 0) { h.bite = h.big ? rnd(4, 8) : rnd(3, 7); s.hurt(h.big ? 2.6 : 0.4, h.big ? 'a giant mosquito' : 'mosquitoes'); s.add('infection', h.big ? 6 : 2.5, true); s.say('mosq', h.big ? 'A mosquito the size of your finger drinks from your neck' : 'Mosquitoes are biting you. Swat them.', 10, 'bad'); if (h.big) { s.cut(1, 0.05); if (Math.random() < 0.5) s.catch(Math.random() < 0.55 ? 'malaria' : 'dengue'); } else if (Math.random() < 0.06) s.catch('malaria'); } }
}
