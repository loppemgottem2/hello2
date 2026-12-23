// What a body does in a building for half an hour: fills, empties, smells, sleeps, falls over railings.
import * as THREE from 'three';
import { clamp, dist2, rnd, pickr } from './util.js';
import { H, POOL_BOTTOM } from './layout.js';
import { mats } from './textures.js';
import { spawnCritter } from './critters.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
let LG = null; const leechGeo = () => LG || (LG = (() => { const g = new THREE.CapsuleGeometry(0.011, 0.055, 6, 12).rotateX(Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), k = 0.55 + 0.6 * Math.max(0, 1 - Math.abs(z - 0.01) / 0.045) + Math.sin(z * 900) * 0.04; p.setX(i, p.getX(i) * k * 1.25); p.setY(i, p.getY(i) * k * 0.7); } g.computeVertexNormals(); return g; })());
export const Needs = {
  smell(n, why) { this.s.raw('hygiene', n, why); if (n > 4) this.s.say('stink', 'You stink. Things can smell you now.', 40, 'bad'); },
  needs(dt) {
    const s = this.s, pl = this.pl, w = this.w, a = this.a, fx = this.fx, P = pl.pos, H0 = s.v.hygiene;
    if (pl.swim) s.raw('hygiene', -7 * dt); if (s.bladder >= 100) this.relieve('pee', true); if (s.bowel >= 100) this.relieve('poop', true);
    s.say2('bl', s.bladder > 70, 'You need to pee', 60); s.say2('bo', s.bowel > 74, 'Your gut is cramping. You need a toilet.', 60); s.say2('ti', s.tired > 72, 'You can hardly keep your eyes open. You need to sleep.', 70);
    if (s.tired >= 100 && pl.ground && this.ent.state !== 'hunt') { s.log('Your legs fold. You are asleep before you land.', 'bad'); this.sleep(null); }
    // the smell brings them
    if (H0 > 35 && (this.bugT = (this.bugT ?? 20) - dt * (H0 / 60)) <= 0) { this.bugT = rnd(24, 46); const near = w.hazards.filter((h) => (h.type === 'mosq' || h.type === 'flies') && !h.gone && dist2(h.x, h.z, P.x, P.z) < 12).length; if (near < 5) { const t = rnd(6.28), x = P.x + Math.cos(t) * 2.4, z = P.z + Math.sin(t) * 2.4; w.addSwarm?.(H0 > 60 && Math.random() < 0.4 ? 'big' : Math.random() < 0.55 ? 'flies' : 'mosq', x, P.y + 1.4, z); s.say('drawn', 'Your smell is drawing insects', 60, 'bad'); } }
    const fly = w.hazards.some((h) => h.type === 'flies' && dist2(h.x, h.z, P.x, P.z) < 1.1 && Math.abs(h.y - P.y) < 2.5); if (fly && !this.maskOn && pl.held <= 0) { const k = 1 + H0 / 40; if (Math.random() < dt * 0.006 * k) { pl.held = 1; pl.kick = 0.5; a.burst({ f: 1500, dur: 0.2, vol: 0.2 }); s.log('A fly goes up your nose', 'bad'); s.raw('mental', 3, 'A fly up your nose'); } else if (Math.random() < dt * 0.0013 * k) { pl.held = 5; pl.kick = 0.9; s.log('A fly goes into your mouth and down your throat. You choke on it.', 'bad'); s.raw('breathe', 22, 'Choking on a fly'); s.raw('mental', 6, 'Swallowing a fly'); this.coughT = 0; this.cough(); } }
    this.leeches(dt);
    // rubbing along rusty metal
    const T = pl.touch, metal = T && ['metal', 'pipe', 'duct', 'tank'].includes(T.mat); this.rub = clamp((this.rub || 0) + (metal && pl.moving ? dt : -dt * 0.3), 0, 12); if (metal && this.rub > 2.5 && Math.random() < dt * 0.012 * this.rub) { this.rub = 0; if (hudFace(this).shard()) { s.hurt(3, 'metal in the eye'); s.raw('vision', 20, 'Metal in your eye'); s.log('A sliver of rust goes into your eye. It will not stop blinking.', 'bad'); } }
    if (T?.rail && pl.ground && pl.moving && pl.tumble <= 0 && !pl.crouch && Math.random() < dt * (pl.running ? 0.16 : 0.02)) this.topple(T);
    // ears
    s.raw('hearing', -0.7 * dt); a.muffle?.(clamp((s.v.hearing - 12) / 80)); if (s.v.hearing > 40 && Math.random() < dt * 0.4) a.tone({ f: rnd(5200, 6800), dur: 1.6, vol: 0.02 * s.v.hearing / 60, a: 0.3 });
    if (this.sleepK > 0) { this.sleepK = Math.max(0, this.sleepK - dt * 0.55); const e = document.getElementById('sleep'); if (e) { e.style.opacity = Math.min(1, this.sleepK * 1.6); e.hidden = this.sleepK <= 0; } }
  },
  // The bottom of the shaft is soft, and it moves.
  leeches(dt) {
    const pl = this.pl, s = this.s, P = pl.pos, L = (this.leech ??= []); if (!this.bed) { const p = this.L.pool, m = new THREE.InstancedMesh(leechGeo(), mats.spiderBig, 90), o = new THREE.Object3D(); m.frustumCulled = false; this.bed = m; m.at = Array.from({ length: 90 }, () => [rnd(p.x0 + 0.5, p.x1 - 0.5), rnd(p.z0 + 0.5, p.z1 - 0.5), rnd(6.28), rnd(0.7, 1.5)]); m.userData.keep = true; this.w.group.add(m); m.visible = false; m.o = o; }
    const deep = P.y < POOL_BOTTOM + 9; this.bed.visible = deep; if (deep) { const o = this.bed.o; this.bed.at.forEach(([x, z, a, k], i) => { o.position.set(x + Math.sin(s.time * 0.4 + i) * 0.12, POOL_BOTTOM + 0.05 + Math.abs(Math.sin(s.time * 0.7 + i * 2)) * 0.05, z + Math.cos(s.time * 0.3 + i) * 0.12); o.rotation.set(Math.sin(s.time * 2 + i) * 0.35, a + Math.sin(s.time + i) * 0.5, 0); o.scale.set(k, k, k * (1 + 0.35 * Math.sin(s.time * 2.2 + i * 1.7))); o.updateMatrix(); this.bed.setMatrixAt(i, o.matrix); }); this.bed.instanceMatrix.needsUpdate = true; }
    if (P.y < POOL_BOTTOM + 2.6 && L.length < 7 && Math.random() < dt * 0.55) { const m = new THREE.Mesh(leechGeo(), mats.spiderBig), r = Math.random() < 0.6 ? 1 : -1; m.position.set(r * rnd(0.17, 0.27), rnd(-0.25, -0.17), rnd(-0.5, -0.32)); m.rotation.set(rnd(-0.4, 0.4), rnd(6.28), rnd(-0.5, 0.5)); pl.body.arms.add(m); L.push({ m, t: 0 }); s.log(L.length > 1 ? 'Another leech has you' : 'A leech has fastened onto you. Hit to tear it off.', 'bad'); s.raw('mental', 5, 'Leeches'); }
    for (const l of L) { l.t += dt; const k = 1 + Math.min(1.1, l.t * 0.02); l.m.scale.set(k, k, 1 + Math.sin(l.t * 3) * 0.08); s.raw('blood', 0.28 * dt, 'Leeches'); s.raw('infection', 0.05 * dt, 'Leeches'); } if (L.length && L[0].t > 25) s.say('lee', `${L.length === 1 ? 'A leech is' : L.length + ' leeches are'} still drinking. Hit to tear one off.`, 30, 'bad');
  },
  unleech() { const l = this.leech?.pop(); if (!l) return false; l.m.parent.remove(l.m); this.hitT = 0.5; this.pl.body.play('hit', 0.35); this.s.hurt(1.5, 'leeches'); this.s.cut(2.5, 0.05); this.a.burst({ f: 420, dur: 0.12, vol: 0.4 }); this.s.log(this.leech.length ? `It comes off with some skin. ${this.leech.length} left.` : 'It comes off with some skin', 'good'); return true; },
  relieve(what, forced) {
    const s = this.s, pl = this.pl, P = pl.pos, pee = what === 'pee'; if (pee) s.bladder = 0; else s.bowel = 0; if (pl.swim || pl.under) { s.log(pee ? 'You go in the water. Warm, for a moment.' : 'You go in the water. You try not to think about it.'); return; }
    const x = P.x + pl.fwd.x * (forced ? 0.1 : 0.45), z = P.z + pl.fwd.z * (forced ? 0.1 : 0.45), y = this.w.groundAt(x, z, P.y + 0.1, 0.3).y;
    if (pee) { let t = 0; this.a.burst({ f: 2600, dur: 2.6, vol: 0.09 }); this.w.anims.push((dt) => { t += dt; if (!forced) for (let i = 0; i < 2; i++) this.fx.add({ x: P.x + pl.fwd.x * 0.16, y: P.y + pl.eye * 0.5, z: P.z + pl.fwd.z * 0.16, vx: pl.fwd.x * 1.1 + rnd(-0.05, 0.05), vy: 0.7, vz: pl.fwd.z * 1.1 + rnd(-0.05, 0.05), g: 9.8, life: 0.8, s0: 0.012, s1: 0.01, a: 0.55, r: 0.19, gr: 0.16, b: 0.05, floor: y + 0.01 }); return t > 2.4; }); for (let i = 0; i < 3; i++) this.spill(x + rnd(-0.12, 0.12), y, z + rnd(-0.12, 0.12), rnd(0.5, 0.9), 'pee'); this.smell(forced ? 26 : 3, forced ? 'You wet yourself' : 'Peeing on the floor'); s.log(forced ? 'You cannot hold it. It runs down your leg.' : 'You pee on the floor', forced ? 'bad' : ''); }
    else { this.a.burst({ f: 180, dur: 0.5, vol: 0.4, brown: true }); this.spill(x, y, z, rnd(0.3, 0.42), 'poop'); this.smell(forced ? 38 : 7, forced ? 'You soiled yourself' : 'Pooping on the floor'); s.log(forced ? 'You cannot hold it any longer.' : 'You squat down and go on the floor', forced ? 'bad' : ''); }
    if (forced) s.raw('mental', pee ? 6 : 10, 'No toilet in time');
  },
  useToilet(bad, p) {
    const s = this.s; if (s.bladder < 12 && s.bowel < 12) { s.log('You sit for a while. Nothing.'); s.raw('energy', -8); return; } const both = s.bowel >= 12; s.bladder = s.bowel = 0; s.raw('mental', -8); this.a.burst({ f: 700, dur: 0.8, vol: 0.2, pos: p }); if (!bad) { this.a.burst({ f: 900, dur: 3, vol: 0.35, pos: p, sweep: 0.4, at: 0.8 }); s.log('It still flushes. For a second you feel human.', 'good'); } else s.log('It does not flush. It has not flushed for years.'); if (both) this.smell(bad ? 5 : 2, 'No toilet paper'); if (bad && Math.random() < 0.4) { s.hurt(7, 'a broken toilet'); s.cut(11, 0.35); this.drip(); s.log('The broken edge cuts deep into your leg', 'bad'); if (Math.random() < 0.12) s.cutVein(0.7); }
  },
  // You lie down and it is suddenly later. The timer does not wait.
  sleep(B) {
    const s = this.s; if (s.tired < 25) { s.log('You are not tired enough to sleep in a place like this'); return; } if (this.ent.state === 'hunt' || this.ent.state === 'emerge') { s.log('Not now', 'bad'); return; }
    const skip = B ? rnd(35, 60) : rnd(110, 170), m = Math.round(skip / 60 * 10) / 10; if (this.net?.on) s.log('Nobody else sleeps, so the clock hardly moves'); const k = this.net?.on ? 0.25 : 1; this.left = Math.max(5, this.left - skip * k); s.tired = 0; s.raw('energy', -90); s.raw('mental', B ? -14 : -4); s.raw('hunger', skip * 0.035, 'Sleeping'); s.raw('thirst', skip * 0.05, 'Sleeping'); s.raw('heart', -40); s.health = Math.min(100, s.health + (B ? 9 : 4)); if (!B) s.warm(-9, 'Sleeping on a cold floor'); this.sleepK = 1.6; this.a.tone({ f: 70, f2: 50, dur: 2, vol: 0.2 }); s.log(`You sleep. ${m} minutes are gone.`, 'bad'); this.smell(B ? 6 : 3, B ? 'A filthy mattress' : 'Sleeping on the floor');
    if (B?.nest && Math.random() < 0.6) { s.hurt(4, 'a rat bite'); s.cut(5, 0.2); s.raw('infection', 7, 'Rats in the mattress'); if (Math.random() < 0.3) s.catch('rat'); s.log('Something in the mattress was chewing on you', 'bad'); const c = spawnCritter(this.w, 'rat', { x: B.x, y: B.y, z: B.z, area: B.area }); c.flee = 3; } else if (B && Math.random() < 0.3) { const c = spawnCritter(this.w, pickr(['small', 'small', 'daddy', 'big']), { x: B.x, y: B.y, z: B.z, area: B.area }); c.friend = false; s.log('You wake up with a spider on you', 'bad'); this.mountOn(c); }
  },
  topple(c) {
    const pl = this.pl, P = pl.pos, v = V(pl.vel.x, 0, pl.vel.z); const cx = clamp(P.x, c.x0, c.x1), cz = clamp(P.z, c.z0, c.z1), o = V(cx - P.x, 0, cz - P.z); if (o.lengthSq() < 1e-6) return; o.normalize(); const q = V(cx, P.y, cz).addScaledVector(o, 0.5), g0 = this.w.groundAt(q.x, q.z, P.y + 0.2, 0.3); if (g0.y > P.y - 1.5) return; // nothing to fall to on that side
    this.s.log('You lean too far. The railing takes you across the hips and you go over.', 'bad'); pl.knock(1.8); pl.flip = 1; P.x = q.x; P.z = q.z; P.y += 0.25; pl.vel.set(o.x * 1.2, 0.8, o.z * 1.2); pl.ground = false; pl.fallTop = P.y; this.a.metal({ f: 160, vol: 0.5, dur: 1 }); this.a.grunt(1);
  },
  behead(h) { const s = this.s, P = this.pl; this.rare('headless'); s.painless = 0; s.log('Neck height. You never see it.', 'bad'); this.a.burst({ f: 3200, dur: 0.12, vol: 0.9 }); this.a.burst({ f: 300, dur: 0.4, vol: 0.6, brown: true }); P.headless = 1; P.knock(3); P.flip = 0; for (let i = 0; i < 60; i++) this.fx.add({ x: P.eyePos.x, y: P.eyePos.y - 0.15, z: P.eyePos.z, vx: rnd(-1.6, 1.6), vy: rnd(0.5, 3.4), vz: rnd(-1.6, 1.6), g: 9.8, life: 1.6, s0: rnd(0.012, 0.04), s1: 0.015, a: 0.95, r: 0.34, gr: 0.015, b: 0.01, floor: P.pos.y + 0.01 }); for (let i = 0; i < 6; i++) this.spill(P.pos.x + rnd(-0.6, 0.6), P.pos.y, P.pos.z + rnd(-0.6, 0.6), rnd(0.3, 0.7)); setTimeout(() => s.hurt(999, 'metal at neck height'), 900); },
};
const hudFace = (g) => g.hud.face;
