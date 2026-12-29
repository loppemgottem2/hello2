// Moving water: the current on a floor, what sprays out of a pipe, pools in doorways, still water, and what all of it does to your face.
import { wetPoly } from './wet.js';
import * as THREE from 'three';
import { clamp, damp, dist2, rnd, Rng } from './util.js';
import { mats } from './textures.js';
import { bigBug } from './perils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), N2 = 'float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }';

export function waterMats(mats, wet, glow) {
  // A current is seen by what its surface does to the light, not by lines drawn on it: a moving height field, lit like water.
  mats.flow = new THREE.ShaderMaterial({ uniforms: { ...wet }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec2 fs; attribute vec4 fd; varying vec2 vS; varying vec4 vD; varying vec3 vP; varying float vL; uniform float uT, uPower, fInt; uniform vec3 uDyn, fPos, fDir; ${glow}
      void main() { vS = fs; vD = fd; vP = position; vL = lit(position); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vS; varying vec4 vD; varying vec3 vP; varying float vL; uniform float uT, fInt; uniform vec3 fPos, fDir; ${N2}
      float H(vec2 p) { float b = n(p * vec2(0.9, 2.3) + 7.0) - 0.5; p.y += b * 0.22; return n(vec2(p.x * 1.7 - uT * 1.25, p.y * 4.6)) * 0.55 + n(vec2(p.x * 3.9 - uT * 2.3, p.y * 9.0 + b)) * 0.3 + n(vec2(p.x * 9.0 - uT * 3.6, p.y * 19.0)) * 0.12; }
      void main() {
        vec2 q = vec2(vS.x, vS.y * vD.z); float e = abs(vS.y) + (n(vec2(vS.x * 1.7, vS.y + 3.0)) - 0.5) * 0.5 + (n(vec2(vS.x * 6.0, vS.y * 3.0)) - 0.5) * 0.16, edge = smoothstep(1.0, 0.62, e); if (edge < 0.01) discard;
        float a = H(q), gx = (H(q + vec2(0.03, 0.0)) - a) / 0.03, gy = (H(q + vec2(0.0, 0.02)) - a) / 0.02; vec2 t = normalize(vD.xy); vec3 N = normalize(vec3(-(t.x * gx - t.y * gy) * 0.075, 1.0, -(t.y * gx + t.x * gy) * 0.075));
        vec3 v = normalize(cameraPosition - vP), L = fPos - vP; float d = length(L); L /= d; float cone = fInt * smoothstep(0.86, 0.985, dot(-L, fDir)) / (1.0 + d * d * 0.1);
        float sp = pow(max(dot(N, normalize(L + v)), 0.0), 220.0) * cone * 1.3 + pow(max(dot(N, normalize(v + vec3(0.25, 1.0, 0.15))), 0.0), 90.0) * vL * 0.05, fr = 0.03 + 0.5 * pow(1.0 - max(dot(N, v), 0.0), 4.0);
        float body = edge * vD.w * 0.66, film = edge * (0.1 + 0.16 * smoothstep(0.35, 0.75, a)); body = 1.0 - (1.0 - body) * (1.0 - film); vec3 col = vec3(0.036, 0.04, 0.034) * (0.55 + a * 0.7) * (vL * 1.2 + 0.01) + vec3(0.07, 0.078, 0.074) * fr * vL;
        float g = clamp(sp, 0.0, 1.0) * edge, o = 1.0 - (1.0 - body) * (1.0 - g); if (o < 0.008) discard; gl_FragColor = vec4((col * body * (1.0 - g) + vec3(0.62, 0.65, 0.6) * g) / o, o * min(1.0, vD.w * 4.0 + 0.75)); }` });
  // Water in the air has almost no colour of its own: dark at the edges, clear in the middle, a few hard glints. uK: how far it gets before something is in its way.
  mats.stream = new THREE.ShaderMaterial({ uniforms: { ...wet, uF: { value: 1 }, uK: { value: 2 }, uC: { value: new THREE.Color(0.15, 0.17, 0.165) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 st; varying vec4 vS; varying float vL; uniform float uT, uPower, fInt; uniform vec3 uDyn, fPos, fDir; ${glow}
      void main() { vS = st; vL = lit(position); vec3 p = position; float k = st.z * st.z * (1.0 - st.w * 0.6); p.x += sin(st.x * 5.0 - uT * 9.0) * 0.022 * k; p.z += cos(st.x * 4.3 - uT * 7.7) * 0.022 * k; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying vec4 vS; varying float vL; uniform float uT, uF, uK; uniform vec3 uC; ${N2}
      void main() { if (vS.z > uK) discard; float x = vS.x * 6.0 - uT * 18.0, u = abs(vS.y), a0 = n(vec2(x, vS.y * 1.6)), a1 = n(vec2(x * 2.7 + 9.0, vS.y * 4.0)); float murk = step(uC.b, 0.09);
        float shape = smoothstep(1.0, 0.7, u + (a0 - 0.5) * 0.5) * smoothstep(1.02, 0.7, vS.z * (vS.w > 0.5 ? 1.0 : 0.72)) * clamp(uF * 1.2, 0.0, 1.3); float rim = smoothstep(0.25, 0.85, u), gl = pow(a0 * a1, 3.0) * 5.0 * smoothstep(0.7, 0.1, u);
        float a = shape * mix(mix(0.16, 0.34, rim) + 0.16 * a1, 0.55 + 0.25 * a1, murk) * mix(1.0, 0.62, vS.w); vec3 c = uC * mix(1.0, 0.45, rim) * (vL * 1.1 + 0.01) + vec3(0.6, 0.64, 0.62) * gl * vL * mix(0.55, 0.12, murk); a = clamp(a + gl * vL * 0.35 * shape, 0.0, 1.0); if (a < 0.01) discard; gl_FragColor = vec4(c, a); }` });
}

// The current as a strip of floor: pts along its way, wd half its width, body(t) how much of its own colour it shows there.
export function current(w, pts, wd, body) {
  const P = [], S = [], D = [], I = [], n = pts.length, ph = pts[0].x * 3.1 + pts[0].z; let d = 0;
  pts.forEach((p, i) => { const q = pts[Math.min(n - 1, i + 1)], o = pts[Math.max(0, i - 1)], t = V(q.x - o.x, 0, q.z - o.z).normalize(), f = i / (n - 1), B = body(f, p); if (i) d += p.distanceTo(o); const k = wd * (1 + 0.24 * Math.sin(d * 1.3 + ph) + 0.12 * Math.sin(d * 3.1 + ph * 2)) * Math.min(1, 0.35 + (1 - f) * 7); for (let j = 0; j <= 6; j++) { const u = j / 3 - 1, r = k * (1 + 0.14 * Math.sin(d * 2.1 + (u > 0 ? 1 : 4))); P.push(p.x - t.z * u * r, p.y, p.z + t.x * u * r); S.push(d, u); D.push(t.x, t.z, r, B); if (i && j) { const c = i * 7 + j; I.push(c - 8, c - 1, c - 7, c - 7, c - 1, c); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('fs', new THREE.Float32BufferAttribute(S, 2)); g.setAttribute('fd', new THREE.Float32BufferAttribute(D, 4)); g.setIndex(I); const m = new THREE.Mesh(g, mats.flow); m.renderOrder = 3; w.group.add(m); const e = (i, j) => { const c = (i * 7 + 3) * 3, q = (i * 7 + j) * 3; return [P[c] + (P[q] - P[c]) * 0.9, P[c + 2] + (P[q + 2] - P[c + 2]) * 0.9]; }; wetPoly(w, 'flow', [...pts.map((_, i) => e(i, 0)), ...pts.map((_, i) => e(n - 1 - i, 6))], pts[0].y); return m;
}
export const smooth = (l, k = 4) => { const c = new THREE.CatmullRomCurve3(l, false, 'centripetal'); return c.getPoints(Math.max(6, Math.round(c.getLength() * k))); };
// Somewhere in room o the water can run to from A without falling off anything or passing under too much furniture.
export function runTo(w, R, o, A, dir, y, min, max) {
  const a = w.areas.find((q) => q.room === o && Math.abs(q.y - y) < 0.1); let best = null; if (!a) return null;
  for (let i = 0; i < 26; i++) {
    const th = Math.atan2(dir.z, dir.x) + R.range(-1.15, 1.15), l = R.range(min, max), E = V(A.x + Math.cos(th) * l, y + 0.03, A.z + Math.sin(th) * l); if (E.x < o.x0 + 0.7 || E.x > o.x1 - 0.7 || E.z < o.z0 + 0.7 || E.z > o.z1 - 0.7) continue;
    const s = V(-Math.sin(th), 0, Math.cos(th)), b1 = R.range(-0.24, 0.24) * l, b2 = -b1 * R.range(0.3, 1.1), p = [A.clone(), A.clone().addScaledVector(dir, 0.5), A.clone().lerp(E, 0.45).addScaledVector(s, b1), A.clone().lerp(E, 0.75).addScaledVector(s, b2), E].map((q) => q.setY(y + 0.03)); let bad = 0; const L = smooth(p);
    for (const q of L) { if (q.x < o.x0 + 0.5 && q.distanceTo(A) > 1 || q.x > o.x1 - 0.5 && q.distanceTo(A) > 1 || q.z < o.z0 + 0.5 && q.distanceTo(A) > 1 || q.z > o.z1 - 0.5 && q.distanceTo(A) > 1) bad += 3; if (w.solidAt(a, q.x, q.z)) bad++; if (Math.abs(w.groundAt(q.x, q.z, y + 0.3).y - y) > 0.08) bad += 40; }
    if (bad < 30 && (!best || bad < best.bad)) best = { bad, pts: L, end: E };
  } return best;
}

// Pools that lie right in a doorway.
export function doorPools(w, skin, haz) {
  const R = new Rng((w.L.seed | 0) * 41 + 9), ds = R.shuffle(w.L.doors.filter((d) => !d.sill && !d.secret && !d.drown && !w.grating(d) && d.a !== w.L.spawn && d.b !== w.L.spawn)); let n = R.int(1, 3);
  for (const d of ds) {
    if (!n) break; const y = d.level ? w.areas.find((a) => a.room.id === d.a && a.level === d.level)?.y : 0; if (y === undefined) continue; const ax = d.axis === 'x', P = (u, v) => (ax ? [d.px + v, d.pz + u] : [d.px + u, d.pz + v]), za = w.zoneAt(...((p) => [p[0], y + 1, p[1]])(P(0, 0.6))), zb = w.zoneAt(...((p) => [p[0], y + 1, p[1]])(P(0, -0.6)));
    if (!za || !zb || [za, zb].some((z) => z.flood || z.shallow || ['drowned', 'frozen', 'burnt', 'stream', 'falls'].includes(z.is)) || [0.5, 1.1, -0.5, -1.1].some((v) => Math.abs(w.groundAt(...P(0, v), y + 0.3).y - y) > 0.05)) continue; n--;
    const kind = R.weighted({ water: 6, clear: 3, oil: 1, sewage: 1 }), [m, h] = { water: ['flood', 'puddle'], clear: ['floodC', 'puddle'], oil: ['floodO', 'oil'], sewage: ['floodS', 'sewage'] }[kind], L1 = R.range(0.55, 1.15), L2 = R.range(0.55, 1.15), ph = R.range(0, 6), l = [];
    for (let i = 0; i < 80; i++) { const t = (i / 80) * 6.283, c = Math.cos(t), s = Math.sin(t), k = 1 + 0.13 * Math.sin(t * 3 + ph) + 0.08 * Math.sin(t * 7 + ph * 2) + 0.04 * Math.sin(t * 13 + ph), v = c * (c > 0 ? L1 : L2) * k, W = 0.62 + 0.4 * clamp((Math.abs(v) - 0.2) / 0.4); l.push(P(s * Math.min(0.7 * k, W), v)); }
    skin(w, za, m, l, y + 0.019); haz({ type: h, x: d.px, y, z: d.pz, r: 0.9, poly: [l], zone: za, liquid: kind, wide: true, run: true }); (w.doorPools ??= []).push({ x: d.px, y, z: d.pz, kind });
  }
}

export const Water = {
  // k: how much lands on the eyes now. muck: 1 for sewage, 0 for clean water, which washes the rest off.
  lensWet(k, muck = 0) { for (const q of this.strokes || []) if (q) q.k = Math.max(0, q.k - k * 2.2); this.lens = Math.min(1, (this.lens || 0) + k); this.muck = clamp((this.muck || 0) + (muck ? k * 1.5 : -k * 1.3)); },
  // Something in front of you worth a punch comes before a wet face.
  busyFront() {
    const { pl, w } = this, e = pl.eyePos, f = pl.fwd, to = (x, y, z, r, k) => { const d = V(x - e.x, y - e.y, z - e.z), l = d.length(); return l < r && d.dot(f) > l * k; }; if (bigBug(this, 2.2)) return true;
    if (this.ent.state === 'hunt' && this.ent.pos.distanceTo(pl.pos) < 3.5) return true; if (this.someone?.()) return true;
    if (w.critters.some((c) => !c.dead && !c.held && !c.in && to(c.x, c.y + 0.05, c.z, 2.5, 0.8)) || w.hazards.some((h) => !h.done && (h.type === 'bat' ? to(h.p.x, h.p.y, h.p.z, 2.5, 0.7) : (h.type === 'web' || h.type === 'eggs' && !h.dead) && to(h.x, h.type === 'web' ? e.y : h.y, h.z, 2.4, 0.8)))) return true;
    const r = this.aim(2.8), c = r?.c; return !!c && !!(c.boards || c.door?.lock || c.volt || c.bucket || c.weak || c.barrel?.kind === 'boom' || this.spotAt(r) || (w.panel && !w.powerCut && r.p.distanceTo(w.panel.p) < 0.6));
  },
  // A hand across the eyes takes the drops with it, a stroke at a time.
  wipeWet() {
    if (!(this.lens > 0.05) || this.lensUnder || this.busyFront()) return false; this.hitT = 0.3; this.pl.body.play('eat', 0.32); this.lens = Math.max(0, this.lens * 0.8 - 0.26); if (this.lens < 0.08) this.lens = 0;
    const L = (this.strokes ??= []), n = (this.strokeN = ((this.strokeN ?? -1) + 1) % 3); L[n] = { y: [0.62, 0.32, 0.86][n] + rnd(-0.05, 0.05), x: 0, k: 1, d: Math.random() < 0.5 ? 1 : -1 }; this.a.burst({ f: 620, dur: 0.18, vol: 0.12, wet: 0, a: 0.05 }); return true;
  },
  lensTick(dt, u, under) { const F = this.hud.face; if (F.rinsed) { F.rinsed = false; this.lensWet(0.6); } if (this.lensUnder && !under) this.lensWet(0.85); this.lensUnder = under; this.lens = Math.max(0, (this.lens || 0) - dt * (0.05 + 0.12 * (this.lens || 0))); if (!this.lens) this.muck = 0; u.wet.value = under ? 0 : damp(u.wet.value, this.lens, 9, dt); u.muck.value = this.muck || 0; for (let i = 0; i < 3; i++) { const q = this.strokes?.[i], v = u.stroke.value[i]; if (!q || q.k <= 0) { v.z = 0; continue; } q.x = Math.min(1.2, q.x + dt * 6); q.k = this.lens || u.wet.value > 0.015 ? q.k : 0; v.set(q.y, q.x, q.k, q.d); } },
  // Head back, mouth open, under a leak.
  gulp(n, drop) {
    const s = this.s; if (this.gagT > s.time) return; this.gulped = (this.gulped || 0) + n; s.raw('thirst', -n * 5); this.gut.pee = Math.min(99, this.gut.pee + n * 1.6); if (drop || s.time > (this.gulpN || 0)) { this.gulpN = s.time + 0.9; this.a.swallow(); } s.say('rainm', 'You catch the water in your mouth. It tastes of rust.', 25, 'good'); if (Math.random() < n * 0.006) this.ill({ gut: 1 });
    if (this.gulped > 6) { this.gulped = 2.5; this.gagT = s.time + 3.5; s.raw('breathe', 24, 'Choking on water'); s.hurt(2, 'choking on water'); s.log('It goes down the wrong way. You choke on it.', 'bad'); this.coughT = 0; this.cough(); this.pl.kick = 0.9; }
  },
  // Water that hits you does not pass through you: it breaks on you, runs off, and the stream ends there.
  soaked(l, dt, al) {
    const { pl, fx } = this, P = pl.pos, d = l.d, flat = Math.hypot(d.x, d.z), c = l.sewage ? [0.17, 0.11, 0.045] : [0.15, 0.17, 0.165], F = l.flow, y1 = flat > 0.2 ? clamp(l.p.y + d.y * al - 0.08 * al * al, P.y + 0.3, P.y + 1.62) : P.y + pl.eyePos.y - P.y + 0.1; l.hit = 0.15; l.bn = (l.bn || 0) + dt * (l.kind === 'jet' ? 90 : l.kind === 'spray' ? 46 : 38) * F * (this.lowFx ? 0.4 : 1);
    while (l.bn >= 1) { l.bn--; const jet = l.kind === 'jet', q = rnd(-0.16, 0.16), px = P.x - d.x * 0.24 - d.z * q, pz = P.z - d.z * 0.24 + d.x * q, a = rnd(6.28), o = flat > 0.2 ? rnd(0.3, jet ? 3 : 1.5) : rnd(0.4, 1.3), run = Math.random() < 0.3; fx.add({ x: flat > 0.2 ? px : P.x + Math.cos(a) * 0.2, y: run ? rnd(P.y + 0.3, y1) : y1 + rnd(-0.12, 0.12), z: flat > 0.2 ? pz : P.z + Math.sin(a) * 0.2, vx: run ? 0 : -d.x * o + Math.cos(a) * rnd(0.3, jet ? 2 : 1.1), vy: run ? -0.4 : rnd(-0.2, jet ? 2.2 : 1.4), vz: run ? 0 : -d.z * o + Math.sin(a) * rnd(0.3, jet ? 2 : 1.1), g: 9.8, life: 1.4, s0: rnd(0.012, 0.03), s1: 0.012, a: 0.5, r: c[0], gr: c[1], b: c[2], floor: l.floor }); }
    const f = pl.fwd, face = flat > 0.2 ? -(f.x * d.x + f.z * d.z) / flat * (y1 > P.y + 1 ? 1 : 0.4) : 0.35 + Math.max(0, f.y); if (face > 0.1) this.lensWet(face * dt * (l.kind === 'jet' ? 3 : 1.8), l.sewage ? 1 : 0); l.m && (l.cut = flat > 0.2 ? clamp((al - 0.2) / Math.max(0.3, l.kind === 'jet' ? l.reach : Math.sqrt(Math.max(0.1, (l.p.y - l.floor) / 4.9)) * 3.2 * flat), 0.03, 1) : Math.sqrt(clamp((l.p.y - y1) / Math.max(0.3, l.p.y - l.floor), 0.01, 1)));
  },
};
// Where a leak lands: rings on the water, a small crown now and then.
export function lands(w, g, l, q, drip) {
  if (l.pooled === undefined) l.pooled = w.hazards.filter((h) => ['puddle', 'sewage', 'waste', 'oil', 'acid'].includes(h.type) && Math.abs(h.y - l.floor) < 0.5 && dist2(h.x, h.z, l.p.x, l.p.z) < 5);
  const Z = l.area?.zone, deep = Z && (Z.flood || Z.shallow) && Math.abs(l.floor - (Z.y0 + (Z.flood || Z.shallow))) < 0.12; if (!deep && !l.pooled.some((h) => dist2(h.x, h.z, q.x, q.z) < h.r * 1.05)) return;
  const t = g.s.time; if (t < (l.rpN || 0)) return; l.rpN = t + (drip ? 0 : l.kind === 'jet' || l.kind === 'fall' ? 0.05 : 0.085); w.ripples?.add(q.x, l.floor + 0.012, q.z, drip ? rnd(0.3, 0.55) : rnd(0.14, 0.46));
  if (g.lowFx && !drip) return; const c = l.sewage ? [0.17, 0.11, 0.045] : [0.17, 0.19, 0.185], n = drip ? 5 : 3, up = drip ? 1.5 : l.kind === 'fall' || l.kind === 'jet' ? 2.1 : 1.4; for (let i = 0; i < n; i++) { const a = rnd(6.28), o = rnd(0.25, 0.75); g.fx.add({ x: q.x, y: l.floor + 0.015, z: q.z, vx: Math.cos(a) * o, vy: rnd(0.5, up), vz: Math.sin(a) * o, g: 9.8, life: 0.5, s0: rnd(0.008, 0.017), s1: 0.007, a: 0.5, r: c[0], gr: c[1], b: c[2], floor: l.floor }); }
}
