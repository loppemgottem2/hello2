// Bare hands: what they do to people, what metal does to them, and what now and then comes off the ceiling.
import * as THREE from 'three';
import { mats } from './textures.js';
import { boxUV } from './world.js';
import { inPoly } from './rooms.js';
import { clamp, dist2, rnd, pickr } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const HARM = new Set(['grinder', 'press', 'virus', 'acid', 'oil', 'goo', 'glass', 'shard', 'nail', 'nails', 'splinter', 'ice', 'waste', 'slime', 'fire', 'mould', 'ivy', 'thorns', 'live', 'panel', 'steam', 'asbestos', 'radiation', 'toxic', 'sewage', 'net', 'trip', 'bear', 'mouse', 'needle', 'spike', 'neck', 'strange', 'mosq', 'web', 'puddle', 'gascloud', 'corpse']);
const edge = (l, x, z) => { let b = 9; for (let i = 0; i < l.length; i++) { const [ax, az] = l[i], [bx, bz] = l[(i + 1) % l.length], ux = bx - ax, uz = bz - az, k = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1)); b = Math.min(b, Math.hypot(ax + ux * k - x, az + uz * k - z)); } return b; };
export const Fists = {
  // How far a spot is from the nearest thing that could hurt you there.
  clearance(x, z, y = 0) {
    let b = 9; for (const h of this.w.hazards) { if (!HARM.has(h.type) || Math.abs(h.y - y) > 2.4) continue; b = Math.min(b, h.poly ? Math.min(...h.poly.map((l) => (inPoly(l, x, z) ? -1 : edge(l, x, z)))) : dist2(h.x, h.z, x, z) - (h.box ? h.box * 1.42 : h.len || h.r || 0.5)); }
    for (const l of this.w.leaks) if (Math.abs(l.floor - y) < 1.5) { const u = clamp((x - l.p.x) * l.d.x + (z - l.p.z) * l.d.z, 0, l.kind === 'jet' ? 5 : 1.4); b = Math.min(b, dist2(l.p.x + l.d.x * u, l.p.z + l.d.z * u, x, z) - 0.4); } return b;
  },
  // Where you wake up: the middle of the room, or the nearest place to it with nothing nasty underfoot.
  wakeAt(area, room) {
    let best = null; for (let i = 0; i < 160; i++) { const q = this.w.freeSpot(area, 0.45, { mark: false, tries: 6, allowReserved: true }); if (!q) continue; const c = this.clearance(q.x, q.z), d = dist2(q.x, q.z, room.cx, room.cz), v = Math.min(c, 1.3) * 5 - d; if (!best || v > best.v) best = { ...q, v, c }; } if (!best) return null;
    for (const c of this.w.critters) if (Math.hypot(c.x - best.x, c.z - best.z) < 4 && Math.abs(c.y) < 4) { c.calm = 25; c.mean = false; } return best;
  },
  // ---- hands
  handOf(s) { return ((this.hands ??= { '-1': { wear: 0, cost: 0 }, 1: { wear: 0, cost: 0 } })[s]); },
  get noHands() { return this.handOf(-1).broken && this.handOf(1).broken; },
  // Every blow against something hard costs the hand more than the last one did.
  knuckles(hard, why) {
    const s = this.s, B = this.pl.body, side = B.main, h = this.handOf(side); if (h.broken) return; if (h.fake) { this.a.metal({ f: 620, vol: 0.2, dur: 0.18 }); this.learn(side < 0 ? 'armL' : 'armR', 0.012); return; } h.wear += hard; const was = s.health, d = hard * Math.min(3, 0.35 + h.wear * 0.11); s.hurt(d, why); h.cost += Math.max(0, was - s.health);
    const st = h.wear > 11 ? 2 : h.wear > 4.5 ? 1 : 0; if (st > (h.st || 0)) { h.st = st; B.wound(side, st); s.log(st > 1 ? 'The skin over your knuckles splits. Your hand is bleeding.' : 'Your knuckles are swelling. They are turning purple.', 'bad'); if (st > 1) s.cut(5, 0.12); } else if (st < 2 && !h.st) s.say('fist', 'That hurt your hand', 25);
    if (h.st > 1 && Math.random() < 0.5) { s.cut(2.5, 0.05); this.handDrops(side, 5); }
    if (h.cost >= 60 && !s.dead) this.breakHand(side);
  },
  handDrops(side, n = 1) { const pl = this.pl; if (!pl.body.arms.visible) return; const p = pl.body.arm(side).hand.getWorldPosition(V()), fl = this.w.groundAt(p.x, p.z, pl.pos.y + 0.2, 0.2).y; for (let i = 0; i < n; i++) this.fx.add({ x: p.x + rnd(-0.03, 0.03), y: p.y, z: p.z + rnd(-0.03, 0.03), vx: rnd(-0.5, 0.5) * (n > 1), vy: rnd(0, 0.8) * (n > 1), vz: rnd(-0.5, 0.5) * (n > 1), g: 9.8, life: 1.6, s0: 0.009, s1: 0.009, a: 0.95, r: 0.36, gr: 0.015, b: 0.012, floor: fl + 0.01, onEnd: (q) => { if (this.dry() && Math.random() < 0.6 && !this.w._stop) this.spill(q.x, fl, q.z, rnd(0.03, 0.08)); } }); },
  breakHand(side) {
    const s = this.s, pl = this.pl, h = this.handOf(side); if (h.broken || h.fake) return; h.broken = true; h.st = 3; if (this.carry) this.letGo(0.1); pl.body.arm(side).broken = true; pl.body.wound(side, 3); pl.body.act = null; this.a.burst({ f: 1700, dur: 0.06, vol: 0.7, wet: 0 }); this.a.burst({ f: 420, dur: 0.16, vol: 0.6, wet: 0, at: 0.03 }); this.a.grunt(1.4); pl.kick = 1.6; s.add('bones', 16, true, 'A broken hand'); s.raw('mental', 9, 'A broken hand');
    s.log('Something in your hand snaps. It hangs off your wrist and will not close.', 'bad'); if (!this.handOf(-side).broken) { pl.body.setMain(-side); s.log(`You will have to use your ${side < 0 ? 'right' : 'left'} hand now`, 'bad'); } else s.log('Both your hands are useless', 'bad');
  },
  // Swelling goes down slowly. A split hand keeps dripping for a while. A broken one stays broken.
  handCare(dt) { if (!this.hands) return; for (const side of [-1, 1]) { const h = this.hands[side]; if (h.broken) continue; h.wear = Math.max(0, h.wear - dt * 0.035); if (h.st > 1) { h.dT = (h.dT ?? 1) - dt; if (h.dT < 0) { h.dT = rnd(1.2, 3.4); this.handDrops(side); } if (h.wear < 7) { h.st = 1; this.pl.body.wound(side, 1); } } else if (h.st === 1 && h.wear < 0.5) { h.st = 0; this.pl.body.wound(side, 0); } } },
  // ---- people within reach of a fist
  someone(max = 1.95) { const o = this.pl.eyePos, f = this.pl.fwd, r = this.w.ray(o, f, max); for (const [a, b] of [[0, 0], [0, -0.25], [0.14, -0.1], [-0.14, -0.1], [0, -0.55]]) { const d = V(f.x - f.z * a, f.y + b, f.z + f.x * a).normalize(), T = this.guns.target(o, d, max, 'me'); if (T && (T.hit.kind === 'worker' || T.hit.kind === 'peer') && (!r || r.t > T.t - 0.3)) return { ...T, d }; } return null; },
  smack() {
    const T = this.someone(); if (!T) return false; const I = this.items, tool = I.crowbar ? 26 : I.wrench ? 21 : 0, n = (tool || 5) * rnd(0.85, 1.15), f = V(this.pl.fwd.x, 0, this.pl.fwd.z).normalize(), p = this.pl.eyePos.clone().addScaledVector(T.d, T.t); this.a.hit('flesh', p); this.a.burst({ f: 240, dur: 0.12, vol: 0.55, pos: p, brown: true }); if (tool) this.a.metal({ f: 520, vol: 0.12, dur: 0.2, pos: p }); this.fx.puff(p, 2, { r: 0.26, gr: 0.02, b: 0.02, a: 0.4, s1: 0.12 }); this.pl.kick = Math.max(this.pl.kick, 0.3);
    if (T.hit.kind === 'worker') { const W = this.worker; W.shot(n, T.y, f, T.hit); if (!W.puppet && !W.dead) W.stagger(f, tool ? 1.3 : 0.8); } else { this.net.punch(T.hit.q, n, f); this.s.say('hitpal', 'You hit them', 3); } if (!tool) this.knuckles(0.22, 'punching somebody'); return true;
  },
  // Somebody hit you, by hand or with something thrown.
  punched(n, d, who = 'a friend') { const s = this.s, pl = this.pl; if (s.dead) return; if (this.inLocker) this.leaveLocker(true); s.hurt(n, who); pl.kick = Math.max(pl.kick, 0.9); if (d) { pl.vel.x += d[0] * 2.4; pl.vel.z += d[1] * 2.4; } this.a.hit('flesh'); this.a.burst({ f: 230, dur: 0.14, vol: 0.6, brown: true }); if (n > 15) { s.cut(5, 0.05); if (Math.random() < 0.25) { pl.knock(1.1); this.concuss(0.45); } } s.say('punched', n > 15 ? 'Something hard catches you across the head' : 'You are hit', 2, 'bad'); },
  // ---- the ceiling
  ceilingFalls(dt) {
    this.fallT = (this.fallT ?? rnd(50, 110)) - dt; if (this.fallT > 0) return; this.fallT = rnd(16, 28); const cold = this.zone?.air === 'freeze', pl = this.pl; if (Math.random() > (cold ? 0.3 : 0.065) || this.inLocker || this.nod || pl.swim || this.s.dead) return;
    const x = pl.pos.x + pl.vel.x * 0.75 + rnd(-0.55, 0.55), z = pl.pos.z + pl.vel.z * 0.75 + rnd(-0.55, 0.55); this.fallFrom(cold ? 'ice' : pickr(['slab', 'slab', 'plate']), x, z, pl.pos.y);
  },
  fallFrom(k, x, z, y, given) {
    const w = this.w, r = given || w.ray(V(x, y + 1.7, z), V(0, 1, 0), 9); if (!r || r.n.y > -0.7 || w.groundAt(x, z, y + 0.3).y < y - 1) return false; const top = given ? given.top : r.p.y, s0 = given?.s ?? rnd(0.8, 1.25); if (!given) this.net?.tell('fall', { k, x, z, y, top, s: s0 });
    const m = new THREE.Group(), add = (g, mt, px = 0, py = 0, pz = 0, ry = 0) => { const o = new THREE.Mesh(g, mt); o.position.set(px, py, pz); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; m.add(o); return o; };
    if (k === 'ice') for (let i = 0; i < 4; i++) add(new THREE.ConeGeometry(0.035 - i * 0.005, (0.62 - i * 0.12) * s0, 8).rotateX(Math.PI), mats.dIce, i ? Math.cos(i * 2.2) * 0.035 : 0, i * 0.05, i ? Math.sin(i * 2.2) * 0.035 : 0);
    else if (k === 'plate') { add(boxUV(0.62 * s0, 0.012, 0.5), mats.dPlate); add(boxUV(0.62 * s0, 0.05, 0.02), mats.dRust, 0, 0.02, 0.24); add(boxUV(0.62 * s0, 0.05, 0.02), mats.dRust, 0, 0.02, -0.24); } else { add(boxUV(0.46 * s0, 0.055, 0.38), mats.dStone, 0, 0, 0, 0.3); add(boxUV(0.22, 0.05, 0.26), mats.dStone, 0.27 * s0, 0.01, 0.06, 1); add(new THREE.CylinderGeometry(0.006, 0.006, 0.5, 5).rotateZ(1.4), mats.dRust, 0.05, 0.03, 0); }
    m.position.set(x, top - (k === 'ice' ? 0.3 : 0.05), z); w.group.add(m); const at = { x, y: top, z }; if (k === 'ice') this.a.burst({ f: 3200, dur: 0.12, vol: 0.35, pos: at }); else { this.a.creak(at, 0.35); this.a.burst({ f: 500, dur: 0.3, vol: 0.3, pos: at }); } this.fx.puff(at, 5, { r: 0.34, gr: 0.32, b: 0.28, a: 0.3, s1: 0.5 });
    let t = -0.55, v = 0, hit = false; const spin = V(rnd(-1, 1), 0, rnd(-1, 1)).multiplyScalar(k === 'ice' ? 0.05 : 0.8); w.anims.push((dt) => {
      t += dt; if (t < 0) { m.position.x = x + Math.sin(t * 60) * 0.006; return false; } v += 9.8 * dt; m.position.y -= v * dt; m.rotation.x += spin.x * dt; m.rotation.z += spin.z * dt; const P = this.pl, hd = P.pos.y + P.eye + 0.1;
      if (!hit && !this.s.dead && !this.inLocker && m.position.y < hd && m.position.y > P.pos.y + 0.2 && dist2(x, z, P.pos.x, P.pos.z) < (k === 'ice' ? 0.27 : 0.42)) { hit = true; v *= 0.35; const n = k === 'ice' ? 15 : k === 'plate' ? 19 : 16; this.s.hurt(n * s0, k === 'ice' ? 'a falling icicle' : 'a piece of the ceiling'); this.s.cut(k === 'ice' ? 14 : 7, 0.12); this.s.add('vision', 18, true, 'A blow to the head'); P.kick = 1.6; if (k !== 'ice') this.concuss(0.5); if (Math.random() < 0.3) P.knock(1.2); this.a.grunt(1); this.s.log(k === 'ice' ? 'An icicle comes down point first into your shoulder' : k === 'plate' ? 'A ceiling panel drops on your head' : 'A lump of the ceiling drops on you', 'bad'); }
      const fl = w.groundAt(x, z, Math.min(m.position.y + 0.3, y + 1), 0.4).y; if (m.position.y > fl + 0.05) return false; m.position.y = fl + 0.03; const q = { x, y: fl, z }; this.worker?.hear?.(m.position, 14); if (k === 'ice') { this.a.glass(0.5, q); w.group.remove(m); for (let i = 0; i < 22; i++) this.fx.add({ x, y: fl + 0.05, z, vx: rnd(-2, 2), vy: rnd(0.4, 2.4), vz: rnd(-2, 2), g: 9.8, life: rnd(0.6, 1.6), s0: rnd(0.008, 0.022), s1: 0.008, a: 0.8, r: 0.5, gr: 0.6, b: 0.66, floor: fl + 0.01 }); return true; }
      m.rotation.set(rnd(-0.08, 0.08), rnd(6), rnd(-0.08, 0.08)); this.a.hit(k === 'plate' ? 'metal' : 'concrete', q); this.a.burst({ f: 160, dur: 0.3, vol: 0.7, pos: q, brown: true }); this.fx.puff(q, 12, { r: 0.34, gr: 0.32, b: 0.28, a: 0.4, s1: 0.8 }); return true;
    }); return true;
  },
};
