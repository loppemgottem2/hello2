// First-person controller and the body you can see when you look down.
import * as THREE from 'three';
import { mats, nearMat } from './textures.js';
import { WATER_Y, H } from './layout.js';
import { clamp, damp, lerp, rnd } from './util.js';
import { GUN } from './guns.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const STAND = 1.64, CROUCH = 0.92, PRONE = 0.36;
// Takes a model that will not be used again out of the game and out of the graphics memory.
export function junk(o) { if (!o) return; o.removeFromParent(); o.traverse((m) => m.geometry?.dispose()); }
export function nearify(o) { o.traverse((m) => { if (m.isMesh) { m.material = nearMat(m.material); m.frustumCulled = false; } }); return o; }

export class Player {
  constructor(world, cam, surv, audio) {
    Object.assign(this, { w: world, cam, s: surv, a: audio });
    this.pos = V(); this.vel = V(); this.yaw = 0; this.pitch = 0; this.eye = STAND; this.r = 0.28;
    this.ground = true; this.surface = 'concrete'; this.fallTop = 0; this.bob = 0; this.stepAcc = 0; this.tumble = 0; this.roll = 0; this.kick = 0;
    this.slow = 1; this.held = 0; this.out = null; this.asleep = false; this.walk = 0; this.eyePos = V(); this.fwd = V(0, 0, -1); this.body = new Body(this);
  }
  get inPool() { const p = this.w.L.pool; return this.pos.x > p.x0 && this.pos.x < p.x1 && this.pos.z > p.z0 && this.pos.z < p.z1; }
  knock(t = 1.3) { if (this.tumble <= 0) { this.tumble = t; this.tumbleMax = t; this.tumbleDir = Math.random() < 0.5 ? -1 : 1; } }
  update(dt, inp) {
    const s = this.s, w = this.w, p = this.pos;
    if (this.asleep) inp.lookX = inp.lookY = 0;
    this.yaw -= inp.lookX; this.pitch = clamp(this.pitch - inp.lookY, -1.5, 1.5); inp.lookX = inp.lookY = 0;
    this.tumble = Math.max(0, this.tumble - dt);
    const down = this.tumble > 0, stuck = this.held > 0; this.held = Math.max(0, this.held - dt);
    let mx = inp.mx, mz = inp.mz; const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
    if (down || stuck) mx = mz = 0;
    this.crouch = inp.crouch || inp.prone; this.prone = !!inp.prone && !this.inPool && !this.onLad; { const top = this.prone ? 0.52 : this.crouch ? 1.05 : 1.74; if (top > (this.tallNow || 1.74) + 0.05 && this.ground) { const up = w.ray(V(p.x, p.y + 0.3, p.z), V(0, 1, 0), top - 0.28); if (up) { this.crouch = true; this.prone = this.tallNow < 0.8 || up.t < 0.75; } } this.tallNow = this.prone ? 0.52 : this.crouch ? 1.05 : 1.74; } const wantRun = inp.run && ml > 0.3 && !this.crouch && s.v.energy < 97 && s.limp < 0.5;
    if (p.y < -0.6) { const q = w.L.pool; p.x = clamp(p.x, q.x0 + 0.24, q.x1 - 0.24); p.z = clamp(p.z, q.z0 + 0.24, q.z1 - 0.24); } // the shaft has no way out but up
    const swim = this.inPool && p.y + 1.15 < WATER_Y; this.swim = swim; this.under = this.inPool && this.eyePos.y < WATER_Y - 0.02;
    this.running = wantRun && !swim && this.ground; this.moving = ml > 0.1 && !down && !stuck;
    let sp = this.prone ? 0.62 : this.crouch ? 1.25 : wantRun ? 4.5 : 2.35; sp *= 1 - 0.5 * s.limp; sp *= 1 - 0.25 * clamp((s.v.energy - 60) / 40); sp *= this.slow * (this.gait ?? 1) * (this.haul ?? 1);
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); let wx = (mx * cy + mz * sy) * sp, wz = (-mx * sy + mz * cy) * sp;

    // ladders
    let lad = null;
    for (const l of w.ladders) if (Math.hypot(p.x - l.x, p.z - l.z) < 0.62 && p.y > l.y0 - 1.2 && p.y < l.y1 - 0.05) lad = l;
    const toward = lad ? (wx * lad.into.x + wz * lad.into.z) : 0;
    if (this.pull) { // up over the edge first, then onto the floor
      const q = this.pull; q.t = Math.min(1, q.t + dt / q.T); const up = clamp(q.t / 0.7), on = clamp((q.t - 0.45) / 0.55), k = up * up * (3 - 2 * up), m = on * on * (3 - 2 * on);
      p.set(q.a.x + (q.b.x - q.a.x) * m, q.a.y + (q.b.y - q.a.y) * k, q.a.z + (q.b.z - q.a.z) * m); this.vel.set(0, 0, 0); this.onLad = false; this.fallTop = p.y; if (q.t >= 1) { this.pull = null; this.ground = true; }
    } else if (lad && !down && (toward > 0.25 || (this.onLad && Math.abs(toward) > 0.05) || (this.onLad && !this.ground) || (swim && inp.jump))) {
      this.onLad = true;
      const top = lad.sub ? 0 : H;
      let v = toward > 0.1 || inp.jump ? 1.5 : toward < -0.1 || this.crouch ? -1.6 : 0;
      if (this.pitch < -0.7 && toward > 0.1 && p.y > lad.y0 + 0.5 && p.y > top - 0.3) v = 1.5;
      p.y += v * dt; this.vel.set(0, 0, 0); p.x = damp(p.x, lad.x, 8, dt); p.z = damp(p.z, lad.z, 8, dt); this.fallTop = p.y;
      this.stepAcc += Math.abs(v) * dt; if (this.stepAcc > 0.4) { this.stepAcc = 0; this.a.step('metal', 0.8); }
      if (p.y >= top) { p.y = top + 0.02; p.x += lad.into.x * 0.85; p.z += lad.into.z * 0.85; this.onLad = false; }
      const g = w.groundAt(p.x, p.z, p.y); if (v < 0 && p.y <= g.y) { p.y = g.y; this.onLad = false; }
    } else {
      this.onLad = false;
      if (swim) this.swimStep(dt, inp, mx, mz, sp, lad); else {
        let acc = this.ground || this.sink ? (this.slipT > 0 ? 1.2 : 11) : 2.2; this.slipT = Math.max(0, (this.slipT || 0) - dt);
        if (this.ice) acc *= 0.13; this.vel.x = damp(this.vel.x, wx, acc, dt); this.vel.z = damp(this.vel.z, wz, acc, dt);
        if (inp.jump && (this.ground || this.sink) && !down && !stuck && !this.crouch && s.v.energy < 96) { this.vel.y = 4.5 * (1 - 0.35 * s.limp); this.ground = false; this.sink = null; this.leap = true; s.raw('energy', 3); this.a.grunt(0.35); this.fallTop = p.y; }
        this.vel.y -= 12.5 * dt;
      }
      this.integrate(dt);
    }
    // Swim against any side of the pool and you climb out. No jumping, no ladder.
    const e = swim && !this.pull && !this.onLad && !down && !stuck && this.eyePos.y > WATER_Y - 0.4 ? this.edge(wx, wz) : null;
    if (e) { this.edgeT = (this.edgeT || 0) + dt; if (this.edgeT > 0.2) { this.edgeT = 0; this.pull = { a: p.clone(), b: e, t: 0, T: 0.55 + 0.6 * clamp((s.v.energy - 50) / 50) }; s.raw('energy', 3); this.a.splash(0.5); this.a.grunt(0.3); } } else this.edgeT = 0;

    // camera
    const target = this.out !== null ? STAND + (0.24 - STAND) * this.out : down ? 0.38 : this.prone && !swim ? PRONE : this.crouch && !swim ? CROUCH : STAND; this.eye = damp(this.eye, target, down ? 9 : 8, dt);
    const spd = Math.hypot(this.vel.x, this.vel.z); this.walk = damp(this.walk, this.ground && this.moving ? spd : 0, 8, dt);
    this.bob += spd * dt * (this.crouch ? 3.4 : this.running ? 2.35 : 2.9);
    const limp = Math.max(s.limp, this.hop || 0), b = Math.sin(this.bob * 2) * 0.02 * Math.min(1, this.walk / 2) - (limp * 0.075 * Math.max(0, Math.sin(this.bob)) * Math.min(1, this.walk)), sway = Math.cos(this.bob) * 0.014 * Math.min(1, this.walk / 2);
    this.kick = damp(this.kick, 0, 7, dt); const tm = this.out !== null ? this.out : down ? Math.sin(Math.min(1, (this.tumbleMax - this.tumble) / this.tumbleMax) * Math.PI) : 0;
    this.roll = damp(this.roll, -mx * 0.012 + limp * 0.03 * Math.sin(this.bob) + tm * (this.out !== null ? 1.35 : 0.75) * (this.tumbleDir || 1), 8, dt);
    this.eyePos.set(p.x + cy * sway, p.y + this.eye + (swim ? Math.sin(s.time * 1.6) * 0.03 - 0.05 : b), p.z - sy * sway);
    const c = w.ceilingAt(p.x, p.z, p.y + 0.6); if (this.eyePos.y > c - 0.12) this.eyePos.y = c - 0.12;
    this.cam.position.copy(this.eyePos); if (this.flip && !down) this.flip = 0; const fl = this.flip ? -Math.min(1, (this.tumbleMax - this.tumble) / 0.8) * 6.283 : 0; if (this.headless) { this.hl = (this.hl || 0) + dt; this.cam.position.y -= Math.min(0.24, this.hl * this.hl * 3); this.roll += dt * 7 * Math.max(0, 1 - this.hl * 0.8); this.body.g && (this.body.g.visible = false); } this.cam.rotation.set(this.pitch + this.kick * 0.06 + tm * 0.3 + fl, this.yaw, this.roll, 'YXZ'); this.cam.updateMatrixWorld();
    this.cam.getWorldDirection(this.fwd);
    // footsteps
    if (this.ground && !swim && this.walk > 0.3) { this.stepAcc += spd * dt; const st = this.running ? 1.25 : this.crouch ? 0.7 : 0.82; if (this.stepAcc > st) { this.stepAcc = 0; this.a.step(this.soft ? 'smooth' : this.wetFeet ? 'water' : this.surface, this.prone ? 0.2 : this.crouch ? 0.35 : this.running ? 1.5 : 1); this.onStep?.(); } }
    this.body.update(dt);
  }
  // The dry spot beyond the side being swum against, or null. Something in the way? Then the nearest free spot along that side.
  side(wx, wz, far) { // which side of the pool, at most this far off, is being swum toward
    const p = this.pos, L = this.w.L.pool, l = Math.hypot(wx, wz); if (l < 0.1) return null; let best = null, bk = 0.25;
    for (const [x, z, d] of [[-1, 0, p.x - L.x0], [1, 0, L.x1 - p.x], [0, -1, p.z - L.z0], [0, 1, L.z1 - p.z]]) { const k = (wx * x + wz * z) / l; if (d < far && k > bk) { bk = k; best = [x, z]; } } return best;
  }
  edge(wx, wz) {
    const p = this.pos, w = this.w, L = w.L.pool, best = this.side(wx, wz, 0.5); if (!best) return null;
    const [x, z] = best; for (let i = 0; i < 25; i++) {
      const o = Math.ceil(i / 2) * 0.2 * (i % 2 ? 1 : -1), q = V(x ? (x < 0 ? L.x0 : L.x1) + x * 0.42 : clamp(p.x + o, L.x0, L.x1), 0.02, z ? (z < 0 ? L.z0 : L.z1) + z * 0.42 : clamp(p.z + o, L.z0, L.z1)), t = q.clone();
      w.resolve(t, this.r, 0.3, 1.05, false); if (Math.hypot(t.x - q.x, t.z - q.z) > 0.02) continue; const g = w.groundAt(q.x, q.z, 0.3, 0.46); if (g && Math.abs(g.y) < 0.3) { q.y = g.y + 0.01; return q; }
    } return null;
  }
  swimStep(dt, inp, mx, mz, sp, lad) {
    const s = this.s, p = this.pos, depth = Math.max(0, WATER_Y - this.eyePos.y), tired = clamp((s.v.energy - 40) / 60);
    const k = 1.75 * (1 - 0.35 * tired), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), f = -mz;
    const vx = (mx * cy - f * sy * Math.cos(this.pitch)) * k, vz = (-mx * sy - f * cy * Math.cos(this.pitch)) * k;
    let vy = depth > 0.05 || this.pitch < -0.35 ? f * Math.sin(this.pitch) * k : 0;
    // Wet clothes drag you down. Past a few metres it beats your stroke.
    const sink = 0.12 + clamp((depth - 3) / 6) * 1.25 + tired * 0.35;
    if (inp.jump) vy += 1.7 * (1 - 0.45 * tired); if (inp.crouch) vy -= 1.5;
    if (depth < 0.02 && !inp.crouch && vy >= -0.1) vy = Math.max(vy, 0); else vy -= sink;
    if (depth < 0.5 && !inp.crouch && vy <= 0 && vy > -0.6 && tired < 0.8) vy += 0.55;
    // Near the surface and heading for a side, you go up it, wherever you happen to be looking.
    if (depth < 3 && this.side(mx * cy + mz * sy, -mx * sy + mz * cy, 1.1)) vy = Math.max(vy, depth > 0.02 ? 1.5 - 0.5 * tired : 0);
    this.vel.x = damp(this.vel.x, vx, 2.4, dt); this.vel.z = damp(this.vel.z, vz, 2.4, dt); this.vel.y = damp(this.vel.y, vy, 2.6, dt);
    const top = WATER_Y - STAND + 0.16; if (p.y > top && this.vel.y > 0) { this.vel.y = 0; p.y = damp(p.y, top, 6, dt); }
    this.fallTop = p.y; this.stroke = (this.stroke || 0) + dt * (Math.hypot(this.vel.x, this.vel.z) + 0.5) * 1.6;
    if (depth > 4.5) s.say('deep', 'Your clothes are dragging you down', 16, 'bad');
    if (this.moving && Math.random() < dt * 0.9 && depth < 0.3) this.a.splash(0.25);
  }
  integrate(dt) {
    const p = this.pos, w = this.w, v = this.vel, dist = v.length() * dt, n = Math.max(1, Math.ceil(dist / 0.09)), h = dt / n, tall = this.prone ? 0.52 : this.crouch || this.tumble > 0 ? 1.05 : 1.74;
    const wasGround = this.ground; this.touch = null;
    for (let i = 0; i < n; i++) {
      const K = this.sink, deep = K ? Math.max(0, K.y - p.y) : 0; if (K) { K.t += h; v.y = Math.max(v.y, -(0.18 + K.t * 0.42)); if (deep > 0.72) { this.sink = null; this.s.log('Your fingers slip off the step', 'bad'); this.a.grunt(0.8); } }
      const kk = this.sink ? 0.5 : 1; p.x += v.x * h * kk; p.z += v.z * h * kk;
      const t = w.resolve(p, this.r, p.y + (this.sink ? deep + 0.34 : this.ground ? 0.46 : 0.12), p.y + tall, !this.ground && !this.sink); if (t) this.touch = t;
      p.y += v.y * h;
      const jumped = this.leap && !this.ground && !this.sink && v.y <= 0, g = w.groundAt(p.x, p.z, p.y, this.sink ? deep + 0.38 : this.ground ? 0.46 : jumped ? 0.32 : 0.14, 0.16, jumped ? 0.17 : 0);
      if (jumped && p.y > g.y) { const q = w.gap(p.x, p.z, p.y, 0.3); if (q && p.y <= q.y) { this.sink = { y: q.y, t: 0 }; this.leap = false; v.y = 0; this.kick = 0.4; this.a.grunt(0.4); continue; } } // came down short: you still get hold of the edge
      if (v.y <= 0 && (p.y <= g.y || (wasGround && this.ground && p.y - g.y < 0.34 && !this.swim))) {
        if (jumped && g.c?.tread) { const c = g.c; if (g.y > p.y) this.eye -= Math.min(0.3, g.y - p.y); p.x = clamp(p.x, c.x0 - 0.03, c.x1 + 0.03); p.z = clamp(p.z, c.z0 - 0.03, c.z1 + 0.03); } this.leap = false; if (this.sink) { this.eye -= Math.min(0.6, Math.max(0, g.y - p.y)); this.fallTop = g.y; this.ground = true; if (deep > 0.12) this.a.grunt(0.4); this.sink = null; } if (p.y < g.y - 0.01 && this.ground) this.eye -= Math.min(0.25, (g.y - p.y) * 0.8);
        p.y = g.y; if (!this.ground) this.land(this.fallTop - g.y); v.y = 0; this.ground = true; this.floorCol = g.c; this.surface = g.c?.mat === 'wood' ? 'wood' : g.c?.mat === 'smooth' ? 'smooth' : ['metal', 'pipe', 'duct', 'tank'].includes(g.c?.mat) ? 'metal' : 'concrete';
      } else { if (this.ground) { this.fallTop = p.y; if (v.y <= 0 && w.gap(p.x, p.z, p.y)) { this.sink = { y: p.y, t: 0 }; v.y = 0; this.kick = 0.5; this.a.creak(p, 0.25); this.s.say('gap', 'There is no step there. Climb, or jump.', 12, 'bad'); } } this.ground = false; this.fallTop = Math.max(this.fallTop, p.y); }
      const c = w.ceilingAt(p.x, p.z, p.y + 0.9); if (p.y + tall > c && v.y > 0) { v.y = 0; p.y = Math.min(p.y, c - tall); }
    }
    if (this.inPool && !this.wasIn && p.y + 1.15 < WATER_Y) { this.wasIn = true; this.a.splash(clamp(-v.y / 6, 0.4, 1)); v.y *= 0.35; this.onWater?.(); } else if (p.y > WATER_Y - 0.9) this.wasIn = false;
  }
  land(h) {
    if (this.inPool && this.pos.y < -2) return; this.onLand?.(h);
    if (h > 0.5) { this.a.step(this.surface, 2); this.eye -= Math.min(0.55, h * 0.16); }
    if (h > 2.1) {
      const d = (h - 1.9) * 13, b = (h - 1.8) * 19; this.s.hurt(d, 'a fall'); this.s.add('bones', b, true); if (h > 3 && Math.random() < 0.4) this.onBang?.(clamp(h / 8, 0.3, 1)); this.a.grunt(1); this.a.burst({ f: 900, dur: 0.06, vol: 0.5 }); this.knock(1.2);
      this.s.log(this.s.v.bones > 45 ? 'You hear your knee crack. You can barely walk.' : 'You hit the ground hard.', 'bad');
    }
  }
}

// ---- body --------------------------------------------------------------------
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.frustumCulled = false; o.receiveShadow = true; return o; };
const rep = (g, u, v) => { const t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * u, t.getY(i) * v); return g; };
function limb(r0, r1, l, m) { const g = new THREE.CylinderGeometry(r1, r0, l, 14, 6); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / l + 0.5, a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.045 * Math.sin(y * 21 + a * 2) + 0.03 * Math.sin(y * 9 - a * 3); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); rep(g, 1.2, 1.4); g.translate(0, l / 2, 0); return mesh(g, m); }

export function makeHand(side, curl = 0.5) {
  const g = new THREE.Group(), m = mats.glove; // fingers along -z, palm faces -y
  const palm = new THREE.SphereGeometry(0.05, 14, 10); palm.scale(0.88, 0.42, 1.05); const pm = mesh(rep(palm, 2, 2), m); pm.position.z = -0.045; g.add(pm);
  const cuff = mesh(rep(new THREE.CylinderGeometry(0.04, 0.036, 0.05, 14, 1), 2, 1), m); cuff.rotation.x = Math.PI / 2; cuff.position.z = 0.02; g.add(cuff);
  const strap = mesh(new THREE.CylinderGeometry(0.0385, 0.0385, 0.014, 14, 1), mats.black); strap.rotation.x = Math.PI / 2; strap.position.z = 0.012; g.add(strap);
  g.fingers = [];
  const L = [0.036, 0.042, 0.039, 0.03];
  for (let i = 0; i < 4; i++) {
    let par = new THREE.Group(); par.position.set((i - 1.5) * 0.0205 * -side, 0.002, -0.085 + Math.abs(i - 1.3) * 0.005); g.add(par); const js = [];
    for (let j = 0; j < 3; j++) { const l = L[i] * [1, 0.72, 0.58][j], c = mesh(new THREE.CapsuleGeometry(0.0108 - j * 0.001, l, 4, 8), m); c.rotation.x = Math.PI / 2; c.position.z = -l / 2; const q = new THREE.Group(); q.add(c); par.add(q); if (j) q.position.z = -L[i] * [1, 0.72][j - 1]; js.push(q); par = q; }
    g.fingers.push(js);
  }
  const th = new THREE.Group(); th.position.set(side * -0.036, -0.008, -0.03); const t1 = mesh(new THREE.CapsuleGeometry(0.0128, 0.034, 4, 8), m); t1.rotation.x = Math.PI / 2; t1.position.z = -0.017; th.add(t1); const t2 = new THREE.Group(); t2.position.z = -0.036; const t2m = mesh(new THREE.CapsuleGeometry(0.0115, 0.026, 4, 8), m); t2m.rotation.x = Math.PI / 2; t2m.position.z = -0.013; t2.add(t2m); th.add(t2); th.rotation.y = side * 0.7; g.add(th); g.thumb = th;
  g.curl = (c) => { for (const f of g.fingers) f.forEach((q, j) => (q.rotation.x = -c * [1.15, 1.45, 1.0][j])); th.rotation.x = -c * 0.75; th.rotation.y = side * (0.75 - c * 0.95); t2.rotation.x = -c * 0.7; };
  // what hitting things does to it: swollen purple knuckles through the torn glove, then blood
  const bad = [new THREE.Group(), new THREE.Group()]; for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.0205 * -side, z = -0.082 + Math.abs(i - 1.3) * 0.005, a = mesh(new THREE.SphereGeometry(0.0128, 9, 7).scale(0.86, 0.72, 1.1), mats.bruise, x, 0.0062, z), b = mesh(new THREE.SphereGeometry(0.0098, 8, 6).scale(0.8, 0.55, 1.25), mats.gore, x + 0.002, 0.0132, z - 0.002); bad[0].add(a); bad[1].add(b); } bad[0].add(mesh(new THREE.SphereGeometry(0.03, 12, 8).scale(1.15, 0.36, 1.2), mats.bruise, 0, 0.0158, -0.05)); for (let i = 0; i < 3; i++) bad[1].add(mesh(new THREE.CapsuleGeometry(0.0028, 0.03 + i * 0.008, 3, 6).rotateX(Math.PI / 2), mats.gore, -0.02 + i * 0.019, 0.0262 - Math.abs(i - 1) * 0.0035, -0.052)); g.add(...bad); g.wound = (n) => bad.forEach((q, i) => (q.visible = n > i)); g.wound(0);
  g.curl(curl); g.side = side; return g;
}

// One that came off, lying on its side.
export function limbProp(p) {
  const g = new THREE.Group(), q = new THREE.Group(), A = p[0] === 'a', S = p.endsWith('L') ? -1 : 1, l = A ? 0.34 : 0.46, u = limb(A ? 0.052 : 0.072, A ? 0.036 : 0.052, l, A ? mats.shirt : mats.jeans); q.add(u, mesh(new THREE.SphereGeometry(A ? 0.05 : 0.07, 14, 9).scale(1, 0.4, 1), mats.gore), mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.05, 9), mats.bone, 0.006, -0.025, 0));
  if (A) { const h = makeHand(S, 0.7); h.rotation.x = Math.PI / 2; h.position.y = l + 0.02; q.add(h); } else { const t = new THREE.SphereGeometry(0.06, 14, 10); t.scale(0.78, 2.05, 0.72); const s = mesh(t, mats.shoe, 0, l + 0.02, -0.05); s.rotation.x = 1.2; q.add(s); } q.rotation.z = Math.PI / 2; q.position.x = l / 2; g.add(q); g.traverse((o) => { o.castShadow = o.isMesh; }); return g;
}

class Arm {
  constructor(side, root) {
    this.side = side; this.up = limb(0.062, 0.05, 0.3, mats.shirt); this.lo = limb(0.05, 0.036, 0.27, mats.shirt); this.hand = makeHand(side); this.root = root; root.add(this.up, this.lo, this.hand);
    this.cur = V(side * 0.3, -0.7, 0); this.q = new THREE.Quaternion(); this.c = 0.4;
  }
  // Two-bone solve between a shoulder and the wrist target; the elbow drops outward.
  solve(sh, target, q, curl, dt, k = 14) {
    const t = 1 - Math.exp(-k * dt); this.cur.lerp(target, t); this.q.slerp(q, t); this.c = lerp(this.c, curl, t); this.hand.curl(this.c);
    const A = 0.3, B = 0.27, d = V().subVectors(this.cur, sh); let l = d.length(); const mx = A + B - 0.012; const wrist = this.cur.clone();
    if (l > mx) { wrist.copy(sh).addScaledVector(d, mx / l); l = mx; } d.normalize();
    const a = (A * A - B * B + l * l) / (2 * l), h = Math.sqrt(Math.max(0, A * A - a * a)), pole = V(this.side * 0.55, -1, 0.35); pole.addScaledVector(d, -pole.dot(d)).normalize();
    const e = sh.clone().addScaledVector(d, a).addScaledVector(pole, h);
    this.set(this.up, sh, e); this.set(this.lo, e, wrist); this.hand.position.copy(wrist); this.hand.quaternion.copy(this.q);
  }
  set(m, a, b) { m.position.copy(a); m.quaternion.setFromUnitVectors(V(0, 1, 0), V().subVectors(b, a).normalize()); }
}

class Body {
  constructor(pl) {
    this.p = pl; const g = (this.g = new THREE.Group()); this.arms = new THREE.Group();
    const torso = new THREE.LatheGeometry([[0.0, 0], [0.165, 0.0], [0.17, 0.1], [0.165, 0.2], [0.185, 0.36], [0.195, 0.46], [0.15, 0.53], [0.09, 0.55], [0, 0.555]].map(([x, y]) => new THREE.Vector2(x, y)), 26);
    torso.scale(1.08, 1, 0.68); { const p = torso.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)); p.setZ(i, p.getZ(i) + 0.008 * Math.sin(y * 34 + a * 3)); } torso.computeVertexNormals(); rep(torso, 4, 3); }
    this.torso = mesh(torso, mats.shirt); g.add(this.torso);
    
    this.buttons = new THREE.Group(); this.torso.add(this.buttons); for (let i = 0; i < 5; i++) { const b = mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.005, 8), mats.black); b.rotation.x = Math.PI / 2; b.position.set(0, 0.1 + i * 0.1, -0.122 - (i > 2 ? 0.012 : 0)); this.buttons.add(b); }
    const belt = mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.045, 24, 1, true), mats.black); belt.scale.set(1.07, 1, 0.72); this.torso.add(belt); const bk = mesh(new THREE.BoxGeometry(0.05, 0.036, 0.012), mats.steel); bk.position.z = -0.125; this.torso.add(bk);
    this.hips = mesh(rep(new THREE.SphereGeometry(0.17, 16, 10), 3, 2), mats.jeans); this.hips.scale.set(1.04, 0.72, 0.74); g.add(this.hips);
    this.legs = [-1, 1].map((s) => {
      const up = limb(0.088, 0.07, 0.44, mats.jeans), lo = limb(0.069, 0.052, 0.42, mats.jeans), shoe = new THREE.Group(); up.scale.y = -1; lo.scale.y = -1;
      const t = new THREE.SphereGeometry(0.06, 14, 10); t.scale(0.78, 0.72, 2.05); const u = mesh(rep(t, 2, 2), mats.shoe); u.position.set(0, 0.045, -0.055); const sole = mesh(new THREE.BoxGeometry(0.092, 0.026, 0.25), mats.shoeSole); sole.position.set(0, 0.013, -0.055); const an = mesh(new THREE.CylinderGeometry(0.047, 0.052, 0.09, 12), mats.shoe); an.position.set(0, 0.08, 0.02); shoe.add(u, sole, an);
      for (let i = 0; i < 3; i++) { const l = mesh(new THREE.BoxGeometry(0.05, 0.006, 0.008), mats.white); l.position.set(0, 0.088 - i * 0.007, -0.045 - i * 0.025); l.rotation.x = -0.25; shoe.add(l); }
      g.add(up, lo, shoe); return { s, up, lo, shoe };
    });
    this.L = new Arm(-1, this.arms); this.R = new Arm(1, this.arms); this.act = null; this.main = -1;
    // flashlight
    const f = (this.torch = new THREE.Group()), cy = (r0, r1, l, z, m) => { const q = mesh(new THREE.CylinderGeometry(r0, r1, l, 20), m); q.rotation.x = Math.PI / 2; q.position.z = z; f.add(q); return q; };
    cy(0.0175, 0.0175, 0.15, 0, mats.black); for (let i = 0; i < 9; i++) cy(0.0187, 0.0187, 0.004, 0.055 - i * 0.012, mats.rubber); cy(0.0185, 0.0185, 0.012, 0.079, mats.steel); cy(0.0175, 0.03, 0.035, -0.09, mats.black); cy(0.031, 0.031, 0.03, -0.12, mats.black); cy(0.0325, 0.0325, 0.005, -0.134, mats.steel);
    this.lens = mesh(new THREE.CircleGeometry(0.027, 20), new THREE.MeshBasicMaterial({ color: 0x222222 }));  this.lens.position.z = -0.1355; this.lens.rotation.y = Math.PI; f.add(this.lens); const sw = mesh(new THREE.BoxGeometry(0.01, 0.006, 0.022), mats.red); sw.position.set(0, 0.019, -0.045); f.add(sw); this.arms.add(f);
    this.wrench = new THREE.Group(); this.L.hand.add(this.wrench); this.wrench.visible = false; nearify(this.arms); this.torchOut = 0; this.pull = 0; this.reach = 1; pl.w.scene.add(g, this.arms);
  }
  // A vest over the shirt.
  wear(on) { if (!this.vest) { const v = (this.vest = new THREE.Group()), t = new THREE.LatheGeometry([[0.178, 0.07], [0.186, 0.2], [0.202, 0.36], [0.206, 0.44], [0.17, 0.52]].map(([x, y]) => new THREE.Vector2(x, y)), 26); t.scale(1.09, 1, 0.74); v.add(mesh(rep(t, 6, 4), mats.trash)); for (const s of [-1, 1]) v.add(mesh(new THREE.BoxGeometry(0.1, 0.1, 0.03), mats.black, s * 0.075, 0.17, -0.143)); this.torso.add(v); } this.vest.visible = on; }
  arm(s) { return s < 0 ? this.L : this.R; }
  // A wound shows where it was made.
  mark({ p, a, b, k, r }) {
    const S = p.endsWith('L') ? -1 : 1, near = p[0] === 'a'; let on, at, n; const ang = b * 1.3, ring = (rad, y) => { at = V(Math.sin(ang) * rad, y, -Math.cos(ang) * rad); n = V(Math.sin(ang), 0, -Math.cos(ang)); };
    if (near) { const A = this.arm(S); if (a < 0.42) { on = A.up; ring(0.056, (a / 0.42) * 0.3); } else if (a < 0.84) { on = A.lo; ring(0.043, ((a - 0.42) / 0.42) * 0.27); } else { on = A.hand; at = V(b * 0.03, 0.02, -0.045); n = V(0, 1, 0); } } else if (p[0] === 'l') { const l = this.legs[S < 0 ? 0 : 1]; if (a < 0.47) { on = l.up; ring(0.079, (a / 0.47) * 0.44); } else if (a < 0.88) { on = l.lo; ring(0.06, ((a - 0.47) / 0.41) * 0.42); } else { on = l.shoe; at = V(b * 0.03, 0.088, -0.07); n = V(0, 1, 0); } } else if (p === 'head') return; else { on = this.torso; const y = p === 'chest' ? 0.5 - a * 0.23 : 0.25 - a * 0.2; at = V(b * 0.13, y, -0.128 * Math.sqrt(1 - (b * 0.72) ** 2)); n = V(b * 0.6, 0, -1).normalize(); }
    const g = new THREE.Group(), dot = (x, y, s, h, m) => { const o = mesh(new THREE.SphereGeometry(1, 9, 6), m); o.position.set(x, y, 0); o.scale.set(s, s, h); g.add(o); return o; }; if (k === 'hole') { dot(0, 0, 0.021, 0.0035, mats.gore); dot(0, 0, 0.0075, 0.0062, mats.black); dot(0.002, -0.026, 0.009, 0.0028, mats.gore).scale.y = 0.024; } else if (k === 'cut') { dot(0, 0, 0.006, 0.0045, mats.gore).scale.x = 0.036; dot(0, 0, 0.0022, 0.0062, mats.black).scale.x = 0.028; } else if (k === 'bite') { dot(-0.006, 0, 0.004, 0.0035, mats.gore); dot(0.006, 0, 0.004, 0.0035, mats.gore); } else dot(0, 0, 0.026, 0.0032, mats.black).scale.y = 0.02;
    g.position.copy(at); g.quaternion.setFromUnitVectors(V(0, 0, 1), n); g.rotateZ(r || 0); if (near) nearify(g); on.add(g); (this.marks ??= []).push(g); if (this.marks.length > 30) this.unmark();
  }
  unmark() { const m = this.marks?.shift(); if (m) { m.parent?.remove(m); m.traverse((o) => o.geometry?.dispose()); } }
  // An arm or a leg that is no longer there, and the false one that can take its place.
  lose(p) { const A = p[0] === 'a', S = p.endsWith('L') ? -1 : 1, l = A ? this.arm(S) : this.legs[S < 0 ? 0 : 1], end = A ? l.hand : l.shoe, k = Math.sign(l.up.scale.y); l.lo.visible = end.visible = false; l.up.scale.y = k * 0.55; if (!l.cap) { l.cap = mesh(new THREE.SphereGeometry(A ? 0.052 : 0.074, 14, 9).scale(1, 0.5, 1), mats.gore, 0, A ? 0.3 : 0.44, 0); if (A) nearify(l.cap); l.up.add(l.cap); } l.cap.visible = true; }
  wearLimb(p) { const A = p[0] === 'a', S = p.endsWith('L') ? -1 : 1, l = A ? this.arm(S) : this.legs[S < 0 ? 0 : 1], end = A ? l.hand : l.shoe; l.lo.visible = end.visible = true; l.up.scale.y = Math.sign(l.up.scale.y); l.cap.visible = false; l.lo.material = mats.steel; l.lo.scale.x = l.lo.scale.z = 0.5; end.traverse((o) => { if (o.isMesh) o.material = A ? mats.dPlate : mats.rubber; }); const cuff = mesh(new THREE.CylinderGeometry(A ? 0.056 : 0.082, A ? 0.05 : 0.074, 0.09, 16), mats.black, 0, A ? 0.27 : 0.4, 0); l.up.add(cuff); if (A) { nearify(l.lo); nearify(end); nearify(cuff); } }
  wound(s, n) { this.arm(s).hand.wound(n); }
  // The hand that does things. It changes when the other one is broken.
  setMain(s) { this.main = s; this.arm(s).hand.add(this.wrench); }
  play(type, dur) { this.act = { type, t: 0, dur }; }
  update(dt) {
    const p = this.p, g = this.g, k = p.eye / STAND, swim = p.swim, ph = p.bob, w = Math.min(1, p.walk / 2.2), back = 0.13 + 0.05 * Math.max(0, -p.pitch);
    g.position.set(p.pos.x + Math.sin(p.yaw) * back, p.eyePos.y - p.eye, p.pos.z + Math.cos(p.yaw) * back); g.rotation.y = p.yaw; g.visible = p.tumble <= 0.05 && p.eye > 0.62; this.camQ = null; this.buttons.visible = !p.crouch && k > 0.93 && !swim;
    let hip = Math.max(0.42, 0.9 * lerp(0.42, 1, clamp((k - 0.55) / 0.45))), lean = (1 - k) * 0.7 + (p.running ? 0.12 : 0) + (swim ? 1.1 : 0);
    const hz = swim ? 0.66 : 0; if (swim) hip = p.eye - 0.56; this.torso.position.set(0, hip, hz); this.torso.rotation.x = -lean; this.hips.position.set(0, hip - 0.02, hz);
    for (const l of this.legs) {
      const o = l.s > 0 ? 0 : Math.PI, sw = swim ? Math.sin((p.stroke || 0) * 3 + o) * 0.45 : Math.sin(ph + o) * 0.52 * w * (l.s > 0 ? 1 - 0.5 * p.s.limp : 1), lift = swim ? 0.12 : Math.max(0, Math.cos(ph + o)) * 0.13 * w;
      const h = V(l.s * 0.095, hip - 0.03, hz), foot = V(l.s * 0.115, lift + 0.09, -sw * 0.62 + (k < 0.8 ? (l.s > 0 ? -0.18 : 0.12) : 0)); if (swim) foot.set(l.s * 0.12, hip - 0.25 - sw * 0.45, hz + 0.8);
      const A = 0.44, B = 0.42, d = V().subVectors(foot, h); let L = Math.min(d.length(), A + B - 0.01); d.normalize(); const a = (A * A - B * B + L * L) / (2 * L), hh = Math.sqrt(Math.max(0, A * A - a * a)), pole = V(l.s * 0.15, 0, -1); pole.addScaledVector(d, -pole.dot(d)).normalize(); const kn = h.clone().addScaledVector(d, a).addScaledVector(pole, hh), an = h.clone().addScaledVector(d, L), dn = V(0, -1, 0);
      l.up.position.copy(h); l.up.quaternion.setFromUnitVectors(dn, V().subVectors(kn, h).normalize()); l.lo.position.copy(kn); l.lo.quaternion.setFromUnitVectors(dn, V().subVectors(an, kn).normalize()); l.shoe.position.copy(an).y -= 0.085; l.shoe.rotation.x = -lift * 2.2;
    }
    // arms live in a frame at the eye that only half follows the pitch
    const ar = this.arms; ar.position.copy(p.eyePos); ar.rotation.set(0, p.yaw, 0); ar.visible = p.tumble <= 0.05;
    const pq = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.pitch, 0, 0)), cam = (x, y, z) => V(x, y, z).applyQuaternion(pq), E = (x, y, z) => pq.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'))), Q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
    this.camQ = pq; this.camO = V();
    // How much room is there in front of the hands? Pull them in before they reach a wall.
    { const o = p.eyePos, f = p.fwd, h0 = p.w.ray(o, f, 0.95), tip = cam(0.225, -0.2, -0.52).applyAxisAngle(V(0, 1, 0), p.yaw), l = tip.length(), h1 = p.w.ray(o, tip.divideScalar(l), l + 0.06), low = cam(0.1, -0.24, -0.4).applyAxisAngle(V(0, 1, 0), p.yaw), l2 = low.length(), h2 = p.w.ray(o, low.divideScalar(l2), l2 + 0.05); const need = Math.max(h0 ? 0.56 - h0.t : 0, h1 ? l + 0.06 - h1.t : 0, h2 ? l2 + 0.05 - h2.t : 0); this.pull = damp(this.pull, clamp(need, 0, 0.34), need > this.pull ? 26 : 8, dt); this.reach = h0 ? h0.t : 1; }
    if (this.act) { this.act.t += dt / this.act.dur; if (this.act.t >= 1) this.act = null; } if (p.armed && this.act?.type === 'hit') this.act = null;
    const act = this.act, hold = p.torchHeld && !this.R.broken && !(this.main > 0 && (p.armed || p.carrying || p.holding)), M = this.main;
    this.torchOut = damp(this.torchOut, hold ? 1 : 0, 9, dt);
    for (const arm of [this.L, this.R]) {
      const s = arm.side, sh = cam(0, 0, 0).add(V(s * 0.19, -0.25 * k, 0.1)).add(cam(0, 0, 0.02)), o = s > 0 ? Math.PI : 0, sw = Math.sin(ph + o) * w;
      let t = V(s * (0.27 - 0.05 * w), lerp(-0.66, -0.37, w * (0.55 + 0.45 * sw)) * k, lerp(-0.08, -0.17 - 0.27 * sw, w)), q = Q(-0.7 + 1.1 * w * (0.4 + 0.6 * sw), s * 0.25, -s * 1.3), c = 0.55, sp = 12;
      if (p.running) t.y += 0.06;
      if (swim) { const st = Math.sin((p.stroke || 0) * 2.4); t = cam(s * (0.2 + 0.2 * Math.max(0, st)), -0.16, -0.42 - 0.1 * -st); q = E(0.1, -s * 0.2 - s * 0.6 * Math.max(0, st), s * 0.45); c = 0.12; }
      if (p.onLad) { t = cam(s * 0.2, 0.02 + 0.16 * Math.sin(p.pos.y * 5 + o), -0.36); q = E(0.3, 0, 0); c = 0.9; }
      if (s > 0 && this.torchOut > 0.03) { const y = lerp(-0.62, -0.235, this.torchOut), bx = Math.cos(ph) * 0.007 * w, by = Math.abs(Math.sin(ph)) * 0.01 * w; const u = this.pull; t = cam(0.265 + bx - u * 0.1, y - 0.015 + by - u * 0.22, -0.285 + u * 0.78); q = E(0.2 + u * 1.3, 0.62, -2.2); c = 0.72; sp = 26; }
      // a gun: one hand at the trigger, the torch in the other; with the torch put away that one holds the gun too
      if (p.armed && !p.carrying && (s === M || (this.torchOut < 0.3 && !arm.broken && !p.pressing && !swim && !p.onLad))) { if (s !== M) sh.add(cam(-s * 0.06, 0, -0.15)); const D = GUN[p.armed], u = this.pull, [x, y, z] = s === M ? D.grip : D.fore, a = u * 1.1; t = cam(D.pos[0] - M * x, D.pos[1] - u * 0.1 + y * Math.cos(a) - z * Math.sin(a), D.pos[2] + u * 0.35 + y * Math.sin(a) + z * Math.cos(a)); q = s !== M ? E(0.12 + a, s * 0.55, -s * 2.75) : D.len > 0.5 && p.armed !== 'bazooka' ? E(0.45 + a, -s * 0.05, -s * 1.75) : E(0.35 + a, s * 0.1, -s * 2.2); c = 0.62; sp = 26; }
      if (s === M && (p.carrying || (p.holding && !swim && !p.onLad))) { t = cam(s * 0.15, -0.235 + Math.sin(p.s.time * 1.7) * 0.004, -0.42); q = E(0.3, s * 0.35, -s * 2.8); c = 0.5; sp = 14; }
      if (act && (act.hand === s || (!act.hand && s === M) || act.type === 'cuff')) {
        const e = Math.sin(Math.min(1, act.t) * Math.PI);
        if (act.type === 'hit') { t = cam(s * lerp(0.26, 0.04, e), lerp(-0.3, -0.07, e), lerp(-0.2, -Math.min(0.56, Math.max(0.24, this.reach - 0.09)), e)); q = E(0.1, s * 0.1, -s * 0.45); c = 1; sp = 40; }
        if (act.type === 'grab') { t = cam(s * lerp(0.24, 0.05, e), lerp(-0.32, -0.16, e), lerp(-0.22, -Math.min(0.5, Math.max(0.24, this.reach - 0.1)), e)); q = E(-0.2, 0, -s * 0.5); c = 0.15 + 0.7 * act.t; sp = 22; }
        if (act.type === 'eat') { t = cam(s * lerp(0.2, 0.03, e), lerp(-0.34, -0.13, e), lerp(-0.36, -0.19, e)); q = E(0.5, s * 1.0, -s * 1.35); c = 0.75; sp = 18; }
        if (act.type === 'cuff') { t = cam(s * lerp(0.2, 0.07, e), lerp(-0.26, -0.1, e), lerp(-0.3, -0.52, e)); q = E(0.1, s * 0.35, -s * 0.8); c = 0.7; sp = 22; }
      }
      if (p.pressing && s === M) { t = cam(s * 0.09, -0.1 + Math.sin(p.s.time * 9) * 0.002, -Math.min(0.55, p.pressDist - 0.12)); q = E(1.15, 0, 0); c = 0.08; sp = 16; }
      // a broken one is only held against the body, and swings from the wrist
      if (arm.broken) { const j = Math.sin(p.s.time * 2.1 + ph * 2) * (0.07 + 0.16 * w); t = V(s * 0.21, -0.29 * k + 0.012 * sw, -0.34); q = Q(-1.35 + j, s * 0.75, -s * 1.5 + j * 1.6); c = 0.16 + j * 0.3; sp = 9; if (!arm.lo.visible) t = V(s * 0.42, -0.72 * k, -0.12); }
      arm.solve(sh, t, q, c, dt, sp);
    }
    const f = this.torch; f.visible = this.torchOut > 0.05; const hp = this.R.hand; f.position.copy(hp.position).add(V(0.002, -0.032, -0.062).applyQuaternion(hp.quaternion)); f.quaternion.copy(E(0.05 + this.pull * 1.5, 0.05, 0)); this.wrench.visible = !!this.hasWrench && act?.type === 'hit' && !p.armed && !p.holding;
  }
}
