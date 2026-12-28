// What happens to each part of you: where a wound sits, limbs that come off, the ones you can strap on instead, and knocks to the head.
import * as THREE from 'three';
import { mats } from './textures.js';
import { limbProp } from './player.js';
import { PARTS } from './bodymap.js';
import { clamp, lerp, rnd, pickr } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), NAME = { armL: 'left arm', armR: 'right arm', legL: 'left leg', legR: 'right leg' }, LIMBS = ['armL', 'armR', 'legL', 'legR'];
const leg = () => pickr(['legL', 'legR']), arm = () => pickr(['armL', 'armR']), any = () => pickr(['chest', 'belly', 'armL', 'armR', 'legL', 'legR']);
// What usually gets hurt by what: the part, how far along it, and the kind of mark it leaves.
const WHERE = [
  [/\bbat\b/, () => [pickr(['head', 'head', arm()]), rnd(0.2, 0.9), 'bite']], [/splashed/, () => [pickr(['chest', arm(), leg()]), rnd(0.2, 0.9), 'burn', 2]], [/flying glass/, () => [pickr([arm(), leg(), leg()]), rnd(0.3, 0.9), 'cut']], [/bear trap/, () => [leg(), rnd(0.55, 0.62), 'cut', 3]], [/nail|needle|glass|mouse trap|splinter|tin lid/, (c) => (/door|splinter|lid/.test(c) ? [arm(), rnd(0.8, 0.95), 'cut'] : [leg(), rnd(0.88, 0.98), 'hole'])], [/thorn/, () => [leg(), rnd(0.3, 0.8), 'cut', 2]], [/rat/, () => [pickr([leg(), leg(), arm()]), rnd(0.4, 0.8), 'bite']], [/spider|tarantula|widow|recluse|bite/, () => [pickr([arm(), leg()]), rnd(0.3, 0.9), 'bite']], [/mosquito|leech/, () => [pickr(['head', arm()]), rnd(0.3, 0.9), 'bite']],
  [/punching|knuckle|poking|pressing|handle|electrified|breaker/, () => [arm(), rnd(0.9, 1), 'bruise']], [/ceiling|neck|head|eye|icicle|swinging|booby/, (c) => ['head', /neck/.test(c) ? 0.98 : rnd(0.02, 0.2), /neck/.test(c) ? 'cut' : 'bruise']], [/broken pipe/, () => [pickr(['belly', 'chest', arm()]), rnd(0.2, 0.7), 'cut', 2]], [/the thing/, () => [pickr(['chest', 'chest', 'belly', 'head', arm()]), rnd(0.2, 0.7), 'cut', 3]], [/fall$|slipping|stairs/, () => [pickr([leg(), leg(), 'belly']), rnd(0.3, 0.9), 'bruise']],
  [/explo/, () => [any(), rnd(0.1, 0.9), 'burn', 2]], [/scald|steam|boiling water/, () => [pickr(['head', 'chest', arm()]), rnd(0.2, 0.9), 'burn']], [/drinking|poison|choking|food/, () => ['belly', 0.2, null]], [/acid|waste|fire|burn/, () => [leg(), rnd(0.5, 1), 'burn']], [/heart/, () => ['chest', 0.6, null, 1, 'heart']], [/lungs/, () => ['chest', 0.4, null, 1, 'lungs']], [/punch|friend|worker/, () => [pickr(['head', 'chest', 'chest', 'belly']), rnd(0.2, 0.7), 'bruise']], [/toilet/, () => ['belly', 0.9, 'cut']],
];
export const Limbs = {
  limbsInit() {
    this.hurts = { d: Object.fromEntries(PARTS.map((p) => [p, 0])), marks: [], n: 0, heart: 0, lungs: 0, acc: {}, hp: 100 }; this.lost = {}; this.fake = {}; this.lostCode = 0; this.conc = 0; this.concK = 0; this.gait = 1; this.soon = [];
    this.s.onWhere = (d, cause) => { const A = this.hitAt; if (A) { this.hitAt = null; this.wound(A.p, d, A.k, A.a, A.b, A.n); return; } const c = (cause || '').toLowerCase(), H = this.hurts; for (const [re, f] of WHERE) if (re.test(c)) { if (d < 0.7) { const q = (H.acc[c] ??= { p: f(c), n: 0 }); q.n += d; const mark = q.n > 4; this.wound(q.p[0], d, mark ? q.p[2] : null, q.p[1]); if (mark) delete H.acc[c]; return; } const [p, a, k, n, organ] = f(c); if (organ) H[organ] = Math.min(100, H[organ] + d * 5); this.wound(p, d, k, a, undefined, n); if (/explo/.test(c)) for (const o of PARTS) this.wound(o, d * 0.35, Math.random() < 0.3 ? 'burn' : null, rnd(0.1, 0.9)); return; } this.wound(any(), d, null, 0.5); };
  },
  // Damage to one part, and the mark it leaves on the picture and on you.
  wound(p, d, k, a = 0.5, b = rnd(-0.7, 0.7), n = 1) {
    if (!(p in this.hurts.d) || this.lost[p] || this.fake[p]) return; const H = this.hurts; H.d[p] = Math.min(100, H.d[p] + d * 1.7); if (!k) return; const r = rnd(-0.9, 0.9); for (let i = 0; i < n; i++) { const m = { p, k, a: clamp(a + (n > 1 ? (i - (n - 1) / 2) * 0.09 : 0)), b: clamp(b + (n > 1 ? rnd(-0.12, 0.12) : 0), -1, 1), r: r + rnd(-0.1, 0.1), s: n > 1 ? 1.5 : 1 }; H.marks.push(m); if (k !== 'bruise') this.pl.body.mark(m); } if (H.marks.length > 60) H.marks.splice(0, H.marks.length - 60); H.n++;
  },
  // A bullet or a piece of metal knows exactly where it went in.
  shotAt(q, h, kind = 'hole') {
    const P = this.pl, x = (q.x - P.pos.x) * Math.cos(P.yaw) - (q.z - P.pos.z) * Math.sin(P.yaw), top = P.eye + 0.12, y = P.prone ? (h > 0.2 ? 1.62 : rnd(0.1, 1.5)) : (h / top) * 1.76, s = x < 0 ? 'L' : 'R', w = clamp(x / 0.24, -1, 1); let p, a, b = w;
    if (y > 1.49) { p = 'head'; a = clamp((1.76 - y) / 0.27); } else if (Math.abs(w) > 0.72 && y > 0.8) { p = 'arm' + s; a = clamp((1.42 - y) / 0.62); b = rnd(-0.6, 0.6); } else if (y > 1.12) { p = 'chest'; a = clamp((1.45 - y) / 0.33); } else if (y > 0.86) { p = 'belly'; a = clamp((1.12 - y) / 0.26); } else { p = 'leg' + s; a = clamp((0.88 - y) / 0.88); b = rnd(-0.6, 0.6); }
    return { p, a, b, k: kind };
  },
  // ---- losing one
  loseLimb(p, how = 'an explosion') {
    const s = this.s, P = this.pl, B = P.body; if (s.dead || (this.lost[p] && !this.fake[p])) return false; if (this.inLocker) this.leaveLocker(true);
    if (p === 'head') { this.lost.head = true; this.code(); this.behead(null, 'You never even hear it.', how); return true; }
    this.a.burst({ f: 300, dur: 0.45, vol: 0.8, brown: true }); this.a.burst({ f: 1900, dur: 0.1, vol: 0.8 }); const at = V(P.pos.x, P.eyePos.y - (p[0] === 'l' ? 0.75 : 0.35), P.pos.z); this.gush(at, p === 'chest' ? 110 : 60);
    if (p === 'chest') { for (const q of LIMBS) if (q[0] === 'l') this.lost[q] = true; this.lost.chest = this.lost.belly = true; this.code(); this.rare('halved'); s.painless = 0; s.log('It takes you apart at the waist.', 'bad'); P.knock(9); for (const l of B.legs) B.lose(l.s < 0 ? 'legL' : 'legR'); setTimeout(() => s.hurt(999, how), 700); return true; }
    const side = p.endsWith('L') ? -1 : 1; if (this.fake[p]) { delete this.fake[p]; this.code(); B.lose(p); if (p[0] === 'a') { const h = this.handOf(side); h.broken = h.lost = true; h.fake = false; B.arm(side).broken = true; B.act = null; if (!this.handOf(-side).broken) B.setMain(-side); } else P.knock(1.2); s.log(`The false ${p[0] === 'a' ? 'arm' : 'leg'} is torn off you. Better that than another real one.`, 'bad'); this.a.metal({ f: 300, vol: 0.5, dur: 0.5 }); return true; } this.lost[p] = true; this.code(); B.lose(p); this.hurts.d[p] = 100; this.soon.push(() => this.limbFlies(p, at)); this.net?.tell('limb', { p, at: at.toArray() });
    if (p[0] === 'a') { const h = this.handOf(side); if (this.carry) this.letGo(0.2); h.broken = h.lost = true; h.st = 0; B.wound(side, 0); B.arm(side).broken = true; B.act = null; if (!this.handOf(-side).broken) B.setMain(-side); }
    s.painless = Math.min(s.painless, 5); this.hitAt = { p: 'none', k: null }; const left = Math.max(7, s.health - 26); if (s.health > left) s.hurt((s.health - left) / (s.painless > 0 ? 0.75 : 1), how); this.hitAt = null; s.cutVein(2.2, `Your ${NAME[p]} is gone. Blood is pumping out of it. You need gauze now.`); s.add('bones', 46, true, 'A lost limb'); s.add('blood', 14, true, 'A lost limb'); s.add('mental', 20, true, 'A lost limb'); s.pain = 1; P.kick = 1.8; P.knock(1.6); this.a.grunt(1.6); this.big('You are now disabled'); this.rare('limb'); return true;
  },
  big(t) { const e = document.getElementById('big'); if (!e) return; e.textContent = t; e.hidden = false; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); clearTimeout(this.bigT); this.bigT = setTimeout(() => (e.hidden = true), 5200); },
  gush(p, n = 50) { const f = this.w.groundAt(p.x, p.z, p.y, 0.2).y; for (let i = 0; i < n; i++) this.fx.add({ x: p.x, y: p.y, z: p.z, vx: rnd(-1.8, 1.8), vy: rnd(0.2, 3), vz: rnd(-1.8, 1.8), g: 9.8, life: 1.6, s0: rnd(0.012, 0.04), s1: 0.014, a: 0.95, r: 0.34, gr: 0.015, b: 0.01, floor: f + 0.01 }); for (let i = 0; i < 5; i++) this.spill(p.x + rnd(-0.6, 0.6), f, p.z + rnd(-0.6, 0.6), rnd(0.2, 0.6)); },
  // It lands somewhere near you and stays there.
  limbFlies(p, at) { const w = this.w, m = limbProp(p), r = rnd(6.28), v = V(Math.cos(r) * 2.2, 2.8, Math.sin(r) * 2.2); m.position.copy(at); w.group.add(m); let n = 0; w.anims.push((dt) => { v.y -= 9.8 * dt; const d = v.length() * dt, h = w.ray(m.position, v.clone().normalize(), d + 0.08); if (h) { v.reflect(h.n).multiplyScalar(0.3); n++; } else m.position.addScaledVector(v, dt); m.rotation.x += dt * 7 * (n ? 0.3 : 1); m.rotation.y += dt * 3; const f = w.groundAt(m.position.x, m.position.z, m.position.y + 0.1, 0.2).y; if (m.position.y < f + 0.07 || n > 6) { m.position.y = f + 0.06; m.rotation.x = 0; m.rotation.z = 0; this.spill(m.position.x, f, m.position.z, 0.3); return true; } return m.position.y < -20; }); },
  code() { this.lostCode = [...LIMBS, 'head', 'chest'].reduce((a, p, i) => a + (this.lost[p] ? 1 << i : 0), 0) + LIMBS.reduce((a, p, i) => a + (this.fake[p] ? 64 << i : 0), 0); },
  // Very small chances, kept in one place.
  blownOff(f) { if (Math.random() < 0.075 * f) this.loseLimb(pickr(['armL', 'armR', 'armL', 'armR', 'legL', 'legR', 'legL', 'legR', 'head', 'chest']), 'an explosion'); },
  // ---- strapping one on
  strapOn(k) {
    const p = LIMBS.find((q) => q.startsWith(k === 'fakeleg' ? 'leg' : 'arm') && this.lost[q] && !this.fake[q]), what = k === 'fakeleg' ? 'leg' : 'arm', s = this.s; if (!p) { s.log(`You still have ${this.lost[what + 'L'] || this.lost[what + 'R'] ? 'one on' : 'both of your own ' + what + 's'}`); return; }
    if (this.noHands && what === 'leg') { s.log('You have no hand to strap it on with', 'bad'); return; } this.items[k]--; this.hud.inv(this.items); this.fake[p] = 0.001; this.code(); this.pl.body.wearLimb(p); this.pl.body.play('cuff', 1.6); this.a.metal({ f: 500, vol: 0.2, dur: 0.3 }); this.a.burst({ f: 1400, dur: 0.4, vol: 0.14, wet: 0 });
    if (what === 'arm') { const side = p.endsWith('L') ? -1 : 1, h = this.handOf(side); h.broken = h.lost = false; h.fake = true; h.wear = h.cost = 0; this.pl.body.arm(side).broken = false; if (this.handOf(-side).broken) this.pl.body.setMain(side); }
    s.log(what === 'leg' ? 'You strap the false leg on. It pinches, and it does not bend when you want it to.' : 'You strap the false arm on. The fingers move, late.', 'good');
  },
  learn(p, d) { const a = this.fake[p]; if (!a || a >= 1) return; const b = (this.fake[p] = Math.min(1, a + d)), w = p[0] === 'a' ? 'arm' : 'leg'; if (a < 0.5 && b >= 0.5) this.s.log(`The false ${w} starts to do what you want`, 'good'); if (b >= 1) this.s.log(`You no longer think about the false ${w}. It is quicker than the old one.`, 'good'); },
  // How quickly the hand you use gets things done.
  get deft() { const p = this.pl.body.main < 0 ? 'armL' : 'armR', q = this.fake[p]; return q ? lerp(0.45, 1.35, q) : this.lost.armL !== this.lost.armR && !this.fake.armL && !this.fake.armR ? 0.8 : 1; },
  // ---- a blow to the head
  concuss(k, why = 'A blow to the head') { if (this.s.dead || this.lost.head) return; const was = this.conc; this.conc = Math.max(this.conc, 34 * k + 14); this.concM = Math.max(this.concM || 0, clamp(k)); this.s.add('mental', 5 * k, true, why); this.s.raw('vision', 14 * k, why); this.a.tone({ f: 5200, f2: 5050, dur: 4.5, vol: 0.05 + 0.04 * k, a: 0.05, wet: 0 }); if (was <= 0) this.s.log('You have a concussion. Your ears ring and the floor will not hold still.', 'bad'); if (k > 0.6 && Math.random() < 0.4 && !this.queasy) this.queasy = { t: rnd(4, 11), n: 1 }; },
  // ---- every frame
  limbs(dt, inp) {
    const s = this.s, P = this.pl, H = this.hurts; for (const f of this.soon.splice(0)) f(); if (s.dead) { P.gait = 1; P.hop = this.concK = 0; return; }
    // parts heal as you do
    if (s.health > H.hp && H.hp < 100) { const k = clamp(1 - (s.health - H.hp) / (100 - H.hp)); for (const p of PARTS) if (!this.lost[p]) H.d[p] *= k; if (s.health > 97 && H.marks.length) { H.marks.shift(); P.body.unmark(); H.n++; } } H.hp = s.health; H.heart = Math.max(0, H.heart - dt * 1.5); H.lungs = Math.max(0, H.lungs - dt * 1.5);
    // a knock to the head wears off
    if (this.conc > 0) { this.conc -= dt; this.concK = clamp(this.conc / 14) * (0.45 + 0.55 * this.concM); if (Math.random() < dt / 9) { this.a.tone({ f: rnd(4300, 5600), dur: rnd(1.5, 3), vol: 0.035, a: 0.2, wet: 0 }); } s.raw('vision', 2.2 * this.concK * dt, 'A concussion'); s.raw('mental', 0.25 * dt, 'A concussion'); const T = s.time; P.yaw += Math.sin(T * 0.83) * 0.05 * this.concK * dt; P.roll += Math.sin(T * 1.21) * 0.16 * this.concK * dt * 4; if (P.ground && P.moving && !P.swim && Math.random() < (dt / 28) * this.concK) { P.knock(1.1); s.log('The floor tips. You go down with it.', 'bad'); } if (this.conc <= 0) { this.concM = this.concK = 0; s.log('Your head clears', 'good'); } } else this.concK = 0;
    // walking on what is left
    const L = ['legL', 'legR'], gone = L.filter((p) => this.lost[p] && !this.fake[p]).length, fakes = L.filter((p) => this.fake[p]); let k = gone === 1 ? 0.5 : 1; for (const p of fakes) { k *= lerp(0.5, 1.09, this.fake[p]); if (P.moving && P.ground) this.learn(p, dt / 110); if (this.fake[p] < 0.4 && P.running && Math.random() < dt / 14) this.slip('a false leg', 'The false leg folds under you'); } this.gait = P.gait = gone === 2 ? 1 : k; P.hop = gone === 1 && !P.swim ? 0.85 : fakes.length ? 0.6 * (1 - Math.min(...fakes.map((p) => this.fake[p]))) : 0;
    if (gone) { inp.run = false; if (gone === 2) { inp.prone = inp.crouch = true; inp.jump = inp.jump && P.swim; } if (P.moving && gone === 1) s.raw('energy', 1.5 * dt, 'Hopping on one leg'); s.say('noleg' + gone, gone === 2 ? 'You can only drag yourself along' : 'You can only hop', 60, 'bad'); }
    for (const p of ['armL', 'armR']) if (this.fake[p]) this.learn(p, dt / 420);
  },
};
// The same thing seen on somebody else.
export function figureLimbs(F, code) {
  if (F.code === code) return; F.code = code; LIMBS.forEach((p, i) => { const l = F.limbs.find((q) => q.s === (p.endsWith('L') ? -1 : 1)), gone = !!(code & (1 << i)), f = !!(code & (64 << i)), A = p[0] === 'a', up = A ? l.ua : l.ul, lo = A ? l.fa : l.ll, end = A ? l.ha : l.fo; lo.visible = end.visible = !gone || f; up.scale.y = gone && !f ? 0.5 : 1; if (f) { lo.material = mats.steel; lo.scale.set(0.6, 1, 0.6); } }); F.head.visible = F.neck.visible = !(code & 16);
}
