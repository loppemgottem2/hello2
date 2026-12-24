// Nature calls. Not often, and how often differs from one game to the next.
import * as THREE from 'three';
import { MAKE } from './items.js';
import { clamp, dist2, rnd } from './util.js';

const LOOK = { pee: [0.2, 0.17, 0.06, 0.5], runny: [0.13, 0.075, 0.025, 0.95] };
export const Bathroom = {
  // How long it takes to fill up, drawn once a game: some games hardly ever, some a few times.
  get gut() { return (this._gut ??= { pee: rnd(0, 25), poo: rnd(0, 20), peeR: 100 / (rnd(8, 27) * 60), pooR: 100 / (rnd(15, 55) * 60), nasty: 0, foul: 0 }); },
  bathroom(dt) {
    const s = this.s, G = this.gut, pl = this.pl; if (s.dead) return; G.pee = Math.min(100, G.pee + G.peeR * dt); G.poo = Math.min(100, G.poo + G.pooR * dt * (G.nasty > 0 ? 2.5 : 1)); G.nasty = Math.max(0, G.nasty - dt); G.foul = Math.max(0, G.foul - dt);
    s.say2('bl', G.pee > 82, 'You really need to pee', 80); s.say2('bo', G.poo > 82, 'Your gut is cramping. You need a toilet.', 80);
    if (this.leak || this.nod) return; if (G.pee >= 100) this.goPee(); else if (G.poo >= 100 || (s.v.hygiene > 88 && G.foul <= 0)) { G.foul = 420; this.goPoop(); }
  },
  // Where it ends up, for this player and for everybody else.
  mess(kind, x, y, z, size) { this.spill(x, y, z, size, kind); this.net?.tell('mess', { k: kind, x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), s: +size.toFixed(2) }, true); },
  // Five seconds, wherever you walk meanwhile.
  goPee(kind = 'pee') {
    const s = this.s, pl = this.pl, G = this.gut, pee = kind === 'pee'; if (pee) G.pee = 0; else G.poo = 0; if (pl.swim || pl.under || !this.dry()) { s.log(pee ? 'You go in the water. Warm, for a moment.' : 'You go in the water. You try not to think about it.'); this.smell(pee ? 4 : 14, 'Going in the water'); return; }
    s.log(pee ? 'You cannot hold it. It runs down your legs.' : 'Your gut lets go. It will not stop.', 'bad'); s.raw('mental', pee ? 6 : 11, 'No toilet in time'); this.smell(pee ? 24 : 42, pee ? 'You wet yourself' : 'Diarrhea'); this.net?.tell('leak', { k: kind }); this.a.burst({ f: pee ? 2600 : 900, dur: 5, vol: pee ? 0.09 : 0.13 }); if (!pee) { this.a.burst({ f: 170, dur: 0.6, vol: 0.45, brown: true }); this.a.burst({ f: 210, dur: 0.9, vol: 0.35, brown: true, at: 1.4 }); }
    this.leak = { kind, t: 0, n: 0 }; const L = this.leak; this.w.anims.push((dt) => {
      L.t += dt; const P = pl.pos, y = this.w.groundAt(P.x, P.z, P.y + 0.1, 0.3).y; this.drops(kind, P.x, P.y + (pl.prone ? 0.15 : pl.eye * 0.5), P.z, y, dt); L.n -= dt;
      if (L.n < 0 && L.t > 0.3 && P.y - y < 0.5 && this.dry()) { L.n = pl.moving ? 0.22 : 0.62; const k = pl.moving ? 0.13 : 0.1 + L.t * 0.03; this.mess(kind, P.x + rnd(-k, k), y, P.z + rnd(-k, k), pl.moving ? rnd(0.2, 0.42) : clamp(0.24 + L.t * 0.11) + rnd(0.1)); }
      if (L.t < 5 && !s.dead) return false; this.leak = null; return true;
    });
  },
  drops(kind, x, h, z, y, dt) { const [r, gr, b, a] = LOOK[kind], n = dt * (kind === 'pee' ? 75 : 95); for (let i = 0; i < n + rnd(1) - 0.5; i++) { const s = rnd(0.006, kind === 'pee' ? 0.012 : 0.017); this.fx.add({ x: x + rnd(-0.05, 0.05), y: h + rnd(-0.04, 0.04), z: z + rnd(-0.05, 0.05), vx: rnd(-0.22, 0.22), vy: rnd(-0.5, 0.1), vz: rnd(-0.22, 0.22), g: 9.8, life: 1, s0: s, s1: s, a, r, gr, b, floor: y + 0.012, onEnd: Math.random() < 0.12 ? (q) => this.fx.add({ x: q.x, y: y + 0.02, z: q.z, vx: rnd(-0.6, 0.6), vy: rnd(0.4, 0.9), vz: rnd(-0.6, 0.6), g: 9.8, life: 0.3, s0: 0.005, s1: 0.004, a, r, gr, b, floor: y + 0.01 }) : undefined }); } },
  goPoop() {
    const s = this.s, P = this.pl.pos, G = this.gut; if (G.nasty > 0) { G.nasty = 0; this.goPee('runny'); return; } G.poo = 0; if (this.pl.swim || this.pl.under || !this.dry()) { s.log('You go in the water. You try not to think about it.'); this.smell(10, 'Going in the water'); return; }
    const x = P.x - this.pl.fwd.x * 0.16, z = P.z - this.pl.fwd.z * 0.16, y = this.w.groundAt(x, z, P.y + 0.1, 0.3).y, a = rnd(6.28), id = `t${this.net?.id || 0}-${(this.putN = (this.putN || 0) + 1)}`; this.a.burst({ f: 180, dur: 0.5, vol: 0.4, brown: true }); s.log('You cannot hold it any longer. It drops down your trouser leg.', 'bad'); s.raw('mental', 9, 'No toilet in time'); this.smell(26, 'You soiled yourself'); this.turd(x, y, z, a, id); this.net?.tell('turd', { x, y, z, a, id }, true);
  },
  turd(x, y, z, a, id) {
    const m = MAKE.turd(); m.position.set(x, y, z); m.rotation.y = a; this.w.group.add(m); const S = { x, y, z, r: 0.13, t: this.s.time, kind: 'turd', slip: 0.1 }; this.spills.push(S);
    const o = { kind: 'item', nid: id, pos: new THREE.Vector3(x, y + 0.05, z), r: 0.2, mesh: m, hold: 1, act: 'eat', label: () => 'Eat the turd', use: () => { this.take(o); this.a.chew(); this.eat(7, { gut: 0.75, amoeba: 0.1 }, 'It is warm, and it is exactly what you think it is.', { mental: 24, infection: 18, poison: 6 }, 'Eating a turd', 0.7); } }; o.gone = () => { S.slip = 0; S.r = 0; }; this.w.interactables.push(o); return o;
  },
  // Both kinds of toilet: the bowl to pee in, the seat to sit on.
  useToilet(bad, p, what) {
    const s = this.s, G = this.gut, t = s.time, pee = what === 'pee', v = pee ? G.pee : G.poo; if (v < 6) { s.log(pee ? 'Nothing comes' : 'You sit for a while. Nothing.'); s.raw('energy', -4); return; }
    if (pee) { G.pee = 0; this.a.burst({ f: 1900, dur: 2.6, vol: 0.13, pos: p }); } else { const runny = G.nasty > 0; G.poo = 0; G.nasty = 0; this.a.burst({ f: 180, dur: 0.5, vol: 0.4, brown: true, pos: p }); this.a.burst({ f: 620, dur: 0.18, vol: 0.4, at: 0.7, pos: p }); if (runny) this.a.burst({ f: 900, dur: 2.2, vol: 0.2, at: 0.3, pos: p }); this.smell(bad ? 5 : 2, 'No toilet paper'); }
    const first = !this.sat; this.sat = true; s.raw('mental', first ? -8 : -3);
    if (!bad) { this.a.burst({ f: 900, dur: 3, vol: 0.35, pos: p, sweep: 0.4, at: pee ? 2.6 : 1.6 }); s.log(first ? 'It still flushes. For a second you feel human.' : 'You flush it. Still works.', 'good'); return; }
    s.log(pee ? 'You pee into the broken bowl. It does not flush.' : 'You sit on what is left of the seat. It does not flush.', 'good'); if (Math.random() < (pee ? 0.12 : 0.4)) { s.hurt(7, 'a broken toilet'); s.cut(11, 0.35); s.log('The broken edge cuts deep into your leg', 'bad'); }
  },
  // Stepping in it, your own or a friend's: one chance in ten each time you walk through.
  slipMess(P, on, t) {
    let q = null; for (const S of this.spills) if ((S.kind === 'pee' || S.kind === 'runny' || S.kind === 'turd') && S.r && t - S.t > 5 && Math.abs(P.y - S.y) < 0.4 && dist2(P.x, P.z, S.x, S.z) < S.r + 0.05) { q = S; break; }
    const was = this.inMess; this.inMess = q ? t : was; if (!q || !on || t - (was ?? -9) < 1) return; this.a.burst({ f: q.kind === 'pee' ? 1500 : 500, dur: 0.12, vol: 0.2 }); if (q.kind !== 'pee') this.smell(3, 'Stepping in it'); if (Math.random() < 0.1) { this.slip(...{ pee: ['pee', 'You slip in pee'], runny: ['diarrhea', 'You slip in diarrhea'], turd: ['a turd', 'You slip on a turd'] }[q.kind]); this.smell(10, 'Lying in it'); }
  },
};
