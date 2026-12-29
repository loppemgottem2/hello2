// What fits in your pockets, what fits in the bag, what it all weighs, and the bag itself.
import * as THREE from 'three';
import { mats } from './textures.js';
import { INV, MAKE } from './items.js';
import { GUN } from './guns.js';
import { Rng, clamp, rnd } from './util.js';
import { nearify } from './player.js';
import { SCRAPS } from './items.js';
import { scrapOf } from './sync.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// ---- sizes: small takes one square, medium two, large four. The size is the weight too.
export const SQUARES = { small: 1, medium: 2, large: 4 }, POCKET = 4, BAG = 3;
const OF = { rifle: 'large', shotgun: 'large', bazooka: 'large', vest: 'large', fakeleg: 'large', fakearm: 'medium', pistol: 'medium', rocket: 'medium', splint: 'medium', water: 'medium', wrench: 'medium', crowbar: 'medium', sheet: 'medium', guard: 'medium', mask: 'medium', vase: 'medium' }; // everything else is small
const STACK = { ammo9: 16, ammo5: 10, shell: 6 }; // loose rounds share a square
export const size = (k) => OF[k] || 'small';
const PULL = { small: 0.004, medium: 0.03, large: 0.11 }; // how much of your speed one of them costs

export const wears = (o) => !!o.bag && !o.bagOff; // only a bag on your back holds things

// Lays everything out in squares. `left` is what did not fit. What you moved yourself stays where you put it (`o.at`).
const shapes = (k, bag) => { const n = SQUARES[size(k)]; return !bag ? [[n, 1]] : n === 4 ? [[2, 2]] : n === 2 ? [[2, 1], [1, 2]] : [[1, 1]]; };
export function pack(o, free) {
  const units = { large: [], medium: [], small: [] }, on = o.on?.() || {}, pins = free ? {} : o.at || {};
  for (const k of Object.keys(o)) if (INV[k] && k !== 'bag') { let n = o[k] - (on[k] ? 1 : 0), i = 0; const s = STACK[k] || 1; while (n > 0) { units[size(k)].push({ k, n: Math.min(s, n), id: `${k}#${i++}` }); n -= s; } } // what you wear is not in a pocket, and the bag itself hangs from your shoulder
  const grid = (w, h) => { const g = Array(w * h).fill(0), out = [], set = (u, W, H, r, c) => { if (r < 0 || c < 0 || r + H > h || c + W > w) return false; for (let i = 0; i < W * H; i++) if (g[(r + ((i / W) | 0)) * w + c + (i % W)]) return false; for (let i = 0; i < W * H; i++) g[(r + ((i / W) | 0)) * w + c + (i % W)] = 1; out.push({ ...u, c, r, w: W, h: H }); return true; }; return { out, set, put(u, W, H) { for (let r = 0; r + H <= h; r++) for (let c = 0; c + W <= w; c++) if (set(u, W, H, r, c)) return true; return false; }, at(u) { for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (!g[r * w + c]) { if (c + 1 < w && !g[r * w + c + 1]) return this.put(u, 2, 1); if (r + 1 < h && !g[(r + 1) * w + c]) return this.put(u, 1, 2); } return false; } }; };
  const pk = grid(POCKET, 1), bg = wears(o) ? grid(BAG, BAG) : null, left = [];
  for (const z in units) units[z] = units[z].filter((u) => { const q = pins[u.id]; return !q || !(q.bag ? bg : pk)?.set(u, q.w, q.h, q.r, q.c); });
  for (const u of units.large) if (!bg?.put(u, 2, 2) && !pk.put(u, 4, 1)) left.push(u);
  for (const u of units.medium) if (!bg?.at(u) && !pk.put(u, 2, 1)) left.push(u);
  for (const u of units.small) if (!pk.put(u, 1, 1) && !bg?.put(u, 1, 1)) left.push(u);
  if (left.length && !free && o.at) return pack(o, true); // your own order never costs you room
  const by = (a, b) => a.r - b.r || a.c - b.c; return { pockets: pk.out.sort(by), bag: bg ? bg.out.sort(by) : [], left };
}
// Moves one thing to the square you tapped. Everything else stays where it is.
export function moveUnit(o, id, bag, r, c) {
  const P = pack(o), all = [...P.pockets.map((q) => ({ ...q, bag: false })), ...P.bag.map((q) => ({ ...q, bag: true }))], u = all.find((q) => q.id === id); if (!u || (bag && !wears(o))) return false; const W = bag ? BAG : POCKET, H = bag ? BAG : 1, rest = all.filter((q) => q !== u && q.bag === bag);
  for (const [w, h] of shapes(u.k, bag)) for (let y = r; y > r - h; y--) for (let x = c; x > c - w; x--) { if (x < 0 || y < 0 || x + w > W || y + h > H || rest.some((q) => q.c < x + w && x < q.c + q.w && q.r < y + h && y < q.r + q.h)) continue; o.at = {}; for (const q of all) o.at[q.id] = q === u ? { bag, r: y, c: x, w, h } : { bag: q.bag, r: q.r, c: q.c, w: q.w, h: q.h }; return true; }
  return false;
}
export const fits = (o, k, n = 1) => !!globalThis.__roomy || !pack({ ...o, [k]: (o[k] || 0) + n }).left.length;

// ---- the bag: brown canvas, a flap, a front pocket, two leather straps with buckles. It stands on its base, its back at z = 0.
const pillow = (w, h, d, e = 0.42, sag = 0) => { const g = new THREE.SphereGeometry(1, 40, 28), p = g.attributes.position, u = g.attributes.uv, f = (v) => Math.sign(v) * Math.abs(v) ** e; for (let i = 0; i < p.count; i++) { const x = f(p.getX(i)), y = f(p.getY(i)), z = f(p.getZ(i)), low = 1 + sag * (0.5 - y * 0.5), wr = 0.0022 * Math.sin(y * 13 + x * 5) + 0.0016 * Math.sin(x * 17 - y * 7); p.setXYZ(i, (x * w * low) / 2, (y * h) / 2, (z * d * low) / 2 + wr); u.setXY(i, u.getX(i) * 3, u.getY(i) * 2); } g.computeVertexNormals(); return g; };
const ribbon = (pts, w, t = 0.006) => { const c = new THREE.CatmullRomCurve3(pts), n = 36, P = [], I = [], N = []; for (let i = 0; i <= n; i++) { const p = c.getPoint(i / n), d = c.getTangent(i / n), a = V(1, 0, 0).addScaledVector(d, -d.x).normalize(), b = V().crossVectors(d, a); for (const [s, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = p.clone().addScaledVector(a, (s * w) / 2).addScaledVector(b, (q * t) / 2); P.push(v.x, v.y, v.z); N.push(i / 6, s); } } for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + ((k + 1) % 4); I.push(a, a + 4, b, b, a + 4, b + 4); } let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(N, 2)); g.setIndex(I); g = g.toNonIndexed(); g.computeVertexNormals(); return g; };
export function bagMesh(M = { cloth: mats.bagCloth, dark: mats.bagDark, hide: mats.bagHide, brass: mats.brass }, worn = false) {
  const G = new THREE.Group(), add = (g, m, x = 0, y = 0, z = 0, rx = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = o.receiveShadow = true; G.add(o); return o; };
  add(pillow(0.3, 0.4, 0.15, 0.4, 0.07), M.cloth, 0, 0.2, 0.08); add(pillow(0.215, 0.165, 0.06, 0.4, 0.05), M.cloth, 0, 0.125, 0.168); // body and pocket
  add(pillow(0.22, 0.05, 0.068, 0.4), M.dark, 0, 0.196, 0.168); // the pocket's own flap
  { const g = pillow(0.314, 0.16, 0.172, 0.38), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.02 && p.getZ(i) < 0.03) p.setY(i, -0.02); g.computeVertexNormals(); add(g, M.dark, 0, 0.338, 0.084); } // the big flap, folded over the front
  for (const s of [-1, 1]) { add(ribbon([V(0, 0.4, 0.13), V(0, 0.36, 0.172), V(0, 0.28, 0.177), V(0, 0.215, 0.205), V(0, 0.15, 0.202)], 0.024, 0.005), M.hide, s * 0.066); const b = add(new THREE.TorusGeometry(0.0135, 0.0026, 6, 4), M.brass, s * 0.066, 0.262, 0.185); b.rotation.z = Math.PI / 4; add(new THREE.BoxGeometry(0.003, 0.021, 0.003), M.brass, s * 0.066, 0.262, 0.187); add(pillow(0.03, 0.16, 0.09, 0.45), M.cloth, s * 0.152, 0.13, 0.085); }
  add(ribbon([V(0, 0.408, 0.05), V(0, 0.445, 0.035), V(0, 0.452, 0.015), V(0, 0.408, 0.005)], 0.022), M.hide); // the loop you hang it by
  if (!worn) for (const s of [-1, 1]) add(ribbon([V(0, 0.385, 0.01), V(s * 0.012, 0.31, -0.036), V(s * 0.02, 0.16, -0.042), V(s * 0.01, 0.03, 0.008)], 0.034), M.hide, s * 0.075);
  return G;
}
// On somebody's back: `t` is their upper body, which is about half a metre tall and looks toward -z.
export function onBack(t) {
  const G = new THREE.Group(), b = bagMesh(undefined, true); b.position.set(0, 0.075, 0.118); G.add(b);
  for (const s of [-1, 1]) { const o = new THREE.Mesh(ribbon([V(s * 0.075, 0.44, 0.13), V(s * 0.092, 0.535, 0.07), V(s * 0.104, 0.548, -0.01), V(s * 0.108, 0.48, -0.118), V(s * 0.115, 0.36, -0.148), V(s * 0.15, 0.2, -0.108), V(s * 0.19, 0.13, 0.0), V(s * 0.13, 0.12, 0.13)], 0.036, 0.008), mats.bagHide); o.castShadow = true; G.add(o); }
  G.traverse((o) => (o.frustumCulled = false)); t.add(G); return G;
}
MAKE.bag = () => { const g = new THREE.Group(), b = bagMesh(); b.rotation.x = -0.1; b.position.set(0, 0.004, -0.07); g.add(b); return g; };
MAKE.flashlight = () => { const g = new THREE.Group(), f = new THREE.Group(), cy = (a, b, l, z, m) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(a, b, l, 20), m); q.rotation.x = Math.PI / 2; q.position.z = z; q.castShadow = q.receiveShadow = true; f.add(q); }; cy(0.0175, 0.0175, 0.15, 0, mats.black); for (let i = 0; i < 9; i++) cy(0.0187, 0.0187, 0.004, 0.055 - i * 0.012, mats.rubber); cy(0.0185, 0.0185, 0.012, 0.079, mats.steel); cy(0.0175, 0.03, 0.035, -0.09, mats.black); cy(0.031, 0.031, 0.03, -0.12, mats.black); cy(0.0325, 0.0325, 0.005, -0.134, mats.steel); const sw = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.006, 0.022), mats.red); sw.position.set(0, 0.019, -0.045); const le = new THREE.Mesh(new THREE.CircleGeometry(0.027, 20), mats.glass); le.position.z = -0.1355; le.rotation.y = Math.PI; f.add(sw, le); f.position.y = 0.0238; f.rotation.x = 0.0655; g.add(f); g.lens = le; return g; }; // the one from your own hand

// ---- carrying: part of the game itself
const LIT = new THREE.MeshBasicMaterial({ color: 0xffffff }), IDLE = new Set(['scrap', 'wrench', 'crowbar', 'key', 'vase', 'handcuffs']); // nothing to use these for by themselves: throwing is what the throw button is for
export const Carrying = {
  // Is there nowhere to put this? Then say so instead of picking it up.
  noRoom(o) { const k = o.item; if (o.kind !== 'item') return ''; if (k === 'bag') return this.items.bag ? 'You already have a bag' : ''; if (!INV[k] || fits(this.items, k, o.mesh?.n || o.n || 1)) return ''; const n = SQUARES[size(k)]; return `No room for the ${INV[k].name.toLowerCase()} (takes ${n} square${n > 1 ? 's' : ''})`; },
// Things you wear: the use button puts on what is in your hand, and takes it off again.
  putOn(k) {
    const s = this.s, I = this.items, was = !!I.on()[k], on = !was, name = INV[k].name; if (this.inLocker && k === 'bag') return;
    if (k === 'bag') { if (was) { const n = pack({ ...I, bagOff: true }).left.length; if (n && !globalThis.__roomy) { s.log(`Bag still on: ${n} thing${n > 1 ? 's' : ''} in it will not fit your pockets`, 'bad'); this.a.click(); return; } } I.bagOff = was; if (on) this.pl.body.back ??= onBack(this.pl.body.torso); if (this.pl.body.back) this.pl.body.back.visible = on; this.a.burst({ f: 700, dur: 0.35, vol: 0.18, wet: 0 }); }
    if (k === 'respirator') { s.respirator = on; this.a.burst({ f: 500, dur: 0.25, vol: 0.12, wet: 0 }); }
    if (k === 'mask') { this.maskOn = s.fullMask = on; this.a.burst({ f: 500, dur: 0.25, vol: 0.12, wet: 0 }); }
    if (k === 'vest') { this.vestOn = on; this.vestHp ??= 170; this.pl.body.wear(on); this.a.burst({ f: 900, dur: 0.3, vol: 0.14, wet: 0 }); }
    s.log(on ? `${name} on. ${{ bag: 'It holds nine squares.', respirator: 'Bad air hurts less now.', mask: 'The air turns to rubber and clean metal.', vest: 'It is heavy, and it might stop a bullet.' }[k]}` : `${name} off`, on ? 'good' : ''); if (was) this.tookOff(k); this.handCheck(); this.hud.inv(I);
  },
  // What you carry slows you down and wears you out.
  heft(dt) { this.handCheck(); this.heftT = (this.heftT || 0) - dt; if (this.heftT > 0) return; this.heftT = 0.25; let w = 0; for (const k in this.items) if (INV[k] && k !== 'bag') w += PULL[size(k)] * Math.ceil(this.items[k] / (STACK[k] || 1)); this.load = Math.min(0.4, w); this.pl.haul = 1 - this.load; },
  // Water: no gun in your hands while you swim, and it may not fire until it has dried.
  gunsInWater(dt) { const G = this.guns; if (this.pl.swim) { G.wet = 1; if (G.cur) { const k = G.cur; G.hold(k, true); this.hud.inv(this.items); this.s.log(`You put the ${GUN[k].name} away to swim`); } } else G.wet = Math.max(0, (G.wet || 0) - dt / 45); },
  // Picked up, it goes in a pocket. If it was burning, it still burns when you take it in your hand.
  gotLight(c, on) { if ((this.items.flashlight || 0) < 1) { this.battery = c; this.pocketLit = !!on && c > 0; } else (this.spares ??= []).push(c); this.give('flashlight', 1); },
  // Another flashlight in your pocket, if this one is dead.
  swapLight() { const S = this.spares || []; let b = -1; S.forEach((c, i) => { if (c > 0 && (b < 0 || c > S[b])) b = i; }); if (b < 0) return false; [S[b], this.battery] = [this.battery, S[b]]; this.torchOn = this.pl.torchHeld = true; this.s.log('You switch to the other flashlight', 'good'); return true; },
  // ---- in your hand. A gun or anything else, one at a time; the flashlight stays in the other hand.
  inHands() { return this.handK || this.guns.cur || null; },
  unhand() { if (!this.handK) return; this.handK = null; this.handM?.removeFromParent(); this.handM = null; this.pl.holding = false; this.hud.lit = null; this.hud.inv(this.items); },
  // Tap once to take it in your hand, again to put it away.
  equip(k) {
    const I = this.items, G = this.guns, pl = this.pl; if (!INV[k] || !I[k] || this.s.dead) return; if (this.noHands) { this.s.log('Your fingers will not close', 'bad'); return; }
    if (k === 'flashlight') { pl.torchHeld = !pl.torchHeld; this.torchOn = pl.torchHeld && !!this.pocketLit; this.pocketLit = false; this.a.pick(); this.hud.inv(I); return; } // out only when you take it out, and dark until you switch it on
    if (GUN[k]) { this.unhand(); G.hold(k); this.hud.inv(I); return; }
    if (this.handK === k) { this.unhand(); this.a.pick(); return; }
    if (I.on()[k] && I[k] < 2) { if (this.carry) this.letGo(0.4); this.unhand(); if (G.cur) G.hold(G.cur, true); this.handK = k; this.a.pick(); this.hud.inv(I); return; } // you have it on: picked out, so that the use button can take it off
    if (this.carry) this.letGo(0.4); this.unhand(); if (G.cur) G.hold(G.cur, true); this.handK = k; const n = STACK[k] ? Math.min(8, ((I[k] - 1) % STACK[k]) + 1) : 0, last = (a) => a?.[a.length - 1], f = k === 'flask' && last(this.chems), R = new Rng(7), kn = SCRAPS.indexOf(last(this.scraps)), c = f ? MAKE.flask(R, f[0], f[1]) : k === 'scrap' && kn >= 0 ? scrapOf(kn) : MAKE[k](n || R);
    const tool = k === 'wrench' || k === 'crowbar'; c.rotation.set(0, tool ? 1.05 : 0, 0); c.position.set(0, 0, 0); const b = new THREE.Box3().setFromObject(c), z = b.getSize(V()), t = Math.min(1, (tool ? 0.4 : 0.26) / Math.max(z.x, z.y, z.z)), m = b.getCenter(V()), g = new THREE.Group(); c.position.set(-m.x, -b.min.y, -m.z); g.add(c); g.scale.setScalar(t); g.rotation.set(0, 0, Math.PI); g.position.set(0, -0.03, -0.06); this.handM = nearify(g); pl.body.arm(pl.body.main).hand.add(g); pl.holding = true; pl.body.play('grab', 0.35); this.a.pick(); this.hud.inv(I);
  },
  // Every frame: used up, broken hands, or the other hand is the good one now.
handCheck() {
    const k = this.handK; if (!k) return; if (!this.items[k] || this.noHands) { this.unhand(); return; }
    if (this.items.on?.()[k] && this.items[k] < 2) { if (this.handM) { this.handM.removeFromParent(); this.handM = null; this.pl.holding = false; } return; } // it went from your hand onto you
    if (!this.handM) { this.handK = null; this.equip(k); return; } // and came back off
    const h = this.pl.body.arm(this.pl.body.main).hand; if (this.handM.parent !== h) h.add(this.handM);
  },
  // The use button with nothing in front of you: use what is in your hand, or else switch the flashlight.
  useHand() { const k = this.inHands(); if (this.pl.tumble > 0) return; if (k && !GUN[k] && !IDLE.has(k)) this.useItem(k); else if (this.pl.torchHeld && this.items.flashlight) this.light(); else if (k) this.useItem(k); },
  light() { if (!this.items.flashlight) { this.s.log('You have no flashlight'); return; } if (!this.pl.torchHeld) { this.s.log('Take the flashlight in your hand first'); return; } if (this.battery <= 0 && this.swapLight()) return; this.torchOn = !this.torchOn; this.a.click(); if (this.battery <= 0) this.s.log(this.items.battery ? 'Dead. Load fresh batteries.' : 'Dead. You need batteries.'); },
  // Flashlights that burn on the floor or in the air: they use up their charge and light what they point at. Gives back the one nearest to you.
  looseLight(dt) {
    const L = this.loose; if (!L?.length) return null; let best = null, bd = 1e9; this.loose = L.filter((q) => { q.b = Math.max(0, q.b - (dt * 100) / 390); if (q.m.parent && q.b > 0) { const d = q.m.position.distanceToSquared(this.pl.pos); if (d < bd) { bd = d; best = q; } return true; } q.m.lens.material = mats.glass; return false; }); if (!best) return null;
    const m = best.m, t = this.s.time, k = (best.b < 14 && Math.sin(t * 31) + Math.sin(t * 13.7) <= 0.9 - best.b / 20 ? 0.35 : 1) * (0.55 + 0.45 * Math.min(1, best.b / 30)); m.updateMatrixWorld(true); const p = m.lens.getWorldPosition(V()), d = V(0, 0, 1).applyQuaternion(m.lens.getWorldQuaternion(new THREE.Quaternion())).normalize(), o = p.clone().addScaledVector(d, -0.14), h = this.w.ray(o, d, 0.2); if (h) p.copy(o).addScaledVector(d, Math.max(0.01, h.t - 0.05)); LIT.color.setRGB(9 * k, 8 * k, 6 * k); return { p, d, k, far: Math.sqrt(bd), air: best.air };
  },
  burn(m, b, air) { const q = { m, b, air }; m.lens.material = LIT; (this.loose ??= []).push(q); return q; },
  // Lets go of what is in your hand. With nothing else in it, that is the flashlight.
  dropHeld() { if (this.carry) { this.letGo(0.5); return; } const k = this.inHands() || (this.pl.torchHeld && this.items.flashlight ? 'flashlight' : null); if (!k) { this.s.log('You are not holding anything'); return; } const pl = this.pl, wet = this.overPool({ x: pl.pos.x + pl.fwd.x * 0.6, y: pl.pos.y, z: pl.pos.z + pl.fwd.z * 0.6 }); if (k !== 'flask' && k !== 'scrap') this.dropItem(k, 'drop'); else if (wet && !pl.onLad && !pl.pull) this.toss(k, true); else this.dropItem(k); }, // on a floor those two would break
  throwHeld() { const k = this.carry ? null : this.inHands() || (this.pl.torchHeld && this.items.flashlight ? 'flashlight' : null); if (!k || k === 'scrap' || k === 'flask') { this.toss(k); return; } if (this.pl.tumble > 0) return; if (k === 'grenade') { if (!this.inLocker && !this.noHands) this.throwGrenade(); return; } this.dropItem(k, 'throw'); },
  // Puts one down in front of you, lets it fall or throws it, for anybody to pick up.
  dropItem(k, how) {
    const I = this.items, pl = this.pl, on = I.on?.()[k]; if (!INV[k] || !I[k] || this.s.dead || this.inLocker) return; if (pl.onLad || pl.pull) { this.s.log('Not while you climb'); return; } if (pl.swim) how ||= 'drop'; if (this.noHands) { this.s.log('Your fingers will not close', 'bad'); return; } if (on && I[k] < 2) { this.s.log(`Take the ${INV[k].name.toLowerCase()} off first`); return; }
    if (!MAKE[k]) return; const n = STACK[k] ? Math.min(I[k], ((I[k] - 1) % STACK[k]) + 1) : 1, last = I[k] <= n; let x; if (GUN[k] && last) { x = this.guns.mag[k]; this.guns.mag[k] = 0; if (this.guns.cur === k) this.guns.hold(k, true); } else if (GUN[k]) x = 0;
    if (k === 'flashlight') { if (last || (how && pl.torchHeld)) { x = [this.battery, this.torchOn && pl.torchHeld && this.battery > 0 ? 1 : 0]; this.battery = last ? 0 : this.spares?.pop() ?? 50; pl.torchHeld = this.torchOn = this.pocketLit = false; } else x = [this.spares?.pop() ?? 50, 0]; } if (k === 'flask') x = this.chems?.pop(); if (k === 'scrap') x = this.scraps?.pop(); I[k] -= n; if (k === 'wrench' && !I[k]) { pl.body.hasWrench = false; pl.body.wrench.clear(); }
    this.handCheck(); this.hud.inv(I); if (how) { const c = STACK[k] ? Math.min(n, 8) : 0; pl.body.play(how === 'throw' ? 'hit' : 'grab', 0.35); this.lob(MAKE[k](c || this.w.crng), k, { n, x, c, soft: how === 'drop' }); return; }
    const q = { x: pl.pos.x + pl.fwd.x * 0.55, z: pl.pos.z + pl.fwd.z * 0.55 }; this.w.resolve(q, 0.14, pl.pos.y + 0.1, pl.pos.y + 0.6); if (!this.w.clear(V(pl.pos.x, pl.pos.y + 0.5, pl.pos.z), V(q.x, pl.pos.y + 0.5, q.z))) { q.x = pl.pos.x; q.z = pl.pos.z; }
    this.put(k, V(q.x, pl.pos.y + 0.1, q.z), n, x); pl.body.play('grab', 0.4); this.s.log(`You put the ${INV[k].name.toLowerCase()} down`);
  },
  tookOff(k) { if (pack(this.items).left.length && !globalThis.__roomy) this.dropItem(k); },
};

// ---- a picture of the bag, for its button
export function bagPic(r) {
  const w = 128, rt = new THREE.WebGLRenderTarget(w, w, { samples: 4 }), px = new Uint8Array(w * w * 4), sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, 0.1, 10), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), ac = r.autoClear;
  const m = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, map: mats.bagCloth.map, ...o }), M = { cloth: m(0x8c4212), dark: m(0x70320a), hide: m(0x34170a, { roughness: 0.55 }), brass: m(0xd9a441, { map: null, metalness: 0.4, roughness: 0.3 }) }, b = bagMesh(M); b.rotation.y = -0.5; b.position.y = -0.222; sc.add(b);
  sc.add(new THREE.HemisphereLight(0xfff4e4, 0x4a3828, 1.5)); for (const [x, y, z, k] of [[-2, 3, 3, 3.2], [3, 1, 1, 0.9]]) { const l = new THREE.DirectionalLight(0xffffff, k); l.position.set(x, y, z); sc.add(l); }
  cam.position.set(0, 0.36, 1.5); cam.lookAt(0, 0, 0.05); r.setClearColor(0, 0); r.autoClear = true; r.setRenderTarget(rt); r.clear(); r.render(sc, cam); r.readRenderTargetPixels(rt, 0, 0, w, w, px); r.setRenderTarget(null); r.setClearColor(cc, ca); r.autoClear = ac; rt.dispose(); b.traverse((q) => { q.geometry?.dispose(); }); for (const k in M) M[k].dispose();
  const c = document.createElement('canvas'); c.width = c.height = w; const x = c.getContext('2d'), im = x.createImageData(w, w); for (let i = 0; i < w; i++) for (let j = 0; j < w; j++) { const s = ((w - 1 - i) * w + j) * 4, t = (i * w + j) * 4, a = px[s + 3] / 255; for (let k = 0; k < 3; k++) im.data[t + k] = a ? 255 * clamp(px[s + k] / 255 / a) ** 0.4545 : 0; im.data[t + 3] = px[s + 3]; } x.putImageData(im, 0, 0); return c;
}
export const charge = () => Math.round(rnd(30, 100));
