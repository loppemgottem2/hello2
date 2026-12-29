// Things in the pool. Light stuff bobs up and floats, heavy stuff sinks: slower the smaller and lighter it is.
import * as THREE from 'three';
import { WATER_Y } from './layout.js';
import { clamp, damp, rnd } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// How heavy a thing is for its size, water being 1. Below that it floats.
const HEAVY = {
  gauze: 0.4, bandage: 0.5, painkillers: 0.55, antibiotics: 0.55, iodine: 0.7, splint: 0.65, fakeleg: 0.75, burger: 0.75, mouldburger: 0.7, fakearm: 0.78, mask: 0.8, tape: 0.8, bag: 0.6, respirator: 0.75, water: 0.8, flashlight: 0.7, // cloth, wood, plastic, bread, rubber
  can: 1.12, antidote: 1.25, flask: 1.35, vest: 1.6, shell: 1.9, rocket: 2.4, battery: 2.7, bazooka: 3, // full tins, glass, plastic with metal in it
  ammo9: 4.5, ammo5: 4.5, grenade: 4.2, guard: 5, rifle: 5, shotgun: 5, pistol: 5.6, sheet: 7.8, handcuffs: 7.8, wrench: 7.8, crowbar: 7.8, key: 8.4, vase: 10, // metal
};
const SCRAP = { board: 1.8, lamp: 0.45, pipe: 5, spring: 4.5, chain: 7, gear: 7.8, plates: 7.8, bolts: 7.8, valve: 7.8 };
const nature = (m, k) => { if (m.wt) return m.wt; const q = m.quaternion.clone(), p = m.position.clone(); m.quaternion.identity(); m.position.set(0, 0, 0); const b = new THREE.Box3().setFromObject(m), z = b.getSize(V()); m.quaternion.copy(q); m.position.copy(p); m.updateMatrixWorld(true);
  const s = [z.x, z.y, z.z].sort((a, b) => a - b), d = (k && k !== 'scrap' ? HEAVY[k] : SCRAP[m.scrap]) ?? 3; return (m.wt = { d, lo: b.min.y, h: Math.max(0.06, z.y), flat: s[0] < s[1] * 0.12 ? 0.55 : 1, r: clamp(Math.sqrt(s[0] * s[1]), 0.012, 0.2) }); };
export const sinks = (m, k) => { const n = nature(m, k); return n.d < 1 ? 0 : 0.28 * Math.sqrt(13 * (n.d - 1) * n.r) * n.flat; }; // metres a second

export const Floating = {
  overPool(p) { const q = this.L.pool; return p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1 && p.y < 2.5; },
  // Something thrown meets the water: a splash, and from then on it is a thing you can take, also while it sinks. undefined: it is not in the water.
  poolStep(t) {
    const m = t.m, p = m.position, v = t.v; if (!this.overPool(p) || p.y > WATER_Y) return undefined; const n = nature(m, t.item), k = clamp(v.length() / 7, 0.15, 1) * clamp(n.r * 9, 0.15, 1);
    this.a.burst({ f: 700, dur: 0.2 + 0.4 * k, vol: 0.12 + 0.4 * k, q: 0.4, sweep: 0.4, pos: p }); for (let i = 0; i < 5 + 16 * k; i++) this.fx.add({ x: p.x, y: WATER_Y + 0.02, z: p.z, vx: rnd(-1, 1) * (0.4 + k), vy: rnd(0.6, 2.4) * (0.5 + k), vz: rnd(-1, 1) * (0.4 + k), g: 9.8, life: 0.7, s0: 0.012, s1: 0.01, a: 0.6, r: 0.4, gr: 0.46, b: 0.44 });
    const n0 = this.floats?.length || 0; t.wet = true; this.rest(t); const f = this.floats?.[n0]; if (f && !t.ghost) { f.v.copy(v).multiplyScalar(0.5); f.v.y = v.y * (n.d < 1 ? 0.18 : 0.25); } return false;
  },
  // In the water from now on.
  afloat(m, k, o) { if (!this.overPool(m.position)) return; m.position.y = Math.min(m.position.y, WATER_Y); m.userData.keep = true; (this.floats ??= []).push({ m, o, k, v: V(), t: 0 }); },
  bob(dt) {
    if (!this.floats?.length) return; const time = this.s.time; this.floats = this.floats.filter((f) => {
      const { m, v, o } = f, p = m.position; if (!m.parent) return false; const n = nature(m, f.k); f.t += dt; const slow = Math.exp(-dt * 1.7), ph = p.x * 5 + p.z * 3; v.x *= slow; v.z *= slow;
      const turn = (a) => Math.round(a / (Math.PI * 2)) * Math.PI * 2, wob = (n.d < 1 ? 0.07 : 0.16) * Math.sin(time * 1.5 + ph); m.rotation.x = damp(m.rotation.x, turn(m.rotation.x) + wob, 1.8, dt); m.rotation.z = damp(m.rotation.z, turn(m.rotation.z) - wob, 1.8, dt);
      if (n.d < 1) { const sub = clamp((WATER_Y + 0.008 * Math.sin(time * 1.5 + ph) - p.y - n.lo) / n.h); v.y += (9.8 * (sub / n.d - 1) * dt) / (1 + sub / n.d); if (sub > 0) v.y *= Math.exp(-dt * 3.4); v.y = clamp(v.y, -6, 1.1); }
      else { m.rotation.y += dt * 0.25; v.y = damp(v.y, -sinks(m, f.k), 2.6, dt); if (n.flat < 1) { v.x += Math.sin(f.t * 2.3) * dt * 0.9; v.z += Math.cos(f.t * 1.7) * dt * 0.6; } } // a sheet of metal swings from side to side on its way down
      const sp = v.length(), r = sp > 0.03 ? this.w.ray(p, v.clone().divideScalar(sp), sp * dt + 0.05) : null; let down = false;
      if (r) { if (n.d >= 1 && r.n.y > 0.5) { p.copy(r.p); m.rotation.x = m.rotation.z = 0; down = true; } else v.reflect(r.n).multiplyScalar(0.35); } else p.addScaledVector(v, dt); o.pos.set(p.x, p.y + 0.05, p.z); return !down;
    });
  },
};
