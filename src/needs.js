// What a body does in a building for half an hour: smells, sleeps, falls over railings.
import * as THREE from 'three';
import { clamp, dist2, rnd, pickr } from './util.js';
import { H, POOL_BOTTOM } from './layout.js';
import { mats } from './textures.js';
import { spawnCritter } from './critters.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
let LG = null; const leechGeo = () => LG || (LG = (() => { const g = new THREE.CapsuleGeometry(0.011, 0.055, 6, 12).rotateX(Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), k = 0.55 + 0.6 * Math.max(0, 1 - Math.abs(z - 0.01) / 0.045) + Math.sin(z * 900) * 0.04; p.setX(i, p.getX(i) * k * 1.25); p.setY(i, p.getY(i) * k * 0.7); } g.computeVertexNormals(); return g; })());
export const Needs = {
  smell(n, why) { this.s.raw('hygiene', n, why); if (n > 4) this.s.say('stink', 'You stink. Things can smell you now.', 40, 'bad'); },
  // Just for fun: there is one of these in very few maps.
  useToilet(bad, p) {
    const s = this.s, t = s.time, first = !this.sat; if (t < (this.satT || 0)) { s.log('The tank is still filling'); return; } this.satT = t + 8; this.sat = true; this.a.burst({ f: 700, dur: 0.8, vol: 0.2, pos: p }); if (first) s.raw('mental', -8);
    if (!bad) { this.a.burst({ f: 900, dur: 3, vol: 0.35, pos: p, sweep: 0.4, at: 0.8 }); s.log(first ? 'It still flushes. For a second you feel human.' : 'You flush it again. Still works.', 'good'); return; }
    s.log('It does not flush. It has not flushed for years.'); if (Math.random() < 0.4) { s.hurt(7, 'a broken toilet'); s.cut(11, 0.35); s.log('The broken edge cuts deep into your leg', 'bad'); }
  },
  needs(dt) {
    const s = this.s, pl = this.pl, w = this.w, a = this.a, fx = this.fx, P = pl.pos, H0 = s.v.hygiene;
    if (pl.swim) s.raw('hygiene', -7 * dt);
    s.say2('ti', s.tired > 72, 'You can hardly keep your eyes open. You need to sleep.', 70);
    if (s.tired >= 100 && pl.ground && !this.nod && !['hunt', 'emerge'].includes(this.ent.state)) { s.log('Your legs fold. You are asleep before you land.', 'bad'); this.sleep(null); }
    // the smell brings them
    if (H0 > 35 && (this.bugT = (this.bugT ?? 20) - dt * (H0 / 60)) <= 0) { this.bugT = rnd(24, 46); const near = w.hazards.filter((h) => (h.type === 'mosq' || h.type === 'flies') && !h.gone && dist2(h.x, h.z, P.x, P.z) < 12).length; if (near < 5) { const t = rnd(6.28), x = P.x + Math.cos(t) * 2.4, z = P.z + Math.sin(t) * 2.4; w.addSwarm?.(H0 > 60 && Math.random() < 0.4 ? 'big' : Math.random() < 0.55 ? 'flies' : 'mosq', x, P.y + 1.4, z); s.say('drawn', 'Your smell is drawing insects', 60, 'bad'); } }
    const fly = w.hazards.some((h) => h.type === 'flies' && dist2(h.x, h.z, P.x, P.z) < 1.1 && Math.abs(h.y - P.y) < 2.5); if (fly && !this.maskOn && pl.held <= 0) { const k = 1 + H0 / 40; if (Math.random() < dt * 0.006 * k) { pl.held = 1; pl.kick = 0.5; a.burst({ f: 1500, dur: 0.2, vol: 0.2 }); s.log('A fly goes up your nose', 'bad'); s.raw('mental', 3, 'A fly up your nose'); } else if (Math.random() < dt * 0.0013 * k) { pl.held = 5; pl.kick = 0.9; s.log('A fly goes into your mouth and down your throat. You choke on it.', 'bad'); s.raw('breathe', 22, 'Choking on a fly'); s.raw('mental', 6, 'Swallowing a fly'); this.coughT = 0; this.cough(); } }
    this.leeches(dt);
    // rubbing along rusty metal
    const T = pl.touch, metal = T && ['metal', 'pipe', 'duct', 'tank'].includes(T.mat); this.rub = clamp((this.rub || 0) + (metal && pl.moving ? dt : -dt * 0.3), 0, 12); if (metal && this.rub > 2.5 && Math.random() < dt * 0.012 * this.rub) { this.rub = 0; if (hudFace(this).shard()) { s.hurt(3, 'metal in the eye'); s.raw('vision', 20, 'Metal in your eye'); s.log('A sliver of rust goes into your eye. It will not stop blinking.', 'bad'); } }
    if (T?.rail && pl.ground && pl.moving && pl.tumble <= 0 && !pl.crouch && Math.random() < dt * (pl.running ? 0.16 : 0.02)) this.topple(T);
    // ears
    s.raw('hearing', -0.7 * dt); a.muffle?.(clamp((s.v.hearing - 12) / 80)); if (s.v.hearing > 40 && Math.random() < dt * 0.4) a.tone({ f: rnd(5200, 6800), dur: 1.6, vol: 0.02 * s.v.hearing / 60, a: 0.3 });
    if (this.nod) this.nodding(dt);
  },
  // The bottom of the shaft is soft, and it moves.
  leeches(dt) {
    const pl = this.pl, s = this.s, P = pl.pos, L = (this.leech ??= []); if (!this.bed) { const p = this.L.pool, m = new THREE.InstancedMesh(leechGeo(), mats.leech, 320), o = new THREE.Object3D(); m.frustumCulled = false; this.bed = m; m.at = Array.from({ length: 320 }, () => [rnd(p.x0 + 0.5, p.x1 - 0.5), rnd(p.z0 + 0.5, p.z1 - 0.5), rnd(6.28), rnd(1.2, 2.8)]); m.userData.keep = true; this.w.group.add(m); m.visible = false; m.o = o; }
    const deep = P.y < POOL_BOTTOM + 9; this.bed.visible = deep; if (deep) { const o = this.bed.o; this.bed.at.forEach(([x, z, a, k], i) => { o.position.set(x + Math.sin(s.time * 0.4 + i) * 0.12, POOL_BOTTOM + 0.05 + Math.abs(Math.sin(s.time * 0.7 + i * 2)) * 0.05, z + Math.cos(s.time * 0.3 + i) * 0.12); o.rotation.set(Math.sin(s.time * 2 + i) * 0.35, a + Math.sin(s.time + i) * 0.5, 0); o.scale.set(k, k, k * (1 + 0.35 * Math.sin(s.time * 2.2 + i * 1.7))); o.updateMatrix(); this.bed.setMatrixAt(i, o.matrix); }); this.bed.instanceMatrix.needsUpdate = true; }
    if (P.y < POOL_BOTTOM + 2.6 && L.length < 7 && Math.random() < dt * 0.55) { const m = new THREE.Mesh(leechGeo(), mats.leech), r = Math.random() < 0.6 ? 1 : -1; m.position.set(r * rnd(0.17, 0.27), rnd(-0.25, -0.17), rnd(-0.5, -0.32)); m.rotation.set(rnd(-0.4, 0.4), rnd(6.28), rnd(-0.5, 0.5)); pl.body.arms.add(m); L.push({ m, t: 0, r, k: rnd(-0.12, -0.02), a: rnd(-1.2, 1.2) }); s.log(L.length > 1 ? 'Another leech has you' : 'A leech has fastened onto you. Hit to tear it off.', 'bad'); s.raw('mental', 5, 'Leeches'); }
    for (const l of L) { l.t += dt; const k = 1 + Math.min(1.1, l.t * 0.02); const A = l.r > 0 ? pl.body.R : pl.body.L, hp = A.hand.position, v = V(l.r * 0.2, -0.36, 0.12).sub(hp).normalize(); l.m.position.copy(hp).addScaledVector(v, l.k).add(V(-l.r * 0.012 + Math.sin(l.a) * 0.03, 0.026 + Math.cos(l.a) * 0.012, 0)); l.m.scale.set(k, k, 1 + Math.sin(l.t * 3) * 0.08); s.raw('blood', 0.28 * dt, 'Leeches'); s.raw('infection', 0.05 * dt, 'Leeches'); } if (L.length && L[0].t > 25) s.say('lee', `${L.length === 1 ? 'A leech is' : L.length + ' leeches are'} still drinking. Hit to tear one off.`, 30, 'bad');
  },
  unleech() { const l = this.leech?.pop(); if (!l) return false; l.m.parent.remove(l.m); this.hitT = 0.5; this.pl.body.play('hit', 0.35); this.s.hurt(1.5, 'leeches'); this.s.cut(2.5, 0.05); this.a.burst({ f: 420, dur: 0.12, vol: 0.4 }); this.s.log(this.leech.length ? `It comes off with some skin. ${this.leech.length} left.` : 'It comes off with some skin', 'good'); return true; },
  // You drop where you stand, your eyes shut, and it is suddenly later. The timer does not wait.
  sleep(B) {
    const s = this.s, pl = this.pl; if (this.nod) return; if (s.tired < 25) { s.log('You are not tired enough to sleep in a place like this'); return; } if (this.ent.state === 'hunt' || this.ent.state === 'emerge') { s.log('Not now', 'bad'); return; }
    this.nod = { t: 0, B, fall: !pl.prone && !this.inLocker, from: pl.pos.clone() }; pl.asleep = true; if (this.nod.fall) { pl.out = 0; pl.tumbleDir = Math.random() < 0.5 ? -1 : 1; }
  },
  // 0.35 the lids start to drop, 1.45 shut, 3.9 they open again, 4.8 to 5.9 you get up.
  nodding(dt) {
    const N = this.nod, s = this.s, pl = this.pl, e = document.getElementById('sleep'), S = (a, b) => { const k = clamp((N.t - a) / (b - a)); return k * k * (3 - 2 * k); }; N.t += dt;
    if (N.t > 0.5 && N.t < 3.9 && (s.dead || s.lastHurt < 0.05 || ['hunt', 'held'].includes(this.ent.state))) { N.t = N.t < 1.1 ? 4.5 : 3.9; if (!N.slept) N.slept = N.woke = true; } // pain wakes you, and so does being found
    if (N.fall && N.t < 5.9) { pl.out = Math.min(1, (N.t / 0.55) ** 2) * (1 - S(4.8, 5.9)); pl.tumble = pl.tumbleMax = 1; if (!N.thud && N.t > 0.62) { N.thud = true; pl.kick = 1.4; this.a.burst({ f: N.B ? 260 : 150, dur: 0.22, vol: N.B ? 0.35 : 0.7, brown: true }); this.a.grunt(0.4); } } else if (N.fall && pl.out !== null) { pl.out = null; pl.tumble = 0; } pl.held = N.t < 5.9 ? 0.2 : 0;
    if (N.B && Math.hypot(N.B.x - N.from.x, N.B.z - N.from.z) < 2) { const k = S(0, 0.6); if (k < 1) { pl.pos.x = N.from.x + (N.B.x - N.from.x) * k; pl.pos.z = N.from.z + (N.B.z - N.from.z) * k; pl.pos.y = Math.max(pl.pos.y, N.from.y + (N.B.y - N.from.y) * k); } } // onto the mattress
    if (N.t >= 1.5 && !N.slept) { N.slept = true; this.slept(N); } if (N.t >= 3.9 && !N.woke) { N.woke = true; this.woke(N); }
    const k = N.t < 3 ? 0.62 * S(0.35, 0.8) - 0.22 * S(0.8, 0.98) + 0.6 * S(0.98, 1.45) : 1 - 0.36 * S(3.9, 4.35) + 0.16 * S(4.35, 4.55) - 0.8 * S(4.55, 5.2), [a, b, p] = e.children; e.hidden = N.t >= 5.2; a.style.transform = `translateY(${((k - 1) * 100).toFixed(2)}%)`; b.style.transform = `translateY(${((1 - k) * 100).toFixed(2)}%)`; p.style.opacity = (S(1.6, 2) - S(3.3, 3.8)).toFixed(3);
    if (N.t >= 5.9) { this.nod = null; pl.asleep = false; }
  },
  slept(N) {
    const s = this.s, B = N.B, skip = B ? rnd(35, 60) : rnd(110, 170), k = this.net?.on ? 0.25 : 1; N.m = Math.round(skip / 60 * 10) / 10; this.left = Math.max(5, this.left - skip * k); s.tired = 0; s.raw('energy', -90); s.raw('mental', B ? -14 : -4); s.raw('hunger', skip * 0.035, 'Sleeping'); s.raw('thirst', skip * 0.05, 'Sleeping'); s.raw('heart', -40); s.health = Math.min(100, s.health + (B ? 9 : 4)); if (!B) s.warm(-9, 'Sleeping on a cold floor'); this.a.tone({ f: 70, f2: 50, dur: 2, vol: 0.2 }); this.smell(B ? 6 : 3, B ? 'A filthy mattress' : 'Sleeping on the floor');
  },
  woke(N) {
    const s = this.s, B = N.B; s.log(this.net?.on ? 'You sleep. Nobody else does, so the clock hardly moved.' : `You sleep. ${N.m} minutes are gone.`, 'bad');
    if (B?.nest && Math.random() < 0.6) { s.hurt(4, 'a rat bite'); s.cut(5, 0.2); s.raw('infection', 7, 'Rats in the mattress'); if (Math.random() < 0.3) s.catch('rat'); s.log('Something in the mattress was chewing on you', 'bad'); const c = spawnCritter(this.w, 'rat', { x: B.x, y: B.y, z: B.z, area: B.area }); c.flee = 3; } else if (B && Math.random() < 0.3) { const c = spawnCritter(this.w, pickr(['small', 'small', 'daddy', 'big']), { x: B.x, y: B.y, z: B.z, area: B.area }); c.friend = false; s.log('You wake up with a spider on you', 'bad'); this.mountOn(c); }
  },
  topple(c) {
    const pl = this.pl, P = pl.pos, v = V(pl.vel.x, 0, pl.vel.z); const cx = clamp(P.x, c.x0, c.x1), cz = clamp(P.z, c.z0, c.z1), o = V(cx - P.x, 0, cz - P.z); if (o.lengthSq() < 1e-6) return; o.normalize(); const q = V(cx, P.y, cz).addScaledVector(o, 0.5), g0 = this.w.groundAt(q.x, q.z, P.y + 0.2, 0.3); if (g0.y > P.y - 1.5) return; // nothing to fall to on that side
    this.s.log('You lean too far. The railing takes you across the hips and you go over.', 'bad'); pl.knock(1.8); pl.flip = 1; P.x = q.x; P.z = q.z; P.y += 0.25; pl.vel.set(o.x * 1.2, 0.8, o.z * 1.2); pl.ground = false; pl.fallTop = P.y; this.a.metal({ f: 160, vol: 0.5, dur: 1 }); this.a.grunt(1);
  },
  behead(h) { const s = this.s, P = this.pl; this.rare('headless'); s.painless = 0; s.log('Neck height. You never see it.', 'bad'); this.a.burst({ f: 3200, dur: 0.12, vol: 0.9 }); this.a.burst({ f: 300, dur: 0.4, vol: 0.6, brown: true }); P.headless = 1; P.knock(3); P.flip = 0; for (let i = 0; i < 60; i++) this.fx.add({ x: P.eyePos.x, y: P.eyePos.y - 0.15, z: P.eyePos.z, vx: rnd(-1.6, 1.6), vy: rnd(0.5, 3.4), vz: rnd(-1.6, 1.6), g: 9.8, life: 1.6, s0: rnd(0.012, 0.04), s1: 0.015, a: 0.95, r: 0.34, gr: 0.015, b: 0.01, floor: P.pos.y + 0.01 }); for (let i = 0; i < 6; i++) this.spill(P.pos.x + rnd(-0.6, 0.6), P.pos.y, P.pos.z + rnd(-0.6, 0.6), rnd(0.3, 0.7)); setTimeout(() => s.hurt(999, 'metal at neck height'), 900); },
};
const hudFace = (g) => g.hud.face;
