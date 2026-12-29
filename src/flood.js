// The room that is full to the ceiling: what comes out when it opens, where all of it goes, and what it leaves behind.
import { wetPoly } from './wet.js';
import * as THREE from 'three';
import { clamp, rnd, Rng } from './util.js';
import { mats, patch, U, torchU } from './textures.js';
import { slimeMesh } from './growth.js';
import { MAKE } from './items.js';
import { flotsam } from './decor.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), RAYS = 56;
let surge;
const surgeMat = () => surge ??= new THREE.ShaderMaterial({ uniforms: { uT: U.uTime, uDyn: U.uDyn, uPower: U.uPower, uK: { value: 1 }, ...torchU }, transparent: true, side: THREE.DoubleSide,
  vertexShader: `attribute vec2 fu; varying vec2 vU; varying vec3 vP, vN; varying float vL; uniform float uPower, fInt; uniform vec3 uDyn, fPos, fDir;
    void main() { vU = fu; vP = position; vN = normal; vec3 d = position - fPos; float l = length(d); vL = fInt * smoothstep(0.84, 0.985, dot(d / max(l, 0.001), fDir)) / (1.0 + l * l * 0.12) + dot(uDyn, vec3(0.3)) * uPower * 0.5 + 0.02; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `varying vec2 vU; varying vec3 vP, vN; varying float vL; uniform float uT, uK, fInt; uniform vec3 fPos, fDir;
    float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    float f4(vec2 p) { return n(p) * 0.5 + n(p * 2.1 + 3.0) * 0.26 + n(p * 4.3 + 9.0) * 0.15 + n(p * 9.1) * 0.09; }
    void main() { float sp = 5.5 * uK + 0.6; vec2 q = vec2(vU.x * 2.4 + 0.5 * n(vP.xz * 1.1 + uT), vU.y * 0.8 - uT * sp * 0.8); float a = f4(q * 1.4), b = f4(q * 1.4 + vec2(0.06, 0.0)), c = f4(q * 1.4 + vec2(0.0, 0.06));
      vec3 N = normalize(normalize(vN) * (vN.y < 0.0 ? -1.0 : 1.0) + vec3((a - b) * 6.0 + (n(q * 17.0) - 0.5) * 0.7, 0.0, (a - c) * 6.0 + (n(q * 19.0 + 5.0) - 0.5) * 0.7)), v = normalize(cameraPosition - vP), L = fPos - vP; float d = length(L); L /= d; float cone = fInt * smoothstep(0.86, 0.985, dot(-L, fDir)) / (1.0 + d * d * 0.1);
      float churn = smoothstep(0.5, 0.8, a + 0.26 * uK * exp(-vU.y * 0.35) + 0.12 * f4(vP.xz * 7.0 + uT * 2.0) - 0.06) * (0.35 + 0.65 * smoothstep(0.3, 0.7, f4(q * 6.0 + 2.0))), dif = 0.45 + 0.55 * max(dot(N, L), 0.0), fr = pow(1.0 - max(dot(N, v), 0.0), 3.0);
      vec3 col = mix(vec3(0.052, 0.049, 0.035), vec3(0.27, 0.262, 0.215), churn) * vL * dif * 1.5 + vec3(0.08, 0.085, 0.08) * fr * vL + vec3(0.6) * (pow(max(dot(N, normalize(L + v)), 0.0), 45.0) * cone * 0.9 + pow(max(dot(N, normalize(v + vec3(0.2, 1.0, 0.1))), 0.0), 30.0) * vL * 0.12);
      float al = clamp(vP.y * 9.0 + 0.35, 0.0, 0.97) * mix(0.95, 1.0, churn) * smoothstep(0.0, 0.12, uK + 0.02); gl_FragColor = vec4(col, al); }` });

// A sheet of water that comes through door d into room r and spreads from there. at(ray, ring) → a place on the floor for a reach R.
function fan(w, r, d, dir, rings, mat) {
  const ax = d.axis === 'x', in0 = 0.13, B = [r.x0 + in0, r.z0 + in0, r.x1 - in0, r.z1 - in0], F = (u, v) => (ax ? [d.px + dir.x * v, d.pz + u] : [d.px + u, d.pz + dir.z * v]), O = F(0, 0.15), pit = r.kind === 'pool' ? w.L.pool : null;
  const hit = (dx, dz) => { let t = 99; if (dx > 1e-4) t = Math.min(t, (B[2] - O[0]) / dx); if (dx < -1e-4) t = Math.min(t, (B[0] - O[0]) / dx); if (dz > 1e-4) t = Math.min(t, (B[3] - O[1]) / dz); if (dz < -1e-4) t = Math.min(t, (B[1] - O[1]) / dz); if (pit) for (let s = 0; s < t; s += 0.1) if (O[0] + dx * s > pit.x0 - 0.05 && O[0] + dx * s < pit.x1 + 0.05 && O[1] + dz * s > pit.z0 - 0.05 && O[1] + dz * s < pit.z1 + 0.05) { t = s; break; } return Math.max(0, t); };
  const th = Array.from({ length: RAYS + 1 }, (_, j) => (j / RAYS - 0.5) * Math.PI), W = (a) => (ax ? [dir.x * Math.cos(a), Math.sin(a)] : [Math.sin(a), dir.z * Math.cos(a)]);
  for (const [cx, cz] of [[B[0], B[1]], [B[2], B[1]], [B[0], B[3]], [B[2], B[3]]]) { const x = cx - O[0], z = cz - O[1], a = ax ? Math.atan2(z, x * dir.x) : Math.atan2(x, z * dir.z), j = Math.round((a / Math.PI + 0.5) * RAYS); if (j > 0 && j < RAYS) th[j] = a; } // a ray into every corner
  const rays = th.map((a) => { const [x, z] = W(a); return { x, z, max: hit(x, z), s: Math.sin(a) } }), ph = d.px * 1.7 + d.pz, n = RAYS + 1, P = new Float32Array(n * (rings + 1) * 3), I = [], g = new THREE.BufferGeometry(), fu = new Float32Array(n * (rings + 1) * 2);
  for (let i = 0; i < rings; i++) for (let j = 0; j < RAYS; j++) { const k = i * n + j; I.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); }
  const up = (V().crossVectors(V(rays[1].x, 0, rays[1].z), V(rays[RAYS >> 1].x, 0, rays[RAYS >> 1].z)).y > 0); if (!up) for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
  const nor = new Float32Array(P.length); for (let i = 1; i < nor.length; i += 3) nor[i] = 1; g.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('fu', new THREE.BufferAttribute(fu, 2)); g.setIndex(I); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 2; w.group.add(m);
  const edge = (j, R, rag) => { const q = rays[j], a = th[j]; return Math.min(q.max, R * (rag ? 1 + 0.16 * Math.sin(a * 5 + ph) + 0.1 * Math.sin(a * 11 + ph * 2) + 0.06 * Math.sin(a * 23 + ph) : 1)); };
  return { m, far: Math.max(...rays.map((q) => q.max)), edge, rays, O, outline: (R) => [F(-0.7, -0.2), ...rays.map((q, j) => { const e = Math.max(0.1, edge(j, R, true)); return [O[0] + q.x * e, O[1] + q.z * e]; }), F(0.7, -0.2)],
    set(R, y, H = null) { for (let j = 0; j < n; j++) { const q = rays[j], E = edge(j, R, true), s = (j / RAYS) * 2 - 1; for (let i = 0; i <= rings; i++) { const k = (i * n + j) * 3; let x, z, l = 0; if (i < 2) { [x, z] = F(0.72 * s, i ? 0.14 : -0.22); if (i) { x = clamp(x, B[0], B[2]); z = clamp(z, B[1], B[3]); } } else { l = E * ((i - 1) / (rings - 1)); x = O[0] + q.x * l; z = O[1] + q.z * l; } P[k] = x; P[k + 1] = y + (H ? H(l, E, q, j, i === rings) : 0); P[k + 2] = z; fu[(i * n + j) * 2] = q.s * (0.75 + l) * 0.9; fu[(i * n + j) * 2 + 1] = l; } } g.attributes.position.needsUpdate = true; g.attributes.fu.needsUpdate = true; if (H) g.computeVertexNormals(); } };
}

export const Flood = {
  // Everything behind the door comes out at once.
  flood(d, p) {
    const Z = d.drown, w = this.w; d.drown = null; w.nav?.reset(); if (Z.drained) return; Z.drained = true; for (const q of w.L.doors) if (q.door?.drown === Z) q.door.drown = null; const D = w.L.doors.find((q) => q.door === d), ax = D.axis === 'x', dir = ax ? V(Math.sign(D.px - Z.room.cx), 0, 0) : V(0, 0, Math.sign(D.pz - Z.room.cz)), P = this.pl, by = Math.hypot(P.pos.x - p.x, P.pos.z - p.z);
    if (by < 5) { this.rare('drowned'); this.s.log(by < 2.4 ? 'The door is ripped out of your hand. The whole room is water.' : 'A door bursts open. The whole room behind it was water.', 'bad'); P.kick = 1; } const a = this.a, y0 = Z.y0; d.stuck = 0; d.tide = true;
    a.burst({ f: 220, dur: 5, vol: 1, pos: p, brown: true, type: 'lowpass', ref: 6 }); a.burst({ f: 900, dur: 4.4, vol: 0.75, pos: p, ref: 6, sweep: 0.45 }); a.burst({ f: 90, dur: 1.2, vol: 1, pos: p, brown: true, type: 'lowpass', ref: 7 });
    const o = w.L.rooms[D.a === Z.room.id ? D.b : D.a], side = ax ? V(0, 0, 1) : V(1, 0, 0), T = 6, m = w.drownM?.get(Z), other = w.zoneAt(p.x + dir.x, y0 + 1, p.z + dir.z), S = fan(w, o, D, dir, 26, surgeMat()), at = V(D.px, y0, D.pz); S.m.renderOrder = 3; let t = 0, swept = false, gone = false;
    this.spreadWater(Z, D, dir, o);
    const drop = (l, a, b) => { const q = clamp((l - a) / (b - a)); return 1 - q * q * (3 - 2 * q); }, hAt = (k, l, E, tt) => k * ((0.3 + 1.05 * Math.exp(-tt * 2.4)) * drop(l, 0.2, 4.2) + 0.26 * drop(l, E * 0.5, E + 0.6) + 0.3 * Math.exp(-(((l - E) / 0.55) ** 2)) * Math.min(1, l) + 0.055 * Math.sin(l * 2.3 - tt * 10) + 0.035 * Math.sin(l * 5.3 - tt * 17));
    w.anims.push((dt) => {
      if (gone) return true; t += dt; const k = Math.max(0, 1 - t / T), K = k * k * (3 - 2 * k), R = 0.4 + 15 * (1 - Math.exp(-t * 0.85)); if (m) m.position.y = y0 + Math.max(0.02, 3.7 * k * k); Z.pour = k; surgeMat().uniforms.uK.value = k;
      S.set(R, y0 + 0.02, (l, E, q, j, last) => { const pile = q.max < R ? 0.5 * K * Math.exp(-(q.max - l) * 1.6) : 0, u = l > 0.1 ? Math.abs(q.s) * l : 0, e = clamp((u - 0.5) / (0.35 + l * 0.42)), h = hAt(K, l, E, t) * (1 - 0.72 * e * e * (3 - 2 * e) * Math.exp(-l * 0.16)) + pile + (0.03 + 0.05 * Math.min(1, l)) * K * (Math.sin(j * 0.7 + l * 4 + t * 9) + Math.sin(j * 0.37 - l * 6.3 + t * 13)); return Math.max(last && q.max > R ? -0.02 : 0.015, h); });
      const N = (this.lowFx ? 16 : 40) * K; for (let i = 0; i < N; i++) { const u = rnd(-0.7, 0.7), sp = rnd(4, 9) * (0.4 + 0.6 * k), low = Math.random() < 0.88; this.fx.add({ x: at.x + side.x * u, y: y0 + rnd(0, 0.35 + 1.5 * K * Math.exp(-t * 1.2)), z: at.z + side.z * u, vx: dir.x * sp + side.x * u * 3.2, vy: rnd(-0.2, 2.6), vz: dir.z * sp + side.z * u * 3.2, g: 9.8, life: rnd(0.5, 1.3), s0: low ? rnd(0.015, 0.05) : rnd(0.1, 0.24), s1: low ? 0.02 : rnd(0.4, 0.8), a: low ? 0.6 : 0.09, r: 0.17, gr: 0.17, b: 0.145, floor: y0 + 0.02, zone: low ? null : other }); }
      for (let i = 0; i < 9 * K; i++) { const j = (Math.random() * (RAYS + 1)) | 0, q = S.rays[j], e = S.edge(j, R, true); this.fx.add({ x: S.O[0] + q.x * e * 0.97, y: y0 + 0.15, z: S.O[1] + q.z * e * 0.97, vx: q.x * rnd(-1, 2.4), vy: rnd(0.8, 3.4) * (0.3 + K), vz: q.z * rnd(-1, 2.4), g: 9.8, life: rnd(0.4, 0.9), s0: rnd(0.015, 0.05), s1: rnd(0.02, 0.09), a: 0.45, r: 0.17, gr: 0.17, b: 0.145, floor: y0 + 0.02 }); }
      const rx = P.pos.x - at.x, rz = P.pos.z - at.z, al = rx * dir.x + rz * dir.z, sd = Math.abs(rx * side.x + rz * side.z), l = Math.hypot(rx, rz), h = hAt(K, l, R, t); this.dunk = Math.max(0, (this.dunk || 0) - dt);
      if (al > -0.8 && l < R && sd < 0.9 + al * 1.6 && Math.abs(P.pos.y - y0) < 1.2 && h > 0.06) {
        const F = 46 * Math.min(1, h * 1.4); P.vel.x += (dir.x * 0.8 + (rx / (l + 0.1)) * 0.35) * F * dt; P.vel.z += (dir.z * 0.8 + (rz / (l + 0.1)) * 0.35) * F * dt; this.s.raw('conductivity', 60 * dt, 'A room full of water'); this.s.warm(-8 * dt, 'Freezing water'); P.wetFeet = true; if (h > 0.5) this.lensWet(2.5 * dt);
        if (!swept && h > 0.26 && t > 0.12) { swept = true; P.tumble = 0; P.knock(2.6); this.dunk = 1.7; this.s.hurt(13, 'a wall of water'); this.s.raw('breathe', 20, 'Under the water'); this.s.log('It takes your legs away and pulls you under', 'bad'); a.burst({ f: 300, dur: 1.4, vol: 0.9, brown: true, type: 'lowpass' }); setTimeout(() => { if (!this.over && !this.s.dead) { this.coughT = 0; this.cough(); } }, 2300); } else if (swept && P.tumble <= 0 && h > 0.22 && Math.random() < dt * 0.6) { P.knock(1.2); this.s.hurt(4, 'a wall of water'); }
      }
      if (t > T + 0.4) { gone = true; Z.pour = 0; this.dunk = 0; if (m) m.position.y = y0 + 0.022; w.group.remove(S.m); S.m.geometry.dispose(); return true; } return false;
    });
  },
  // None of it disappears. It fills the next room ankle deep, goes under the doors, and thins out a few rooms on.
  spreadWater(Z, D, dir, o) {
    const w = this.w, L = w.L, seen = new Set([Z.room.id]), Q = [{ r: o, d: D, dir, n: 1, t0: 0.15 }], out = [Q[0]]; seen.add(o.id);
    for (const d of Z.room.doors[0]) { const r = L.rooms[d.a === Z.room.id ? d.b : d.a]; if (d === D || seen.has(r.id) || d.secret || d.sill) continue; seen.add(r.id); const s = { r, d, dir: d.axis === 'x' ? V(Math.sign(d.px - Z.room.cx), 0, 0) : V(0, 0, Math.sign(d.pz - Z.room.cz)), n: 2, t0: 1.5 }; Q.push(s); out.push(s); }
    while (Q.length) { const q = Q.shift(); if (q.n >= 3) continue; const from = V(q.d.px, 0, q.d.pz); for (const d of q.r.doors[0]) { const r = L.rooms[d.a === q.r.id ? d.b : d.a]; if (!r || seen.has(r.id) || d.secret || d.sill || d.door?.secretly) continue; seen.add(r.id); const s = { r, d, dir: d.axis === 'x' ? V(Math.sign(d.px - q.r.cx), 0, 0) : V(0, 0, Math.sign(d.pz - q.r.cz)), n: q.n + 1, t0: q.t0 + Math.hypot(d.px - from.x, d.pz - from.z) / (q.n === 1 ? 5 : 1.5) + (d.door && !d.door.open ? 1.4 : 0.2) }; Q.push(s); out.push(s); } }
    const S = out.map((q) => { const z = w.zones.get(q.r.id * 2), A = (q.r.x1 - q.r.x0) * (q.r.z1 - q.r.z0), full = q.n === 1 ? A < 170 : q.n === 2 && A < 70, h = [0, 0.075, 0.052, 0.038][q.n]; if (!z || z.flood || z.is === 'frozen' || z.is === 'secret') return null; const f = fan(w, q.r, q.d, q.dir, full ? 6 : 4, mats.flood), R1 = full && q.r.kind !== 'pool' ? f.far * 1.6 : Math.min(f.far * 1.6, [0, 9, 5.5, 3][q.n]); f.m.visible = false; f.m.zone = z; return { ...q, z, f, h, full: full && q.r.kind !== 'pool', R1, v: [0, 9, 2.2, 0.9][q.n], y: w.areas.find((a) => a.zone === z)?.y ?? 0 }; }).filter(Boolean); let t = 0; this.tide = S;
    w.anims.push((dt) => { t += dt; let busy = false; for (const s of S) { if (s.done) continue; busy = true; const k = t - s.t0; if (k < 0) continue; const R = s.R1 * (1 - Math.exp((-k * s.v) / s.R1)); s.f.m.visible = true; s.f.set(R, s.y + Math.min(s.h, 0.02 + (s.h - 0.02) * (R / s.R1)));
      if (R > s.R1 * 0.97) { s.done = true; s.f.set(s.R1, s.y + s.h); s.f.m.geometry.computeBoundingSphere(); s.f.m.frustumCulled = true; if (s.full) { s.z.shallow = Math.max(s.z.shallow || 0, s.h); for (const h of w.hazards) if (h.type === 'fire' && h.zone === s.z) h.life = Math.min(h.life, 0.4); } else { const l = s.f.outline(s.R1); wetPoly(w, 'flood', l, s.y); w.hazards.push({ type: 'puddle', x: s.f.O[0], y: s.y, z: s.f.O[1], r: s.R1 * 0.6, poly: [l], zone: s.z, wide: true, run: true }); } } } return !busy; });
  },
  // After it has drained the ceiling goes on raining, less and less.
  soddenTick(dt) {
    for (const q of this.w.sodden || []) { const z = q.z; if (!z.drained) continue; q.t = (q.t || 0) + dt; const P = this.pl.pos, near = P.x > z.x0 - 7 && P.x < z.x1 + 7 && P.z > z.z0 - 7 && P.z < z.z1 + 7 && P.y < z.y1; if (!near) continue; const inside = this.zone === z; q.n = (q.n || 0) + dt * (this.lowFx ? 0.5 : 1) * (13 + 45 * Math.exp(-q.t / 40)) * (z.pour > 0.5 ? 0 : 1);
      while (q.n >= 1) { q.n--; const e = Math.random() < 0.55 ? q.at[(Math.random() * q.at.length) | 0] : null, x = e ? e[0] : rnd(z.x0 + 0.2, z.x1 - 0.2), Q = { x, z: e ? e[1] : rnd(z.z0 + 0.2, z.z1 - 0.2) }; this.fx.add({ x, y: q.top - 0.03, z: Q.z, g: 9.8, life: 2, s0: 0.022, s1: 0.024, a: 0.5, r: 0.15, gr: 0.165, b: 0.155, floor: z.y0 + 0.03, onEnd: (f) => { if (this.over) return; if (inside && Math.random() < 0.25) this.a.drip(f); if (Math.random() < 0.6) this.w.ripples?.add(f.x, z.y0 + 0.03, f.z, rnd(0.12, 0.34)); for (let i = 0; i < 2; i++) this.fx.add({ x: f.x, y: z.y0 + 0.035, z: f.z, vx: rnd(-0.6, 0.6), vy: rnd(0.4, 1.4), vz: rnd(-0.6, 0.6), g: 9.8, life: 0.25, s0: 0.01, s1: 0.006, a: 0.4, r: 0.15, gr: 0.165, b: 0.155 }); } }); }
      if (inside) { this.s.raw('conductivity', 2.2 * dt, 'Water dripping from everything'); if (P.y < z.y0 + 0.3) this.pl.wetFeet = true; this.s.say('sodden', 'It is still running off the walls and the ceiling. Everything in here is mud.', 90); if (this.pl.pitch > 0.6 && Math.random() < dt * 1.2) { this.gulp(0.25, true); this.lensWet(0.06); } }
    }
  },
};

// Everything in the room has been under water for years: dark, slick, streaked with silt, mud on whatever faces up.
export function soak(w) {
  const wet = new Map(), wetOf = (m) => { if (!m.userData.opts) return m; if (!wet.has(m)) wet.set(m, patch(m.clone(), { ...m.userData.opts, wet: 1 })); return wet.get(m); };
  for (const z of w.zones.values()) if (z.is === 'drowned') {
    const R = new Rng((w.L.seed | 0) * 61 + 3), a = w.areas.find((q) => q.zone === z), box = [z.x0 + 0.13, z.z0 + 0.13, z.x1 - 0.13, z.z1 - 0.13], top = a.y + w.topAt(a, z.room.cx, z.room.cz); for (const m of w.meshes) if (m.userData.zone === z.key) m.material = wetOf(m.material);
    const D = V(), at = [], n = 260, g = new THREE.SphereGeometry(0.009, 7, 6).scale(1, 1.5, 1), I = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ color: 0x8b938c, roughness: 0.04, metalness: 0.15, transparent: true, opacity: 0.42, depthWrite: false }), { dyn: 1, dust: 0 }), n), M4 = new THREE.Matrix4(); for (let i = 0; i < n; i++) { const x = R.range(box[0], box[2]), q = R.range(box[1], box[3]), s = R.range(0.5, 1.5); at.push([x, q]); I.setMatrixAt(i, M4.makeScale(s, s * R.range(0.8, 1.6), s).setPosition(D.set(x, top - 0.012, q))); } I.zone = z; I.frustumCulled = false; I.renderOrder = 2; w.group.add(I);
    for (let i = R.int(5, 8); i > 0; i--) { const c = R.chance(0.6), x = c ? R.pick([box[0] + 0.5, box[2] - 0.5]) + R.range(-0.2, 0.2) : R.range(box[0] + 0.6, box[2] - 0.6), q = c ? R.range(box[1] + 0.5, box[3] - 0.5) : R.pick([box[1] + 0.5, box[3] - 0.5]); if (w.solidAt(a, x, q)) continue; const m = slimeMesh('slimeB', R, R.range(0.4, 0.95)); m.position.set(x, z.y0 + 0.004, q); w.group.add(m); w.hazards.push({ type: 'puddle', x, y: z.y0, z: q, r: 0.4, zone: z, wide: true, run: true, murk: 'silt' }); }
    flotsam(w, R, box, z.y0 + 0.024, 16, MAKE); (w.sodden ??= []).push({ z, at, top });
  }
}
