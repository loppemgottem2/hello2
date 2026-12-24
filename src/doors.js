// Ways a door can be shut: boarded up, padlocked, hidden in the wall, or holding back a room full of water.
import * as THREE from 'three';
import { mats } from './textures.js';
import { boxUV } from './world.js';
import { DOOR_W, DOOR_H, H, CEIL } from './layout.js';
import { clamp, damp, dist2, rnd, pickr } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const M = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; return o; };

// Called while the building goes up, once per door that has a leaf.
export function dressDoor(w, d, door, special) {
  const { rng } = w, y = d.level * H, ax = d.axis === 'x', near = d.a === w.L.spawn || d.b === w.L.spawn; if (d.drown) { door.drown = d.drown; return; } if (d.secret || near) return;
  if (rng.chance(0.085)) { // boards nailed across the front
    const s = rng.sign(), g = new THREE.Group(), n = rng.int(3, 5), B = { l: [], p: V(d.px, y + 1.2, d.pz), s, d, door, hits: 0, n: ax ? V(s, 0, 0) : V(0, 0, s) }; g.position.set(d.px, y, d.pz); g.rotation.y = ax ? s * Math.PI / 2 : s > 0 ? 0 : Math.PI;
    for (let i = 0; i < n; i++) { const m = M(boxUV(DOOR_W + rng.range(0.16, 0.36), rng.range(0.15, 0.21), 0.028), mats.dWood, rng.range(-0.05, 0.05), 0.35 + (i / (n - 1)) * 1.65 + rng.range(-0.06, 0.06), 0.205 + (i % 2) * 0.03, 0, 0, rng.range(-0.16, 0.16)); for (const q of [-1, 1]) for (const v of [-0.035, 0.035]) m.add(M(new THREE.CylinderGeometry(0.007, 0.007, 0.008, 7).rotateX(Math.PI / 2), mats.steel, q * (DOOR_W / 2 + 0.02), v, 0.017)); m.hp = rng.int(3, 5); g.add(m); B.l.push(m); }
    w.group.add(g); B.g = g; const t = 0.13, o = ax ? [d.px + s * 0.22, d.pz] : [d.px, d.pz + s * 0.22]; B.c = w.col(o[0] - (ax ? t : DOOR_W / 2), y, o[1] - (ax ? DOOR_W / 2 : t), o[0] + (ax ? t : DOOR_W / 2), y + 2.2, o[1] + (ax ? DOOR_W / 2 : t), 'wood'); B.c.boards = B; door.boards = B; door.open = false;
  } else if (rng.chance(0.1)) { // a hasp and padlock on both faces
    door.lock = { hp: rng.int(3, 6), ms: [] }; door.open = false; door.stuck = 0; const x = DOOR_W - 0.3; for (const s of [-1, 1]) { const g = new THREE.Group(); g.add(M(boxUV(0.15, 0.04, 0.006), mats.steel, 0.02, 0.05, 0), M(new THREE.TorusGeometry(0.019, 0.0048, 7, 16, Math.PI), mats.steel, 0, 0.028, 0.014 * s), M(boxUV(0.056, 0.05, 0.022), mats.brass, 0, 0, 0.014 * s), M(new THREE.CylinderGeometry(0.005, 0.005, 0.003, 8).rotateX(Math.PI / 2), mats.black, 0, -0.006, 0.0262 * s)); g.position.set(x, 1.22, s * 0.04); door.g.add(g); door.lock.ms.push(g); } w.keysWanted = (w.keysWanted || 0) + 1;
  }
}
// A slab of wall that is not a wall.
export function secretPanel(w, d) { const g = new THREE.Group(), W = DOOR_W + 0.06, zone = w.zones.get(d.a * 2 + (w.L.rooms[d.a].dbl ? 0 : d.level)) || {}, m = M(boxUV(W, DOOR_H + 0.04, 0.27), mats.dStone, W / 2 - 0.13, DOOR_H / 2, 0); g.add(m); for (const s of [-1, 1]) { g.add(M(boxUV(0.014, DOOR_H, 0.004), mats.black, -0.125, DOOR_H / 2, s * 0.137), M(boxUV(0.014, DOOR_H, 0.004), mats.black, W - 0.135, DOOR_H / 2, s * 0.137), M(boxUV(0.09, 0.03, 0.004), mats.dRust, W - 0.24, 1.1, s * 0.137)); } return g; }

export const DoorWork = {
  // Returns true when the door will not open yet.
  barred(d, p) {
    const s = this.s, I = this.items; if (d.boards) { const side = V(this.pl.pos.x - p.x, 0, this.pl.pos.z - p.z).dot(d.boards.n); if (I.crowbar && side > 0) { this.pl.body.play('hit', 0.5); this.hitBoards(d.boards, 5, d.boards.p); s.say('pry', 'You lever a board off with the crowbar', 4); } else { s.say('boarded', side > 0 ? 'Boarded up. Hit the boards to break them off.' : 'Something is nailed across the other side', 5); audio(this).hit('wood', p); if (side <= 0) this.hitBoards(d.boards, 1, d.boards.p); } return true; }
    if (d.lock) { if (I.key) { I.key--; this.hud.inv(I); d.lock.ms.forEach((m) => (m.visible = false)); d.lock = null; audio(this).metal({ f: 1200, vol: 0.2, dur: 0.12, pos: p }); s.log('The key turns. The padlock drops open.', 'good'); return false; } s.say('locked', 'Padlocked. A key would open it, or a lot of force.', 5); audio(this).metal({ f: 620, vol: 0.3, dur: 0.3, pos: p }); return true; }
    if (d.secretly) { const c = d.secretly; d.secretly = null; this.w.nav?.reset(); this.rare('secret'); audio(this).groan(p, 0.4, 70, 2.2); s.log('The wall moves', 'bad'); c.zone && (c.zone.opened = true); }
    if (d.drown && !d.open) { this.flood(d, p); } return false;
  },
  breakLock(d, k, p) { if (!d.lock) return; const a = audio(this); d.lock.hp -= k; a.metal({ f: rnd(700, 1100), vol: 0.4, dur: 0.4, pos: p }); if (Math.random() < 0.55) this.fx.sparks(p, 14); if (d.lock.hp > 0) { this.s.say('lk', 'The padlock jumps', 3); return; } const m = d.lock.ms; d.lock = null; for (const q of m) { let t = 0, v = 0; this.w.anims.push((dt) => { t += dt; v += 9 * dt; q.position.y -= v * dt; q.rotation.z += dt * 6; if (q.position.y < 0.03) { q.position.y = 0.03; return true; } return false; }); } this.fx.sparks(p, 24); a.metal({ f: 420, vol: 0.5, dur: 0.6, pos: p, at: 0.3 }); this.s.log('The padlock breaks', 'good'); },
  hitBoards(B, k, p) {
    const w = this.w, a = audio(this); while (k > 0 && B.l.length) { let i = 0; B.l.forEach((m, j) => { if (Math.abs(B.g.position.y + m.position.y - p.y) < Math.abs(B.g.position.y + B.l[i].position.y - p.y)) i = j; }); const m = B.l[i], u = Math.min(k, m.hp); m.hp -= u; k -= u; m.rotation.z += rnd(-0.03, 0.03); m.position.z += 0.004; a.hit('wood', p); this.splinters(V(B.p.x, p.y, B.p.z).addScaledVector(B.n, 0.25), B.n); if (m.hp > 0) break;
      B.l.splice(i, 1); a.burst({ f: 900, dur: 0.18, vol: 0.6, pos: p }); a.creak(p, 0.2); let t = 0; const v = V(rnd(-0.4, 0.4), 1, rnd(0.6, 1.4)), r = V(rnd(-4, -1), 0, rnd(-3, 3)), end = 0.03 + Math.random() * 0.03; this.w.anims.push((dt) => { t += dt; v.y -= 9.8 * dt; m.position.addScaledVector(v, dt); m.rotation.x += r.x * dt; m.rotation.z += r.z * dt; if (m.position.y < end) { m.position.y = end; m.rotation.set(-Math.PI / 2, 0, m.rotation.z); a.hit('wood', B.p); return true; } return t > 4; }); }
    if (!B.l.length && !B.gone) { B.gone = true; B.c.on = false; B.door.boards = null; this.s.log('The last board comes off', 'good'); }
  },
  splinters(p, n) {
    const s = this.s, fx = this.fx, P = this.pl; for (let i = 0; i < 9; i++) fx.add({ x: p.x, y: p.y, z: p.z, vx: n.x * rnd(0.5, 3) + rnd(-1.5, 1.5), vy: rnd(-0.3, 2.4), vz: n.z * rnd(0.5, 3) + rnd(-1.5, 1.5), g: 9.8, life: 1.2, s0: rnd(0.008, 0.02), s1: 0.008, a: 1, r: 0.34, gr: 0.22, b: 0.11, floor: P.pos.y + 0.01 });
    if (!this.items.crowbar && !this.items.wrench && Math.random() < 0.11) { s.hurt(3, 'a wood splinter'); s.cut(6, 0.12); this.drip(); s.say('spl', 'A splinter goes deep into your hand', 5, 'bad'); }
    if (Math.random() < 0.2) { const x = p.x + n.x * rnd(0.2, 0.9) + rnd(-0.4, 0.4), z = p.z + n.z * rnd(0.2, 0.9) + rnd(-0.4, 0.4), y = this.w.groundAt(x, z, P.pos.y + 0.2, 0.3).y, g = new THREE.Group(); for (let i = 0; i < 4; i++) g.add(M(new THREE.ConeGeometry(0.005, rnd(0.08, 0.16), 4), mats.dWood, rnd(-0.06, 0.06), 0.012, rnd(-0.06, 0.06), Math.PI / 2 + rnd(-0.3, 0), 0, rnd(6))); g.position.set(x, y, z); this.w.group.add(g); this.w.hazards.push({ type: 'splinter', x, y, z, r: 0.17, mesh: g, zone: this.zone }); }
  },
  blowDoor(d, q) { if (d.boards) this.hitBoards(d.boards, 30, d.boards.p); if (d.lock) { d.lock.ms.forEach((m) => (m.visible = false)); d.lock = null; } if (d.gone) return; const p = V(d.g.position.x, d.g.position.y + 1.2, d.g.position.z); if (d.drown) this.flood(d, p); d.stuck = 0; if (!d.open) { d.open = true; d.gone = true; d.c.on = false; const v = V(p.x - q.x, 0, p.z - q.z).normalize().multiplyScalar(4), s = d.g.position; let t = 0, y = s.y, vy = 1.2; this.w.anims.push((dt) => { t += dt; vy -= 9 * dt; s.addScaledVector(v, dt * Math.max(0, 1 - t)); const r = this.w.resolve({ x: s.x, z: s.z }, 0.1, y + 0.3, y + 1); if (r) v.multiplyScalar(0); s.y = Math.max(y + 0.05, s.y + vy * dt); d.g.rotation.x = Math.min(Math.PI / 2, d.g.rotation.x + dt * 2.6); return t > 1.6; }); } },
  // An explosion opens the pipes near it.
  burstPipes(q, R) { const w = this.w; let n = 0; for (const u of w.pipeRuns) { if (n > 1 || u.cut) continue; const k = clamp(V().subVectors(q, u.p0).dot(u.d), 0.2, Math.max(0.2, u.len - 0.2)), p = u.p0.clone().addScaledVector(u.d, k), out = V().subVectors(q, p); if (out.length() > R) continue; u.cut = true; n++; out.normalize(); p.addScaledVector(out, u.r); w.leaks.push({ p, d: out, area: u.area, kind: 'spray', temp: pickr(['cold', 'cold', 'hot', 'boil']), pace: 'fast', floor: u.area.y + 0.03, on: 1, flow: 1, rate: 1, next: 0, side: V(-out.z, 0, out.x) }); audio(this).metal({ f: 130, vol: 0.7, dur: 1.4, pos: p }); w.sounds.push({ type: 'steam', pos: p.clone(), vol: 0.12 }); } if (n) this.s.log('The blast tears a pipe open'); },
  forceDoor(d, p, only) { if (d.boards) { this.hitBoards(d.boards, 30, d.boards.p); } if (d.lock) this.breakLock(d, 99, d.boards?.p || p); d.stuck = 0; if (!only && !d.open && !d.gone) { const c = d.c; this.door(d, V((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, (c.z0 + c.z1) / 2)); audio(this).metal({ f: 110, vol: 0.7, dur: 1.1, pos: p }); } },
  // Everything behind the door comes out at once.
  flood(d, p) {
    const Z = d.drown, w = this.w; d.drown = null; w.nav?.reset(); if (Z.drained) return; Z.drained = true; for (const q of w.L.doors) if (q.door?.drown === Z) q.door.drown = null; this.rare('drowned'); this.s.log('The door is ripped out of your hand. The whole room is water.', 'bad'); const a = audio(this), out = V(this.pl.pos.x - p.x, 0, this.pl.pos.z - p.z), ax = Math.abs(d.c.x1 - d.c.x0) < 0.2, dir = ax ? V(Math.sign(out.x) || 1, 0, 0) : V(0, 0, Math.sign(out.z) || 1), y0 = Z.y0; Z.drownT = 0;
    a.burst({ f: 260, dur: 6.5, vol: 1, pos: p, brown: true, type: 'lowpass', ref: 5 }); a.burst({ f: 1100, dur: 5, vol: 0.55, pos: p, ref: 5, sweep: 0.5 }); const side = ax ? V(0, 0, 1) : V(1, 0, 0), T = 8.5, m = w.drownM?.get(Z); let t = 0; const other = w.zoneAt(p.x + dir.x, p.y, p.z + dir.z); d.stuck = 0; this.pl.kick = 1;
    w.anims.push((dt) => {
      t += dt; const k = Math.max(0, 1 - t / T), h = 3.7 * k * k, F = Math.min(2.2, h + 0.15); if (m) m.position.y = y0 + Math.max(0.02, h); Z.pour = k; if (this.dead) return true;
      for (let i = 0; i < 26 * k + 2; i++) { const u = rnd(-0.7, 0.7), v = rnd(0, F), sp = 3 + 4 * k; this.fx.add({ x: p.x + side.x * u, y: y0 + v, z: p.z + side.z * u, vx: dir.x * sp * rnd(0.7, 1.2) + side.x * u * 1.6, vy: rnd(-0.4, 1.4), vz: dir.z * sp * rnd(0.7, 1.2) + side.z * u * 1.6, g: 9, life: rnd(0.5, 1.1), s0: rnd(0.06, 0.2), s1: rnd(0.2, 0.5), a: 0.5, r: 0.17, gr: 0.2, b: 0.19, floor: y0 + 0.02, zone: other }); }
      const P = this.pl, rx = P.pos.x - p.x, rz = P.pos.z - p.z, al = rx * dir.x + rz * dir.z, sd = Math.abs(rx * side.x + rz * side.z); if (al > -0.6 && al < 7 * k + 1 && sd < 0.9 + al * 0.35 && Math.abs(P.pos.y - y0) < 1) { P.vel.x += dir.x * 34 * k * dt; P.vel.z += dir.z * 34 * k * dt; this.s.raw('conductivity', 40 * dt, 'A room full of water'); this.s.warm(-6 * dt, 'Freezing water'); P.wetFeet = true; if (k > 0.55 && P.tumble <= 0 && t > 0.25 && !this.swept) { this.swept = true; P.knock(1.9); this.s.hurt(9, 'a wall of water'); this.s.log('It takes your legs away', 'bad'); } if (hud(this).face.dust.length) hud(this).face.rinse(); }
      if (t > 0.6 && !this.wetOut) { this.wetOut = true; for (let i = 0; i < 7; i++) this.spill(p.x + dir.x * rnd(0.4, 5) + side.x * rnd(-1.6, 1.6), y0, p.z + dir.z * rnd(0.4, 5) + side.z * rnd(-1.6, 1.6), rnd(1.2, 2.6), 'water'); }
      if (t > T) { Z.pour = 0; this.swept = this.wetOut = false; if (m) m.position.y = y0 + 0.02; return true; } return false;
    });
  },
};
const audio = (g) => g.a, hud = (g) => g.hud;
