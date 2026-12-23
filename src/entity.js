// The thing. A black mass with a head, folded into one hiding place.
import * as THREE from 'three';
import { U } from './textures.js';
import { torchU } from './fx.js';
import { H } from './layout.js';
import { clamp, damp, rnd } from './util.js';
import { Walker, Nav } from './nav.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class Entity {
  constructor(world, fx, audio) {
    Object.assign(this, { w: world, fx, a: audio }); this.state = 'hidden'; this.t = 0; this.seen = 0; this.feet = new Walker(world, 0.27); this.outT = rnd(150, 300);
    const g = (this.g = new THREE.Group());
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uT: U.uTime, uK: { value: 0.03 }, uFl: { value: 0 }, uFade: { value: 0 }, uDyn: U.uDyn, uPower: U.uPower, ...torchU },
      vertexShader: `uniform float uT, uK; varying vec3 vN, vP; varying float vD;
        float n(vec3 p) { return sin(p.x * 11.0 + uT * 2.1) * sin(p.y * 13.0 - uT * 1.7) * sin(p.z * 12.0 + uT * 1.3) + 0.5 * sin(p.x * 27.0 - uT * 3.0) * sin(p.y * 23.0 + uT * 2.0) * sin(p.z * 29.0); }
        void main() { vD = n(position); vec3 q = position + normal * vD * uK; vec4 w = modelMatrix * vec4(q, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * (normal + 0.35 * vec3(cos(position.x * 27.0 - uT * 3.0), cos(position.y * 23.0 + uT * 2.0), cos(position.z * 29.0)))); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uFade, uPower, uFl; uniform vec3 uDyn; varying vec3 vN, vP; varying float vD; uniform vec3 fPos, fDir; uniform float fInt;
        void main() { if (fract(sin(dot(floor(vP * 90.0), vec3(12.9, 78.2, 37.7))) * 43758.5) < uFade) discard;
          vec3 n = normalize(vN), v = normalize(cameraPosition - vP), d = vP - fPos; float l = length(d); d /= max(l, 0.001);
          float t = fInt * smoothstep(0.86, 0.985, dot(d, fDir)) / (1.0 + l * l * 0.09);
          float spec = pow(max(dot(n, normalize(v - d)), 0.0), 14.0), rim = pow(1.0 - max(dot(n, v), 0.0), 3.5);
          vec3 c = vec3(0.0025, 0.0022, 0.0028) + t * (0.006 * max(dot(n, -d), 0.0) + 0.035 * spec) * vec3(0.85, 0.92, 1.0) + rim * (0.02 * t + 0.035 * dot(uDyn, vec3(0.33)) * uPower) * vec3(0.7, 0.8, 1.0); if (uFl > 0.0) { float b = 0.5 + 0.5 * sin(vP.x * 71.0 + sin(vP.y * 53.0) * 2.0) * sin(vP.z * 64.0 + vP.y * 38.0); c += uFl * (t * max(dot(n, -d), 0.0) * 0.05 + 0.006 * dot(uDyn, vec3(0.33)) * uPower) * mix(vec3(0.34, 0.27, 0.25), vec3(0.26, 0.05, 0.04), b * b); } gl_FragColor = vec4(c, 1.0); }`,
    });
    // The head keeps a finer, tighter surface than the body so the eyes sit right.
    this.headMat = this.mat.clone(); this.headMat.uniforms = { ...this.mat.uniforms, uK: { value: 0.0045 }, uFl: { value: 1 } };
    this.limbMat = this.mat.clone(); this.limbMat.uniforms = { ...this.mat.uniforms, uK: { value: 0.006 } };
    const form = (fn, seg, mat) => { const s = new THREE.SphereGeometry(1, seg, seg >> 1), p = s.attributes.position, v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); } s.computeVertexNormals(); return new THREE.Mesh(s, mat); };
    // A face that was put together wrong: skull caved in on one side, jaw torn loose and hanging off to the other, two small eyes at different heights.
    const G3 = (v, x, y, z, r) => Math.exp(-((v.x - x) ** 2 + (v.y - y) ** 2 + (v.z - z) ** 2) / (r * r)); this.head = new THREE.Group(); this.head.add(form((v) => { const u = v.clone(), j = Math.max(0, -v.y); v.set(v.x * 0.13 * (1 - 0.3 * j), v.y * (v.y > 0 ? 0.185 : 0.225), v.z * 0.158 * (1 - 0.1 * j) + 0.012 * v.y); const dent = G3(u, 0.62, 0.62, -0.45, 0.5), lump = G3(u, -0.75, 0.35, -0.3, 0.36), sock = G3(u, -0.36, 0.13, -0.92, 0.23) + G3(u, 0.33, -0.02, -0.94, 0.27), cheek = G3(u, 0.7, -0.35, -0.6, 0.3), brow = G3(u, -0.34, 0.42, -0.84, 0.25), mouth = G3(u, 0.1, -0.52, -0.84, 0.3), nose = G3(u, 0.03, -0.1, -1, 0.13); v.x += -0.05 * dent - 0.042 * lump + 0.03 * j * j; v.y += -0.03 * dent - 0.035 * mouth; v.z += 0.055 * dent + 0.034 * sock - 0.022 * brow - 0.03 * lump + 0.03 * cheek + 0.06 * mouth + 0.02 * nose; }, 72, this.headMat));
    const maw = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.006, 0.001, 0.001) })); maw.scale.set(0.046, 0.066, 0.03); maw.position.set(0.018, -0.112, -0.098); maw.rotation.z = 0.24; this.head.add(maw); this.maw = maw;
    const bone = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.075, 0.06, 0.042) }); for (let i = 0; i < 17; i++) { const up = i < 9, k = (up ? i - 4 : i - 12.5) / 4.6, t = new THREE.Mesh(new THREE.ConeGeometry(0.0034 + (i % 3) * 0.0012, 0.016 + ((i * 7) % 5) * 0.0045, 5), bone); t.position.set(0.018 + k * 0.04 + (up ? -0.012 : 0.013), -0.112 + (up ? 1 : -1) * (0.056 - k * k * 0.034), -0.112 - (1 - k * k) * 0.013); t.rotation.set(rnd(-0.4, 0.4), 0, (up ? Math.PI : 0) + rnd(-0.55, 0.55)); this.head.add(t); }
    for (let i = 0; i < 13; i++) { const c = new THREE.CatmullRomCurve3([0, 1, 2, 3].map((k) => V(-0.06 + i * 0.011 + Math.sin(i * 3 + k) * 0.012, -0.17 - k * 0.035 - (i % 4) * 0.012 * k, -0.075 - Math.sin(i + k) * 0.012))); this.head.add(new THREE.Mesh(new THREE.TubeGeometry(c, 8, 0.0022 + (i % 3) * 0.0008, 5), this.limbMat)); }
    this.eyes = [[-0.047, 0.03, -0.121, 0.0068], [0.041, -0.004, -0.12, 0.0085]].map(([x, y, z, r]) => { const e = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.54, 0.44) })); e.scale.set(1, 1.25, 0.6); e.position.set(x, y, z); this.head.add(e); const p = new THREE.Mesh(new THREE.SphereGeometry(r * 0.3, 10, 8), new THREE.MeshBasicMaterial({ color: 0 })); p.position.set(x, y, z - r * 0.62); this.head.add(p); return e; });
    this.torso = new THREE.Group(); this.torso.add(form((v) => { const y = v.y, w = 0.17 + 0.17 * Math.exp(-(((y - 0.42) / 0.34) ** 2)) + 0.03 * Math.exp(-(((y + 0.55) / 0.3) ** 2)), n = y > 0.62 ? 1 - (y - 0.62) * 1.1 : 1; v.set(v.x * w * n * 1.05, y * 0.56, v.z * w * n * 0.72 + 0.07 * Math.exp(-(((y - 0.5) / 0.4) ** 2))); }, 60, this.mat));
    this.limbs = []; for (const s of [-1, 1]) for (const kind of ['arm', 'leg']) {
      const arm = kind === 'arm', r0 = arm ? 0.062 : 0.088, r1 = arm ? 0.043 : 0.056, r2 = arm ? 0.03 : 0.038, M = this.limbMat;
      const tube = (a, b) => { const c = new THREE.CylinderGeometry(b, a, 1, 14, 14); c.translate(0, 0.5, 0); return new THREE.Mesh(c, M); }, ball = (r) => new THREE.Mesh(new THREE.SphereGeometry(r * 1.02, 14, 10), M);
      const m = tube(r0, r1), m2 = tube(r1, r2), top = ball(r0), mid = ball(r1), tip = new THREE.Group(), palm = ball(r2 * 1.25); tip.add(palm);
      if (arm) for (let k = 0; k < 5; k++) { const len = k ? 0.2 - Math.abs(k - 2.4) * 0.018 : 0.12, c = new THREE.CylinderGeometry(0.003, 0.0105, len, 8, 5); c.translate(0, len / 2, 0); const q = new THREE.Mesh(c, M); q.position.set(k ? (k - 2.5) * 0.017 : -s * 0.03, k ? 0.022 : 0, 0); q.rotation.set(-0.35 - 0.06 * k, 0, k ? -(k - 2.5) * 0.11 : s * 0.7); tip.add(q); }
      else { palm.scale.set(1.05, 0.75, 2.5); palm.position.z = -0.07; }
      this.g.add(m, m2, top, mid, tip); this.limbs.push({ s, kind, m, m2, top, mid, tip });
    }
    g.add(this.torso, this.head); g.traverse((o) => { o.frustumCulled = false; }); world.group.add(g); g.userData.keep = true; g.visible = false; this.pos = V(); this.yaw = 0;
  }
  hide(spot) { this.spot = spot; this.state = 'hidden'; this.seen = 0; spot.seen = false; spot.hits = 0; spot.openedBy = null; this.pose(0); }
  // ---- watching you: it leaves its hole, finds a corner or a dark far end of the room, and stares.
  get out() { return this.state === 'peek' || this.state === 'bolt'; }
  back() { this.state = 'hidden'; this.outT = rnd(190, 380); this.mat.uniforms.uFade.value = 0; this.g.rotation.set(0, 0, 0); this.eyes.forEach((e) => (e.visible = true)); this.pose(); }
  stand(x, z, y) { const w = this.w, g = w.groundAt(x, z, y + 0.3); if (Math.abs(g.y - y) > 0.4) return null; const q = V(x, g.y, z), h = q.clone(); w.resolve(h, 0.24, g.y + 0.3, g.y + 1.6); return h.distanceTo(q) > 0.03 ? null : q; }
  watch(pl) {
    const w = this.w, eye = pl.eyePos, y = pl.pos.y, L = []; for (const d of w.L.doors) { if (d.leaf && !d.door?.open) continue; if (Math.abs(d.level * H - y) > 1.2) continue; const D = Math.hypot(d.px - pl.pos.x, d.pz - pl.pos.z); if (D < 4.5 || D > 15) continue; const ax = d.axis === 'x', far = ax ? Math.sign(d.px - pl.pos.x) || 1 : Math.sign(d.pz - pl.pos.z) || 1; for (const s of [-1, 1]) { const o = 0.42, l = 0.98, q = this.stand(d.px + (ax ? far * o : s * l), d.pz + (ax ? s * l : far * o), d.level * H); if (!q) continue; const lean = ax ? V(0, 0, -s) : V(-s, 0, 0), head = q.clone().addScaledVector(lean, 0.45).setY(q.y + 1.5); if (w.clear(head, eye, (c) => c.mat === 'flesh')) L.push({ q, lean, D }); } }
    let far = null; for (let i = 0; i < 70 && !far; i++) { const a = rnd(6.28), d = rnd(8.5, 15), q = this.stand(pl.pos.x + Math.cos(a) * d, pl.pos.z + Math.sin(a) * d, y); if (q && w.clear(q.clone().setY(q.y + 1.5), eye, (c) => c.mat === 'flesh')) far = { q, lean: null }; }
    const unseen = L.filter((o) => V().subVectors(o.q, pl.pos).normalize().dot(pl.fwd) < 0.55 || o.D > 8), k = unseen.length && (rnd() < 0.75 || !far) ? unseen[(rnd() * unseen.length) | 0] : far; if (!k) { this.outT = 6; return false; }
    this.state = 'peek'; this.t = 0; this.eyeT = 0; this.pos.copy(k.q); this.lean = k.lean; this.leanK = 0; this.torso.scale.set(1, 1, 1); this.g.scale.setScalar(1); this.mat.uniforms.uK.value = 0.02; this.mat.uniforms.uFade.value = 0; return true;
  }
  // Seen. It is gone before you can take a step.
  bolt(pl) { this.state = 'bolt'; this.t = 0; const w = this.w; let best = null; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, d = V(Math.cos(a), 0, Math.sin(a)), r = w.ray(this.pos.clone().setY(this.pos.y + 0.9), d, 9), l = r ? r.t : 9, e = this.pos.clone().addScaledVector(d, Math.max(0, l - 0.5)), away = e.distanceTo(pl.pos), hid = w.clear(e.clone().setY(e.y + 1.2), pl.eyePos) ? 0 : 7, sc = Math.min(l, 6) * 0.5 + away * 0.5 + hid + (l < 0.8 ? -20 : 0); if (!best || sc > best.sc) best = { d, sc }; } this.dir = best.d; for (let i = 0; i < 7; i++) this.a.burst({ f: 320, dur: 0.05, vol: 0.5, at: i * 0.085, pos: this.pos, brown: i & 1 }); }
  // Curled up: head and a bulk of black behind it, turned toward the opening.
  pose() {
    const s = this.spot, k = s.scale * (s.type === 'pipe' ? 1.02 : 1.15); this.g.visible = true; this.g.scale.setScalar(k); this.g.position.copy(s.pos); this.g.rotation.set(0, 0, 0); this.mat.uniforms.uFade.value = 0; this.mat.uniforms.uK.value = 0.012;
    this.limbs.forEach((l) => (l.m.visible = l.m2.visible = l.top.visible = l.mid.visible = l.tip.visible = false));
    this.head.position.copy(s.face).multiplyScalar(s.type === 'pipe' ? 0.13 : 0.16); this.torso.scale.set(0.62, 0.42, 0.62); this.torso.position.copy(s.face).multiplyScalar(-0.1); if (s.type === 'locker') { this.torso.scale.set(0.72, 1.35, 0.6); this.torso.position.set(0, -0.85, 0); }
  }
  lookAt(p) { const h = this.head, wp = h.getWorldPosition(V()), d = V().subVectors(p, wp).normalize(); if (this.state === 'hidden') { const f = this.spot.face; const c = d.dot(f); if (c < 0.35) d.addScaledVector(f, 0.35 - c + 0.2).normalize(); } h.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(V(0, 0, -1), d), 0.12); }
  emerge(player, final = false) {
    if (this.puppet) { this.net?.emerge(); return; }
    this.state = 'emerge'; this.t = 0; this.ghost = false; this.stall = this.side = 0; this.lean = null; this.leanK = 0; this.final = final; const s = this.spot, w = this.w;
    const out = s ? s.pos.clone().addScaledVector(s.face, s.type === 'ceiling' ? 0.4 : 1.05) : V(); if (s?.type === 'ceiling' || Math.abs(s?.face.y) > 0.6) { out.x += rnd(-0.3, 0.3); out.z += rnd(-0.3, 0.3); }
    if (final) this.place(player);
    else { this.pos.copy(out); this.swimming = s.type === 'drain'; if (!this.swimming) this.pos.y = Math.max(w.groundAt(out.x, out.z, out.y, 0.6).y, s.area.y - 1); if (s.type === 'cave') { let b = null; for (let i = 0; i < 24; i++) { const a = i * 0.7, R = 1.35 + (i / 24) * 0.8, q = this.stand(s.pos.x + Math.cos(a) * R, s.pos.z + Math.sin(a) * R, s.area.y); if (!q) continue; const k = Math.min(3, q.distanceTo(player.pos)); if (!b || k > b.k) b = { q, k }; } if (b) this.pos.copy(b.q); else this.pos.y = s.area.y; } }
    this.from = s ? s.pos.clone() : this.pos.clone(); this.torso.scale.set(1, 1, 1); this.g.scale.setScalar(1); this.mat.uniforms.uK.value = 0.03; this.a.scream(this.pos);
  }
  // Out of sight but close: used when time runs out.
  place(p) {
    for (let i = 0; i < 60; i++) { const a = rnd(6.28), d = rnd(5, 9), x = p.pos.x + Math.cos(a) * d, z = p.pos.z + Math.sin(a) * d, g = this.w.groundAt(x, z, p.pos.y + 0.5); if (Math.abs(g.y - p.pos.y) > 0.6) continue; const q = V(x, g.y, z), h = q.clone(); this.w.resolve(h, 0.35, g.y + 0.3, g.y + 1.6); if (h.distanceTo(q) > 0.05) continue; if (V(Math.cos(a), 0, Math.sin(a)).dot(p.fwd) > 0.3 && i < 40) continue; if (i < 45) { const w = (this.w.nav ??= new Nav(this.w)).path(q, p.pos, 900); if (!w?.full || w.length > 34) continue; } this.pos.copy(q); return; }
    const s = this.w.areas.find((a) => Math.abs(a.y - p.pos.y) < 1 && !a.room.dbl); this.pos.set(s ? s.room.cx : p.pos.x, s ? s.y : p.pos.y, s ? s.room.cz : p.pos.z);
  }
  update(dt, pl, h) {
    this.t += dt; const pup = this.puppet; if (this.state === 'hunt' && h.net?.on && !pup) pl = h.net.prey(h); h.preyId = pl.id || 0; const eye = pl.eyePos, g = this.g;
    if (this.state === 'hidden') { this.lookAt(eye); const b = Math.sin(U.uTime.value * 0.23) > 0.985 || Math.sin(U.uTime.value * 1.9) > 0.995; this.eyes.forEach((e) => (e.scale.y = b ? 0.1 : 1.25)); if (!pup && !h.won && h.left > 75 && (this.outT -= dt) < 0) { if (this.g.position.distanceTo(eye) < 5.5 || h.fear > 0.3 || pl.swim) this.outT = 8; else this.watch(pl); } return; }
    if (this.state === 'gone') return;
    if (this.state === 'dissolve') { this.mat.uniforms.uFade.value = Math.min(1, this.t / 2.2); this.mat.uniforms.uK.value = 0.03 + this.t * 0.06; if (Math.random() < 0.7) this.fx.puff({ x: this.pos.x, y: this.pos.y + rnd(0.2, 1.6), z: this.pos.z }, 2, { r: 0.01, gr: 0.01, b: 0.012, a: 0.8 }); this.eyes.forEach((e) => (e.visible = this.t < 1.2)); if (this.t > 2.4) { this.state = 'gone'; g.visible = false; h.vanished(); } return; }
    if (this.state === 'flee') { this.mat.uniforms.uFade.value = Math.min(1, this.t / 0.9); if (Math.random() < 0.6) this.fx.puff({ x: this.pos.x, y: this.pos.y + rnd(1.5), z: this.pos.z }, 2, { r: 0.01, gr: 0.01, b: 0.012, a: 0.7 }); if (this.t > 1 && !pup) h.fled(); return; }
    if (!pup && this.state === 'hunt') { const p = this.pos, r = this.w.L.pool; if (p.y < -27 || p.x < 0.1 || p.z < 0.1 || p.x > 47.9 || p.z > 47.9 || (p.y < -1.5 && !(p.x > r.x0 - 0.3 && p.x < r.x1 + 0.3 && p.z > r.z0 - 0.3 && p.z < r.z1 + 0.3))) { this.swimming = false; this.feet.p = this.feet.hop = null; this.place(pl); } }
    const to = V().subVectors(pl.pos, this.pos), d = Math.hypot(to.x, to.z); let speed = 0; if (pup && this.to?.p) { const q = this.to; this.pos.lerp(V(...q.p), 1 - Math.exp(-dt * 13)); speed = q.v; this.lean = q.l ? V(...q.l) : null; this.leanK = q.k; g.position.copy(this.pos); g.scale.setScalar(1); if (this.state === 'bolt') { this.dir ||= V(1, 0, 0); this.mat.uniforms.uFade.value = clamp((this.t - 0.4) / 0.9); } else this.mat.uniforms.uFade.value = 0; }
    if (!pup && this.state === 'peek') {
      const look = V(this.pos.x, this.pos.y + 1.4, this.pos.z); if (this.lean) look.addScaledVector(this.lean, 0.45 * this.leanK); const o = V().subVectors(look, eye), l = o.length(), clear = this.w.clear(look, eye, (c) => c.mat === 'flesh'); this.leanK = damp(this.leanK, 1, 1.6, dt); if (clear && this.t > 0.5 && o.divideScalar(l).dot(pl.fwd) > (l < 7 ? 0.86 : 0.93) && (h.canSee || h.lit > 0.2 || l < 5)) this.eyeT += dt; else this.eyeT = Math.max(0, this.eyeT - dt);
      if (this.eyeT > 0.35) { h.spotted(); this.bolt(pl); } else if (d < 3.4 || h.fear > 0.9) this.bolt(pl); else if (this.t > 26 || (!clear && this.t > 5)) { this.back(); return; }
      g.position.copy(this.pos); g.scale.setScalar(1);
    } else if (!pup && this.state === 'bolt') { speed = 9.5; this.pos.addScaledVector(this.dir, speed * dt); this.w.resolve(this.pos, 0.25, this.pos.y + 0.5, this.pos.y + 1.6); g.position.copy(this.pos); this.leanK = damp(this.leanK || 0, 0, 14, dt); const seen = this.w.clear(this.pos.clone().setY(this.pos.y + 1.2), eye); if (this.t > 0.5) this.mat.uniforms.uFade.value = Math.min(1, (this.t - 0.5) / 0.9); if ((!seen && this.t > 0.35) || this.t > 1.5) { this.back(); return; } }
    if (pup) this.jit = 0; else if (this.state === 'emerge') { const k = clamp(this.t / 1.3); g.position.lerpVectors(this.from, this.pos, k * k * (3 - 2 * k)); g.scale.setScalar(0.5 + 0.5 * k); if (k >= 1) { this.state = 'hunt'; this.t = 0; this.next = 0.7; } } else if (this.state === 'held') { this.jit = rnd(-0.02, 0.02); } else if (this.state === 'hunt') {
      this.next -= dt; speed = this.next > 0 ? 0.6 : this.final ? 6.6 : 5.5;
      const hid = pl === h.pl && !this.final && h.inLocker && !h.inLocker.known ? h.inLocker : null; let goal = pl.pos; if (hid) { this.lostT = (this.lostT || 0) + dt; speed = this.next > 0 ? 0.6 : 2.2; if (!this.nose || (this.noseT -= dt) < 0 || this.nose.distanceTo(this.pos) < 0.5) { this.noseT = 3.5; const a = this.w.areas.find((q) => q.zone === this.w.zoneAt(this.pos.x, this.pos.y + 0.5, this.pos.z)), q = a && this.w.freeSpot(a, 0.4, { mark: false, tries: 8, allowReserved: true }); this.nose = q ? V(q.x, a.y, q.z) : this.pos.clone(); } goal = this.nose; if (this.lostT > 13) { this.lostT = 0; this.state = 'flee'; this.t = 0; h.s.log('It has lost you. The steps stop.', 'good'); return; } } else this.lostT = 0;
      // Something low between you and it: it leans over and reaches.
      this.lunge = !hid && d < 1.95 && this.next <= 0 ? (this.lunge || 0) + dt : 0; const arm = this.lunge > 0.6 && this.w.clear(V(this.pos.x, this.pos.y + 1.45, this.pos.z), V(pl.pos.x, pl.pos.y + Math.min(1.3, (pl.eye || 1.6)), pl.pos.z), (c) => c.mat === 'flesh') ? 1.95 : 1.05;
      if (!hid && d < arm && Math.abs(to.y) < 1.6) { if (this.next <= 0) { this.next = this.final ? 0.8 : 2; h.strike(this.final); if (!this.final) { const u = V(-to.x / d, 0, -to.z / d), r = this.w.ray(this.pos.clone().setY(this.pos.y + 0.9), u, 1.7), b = Math.min(1.3, r ? Math.max(0, r.t - 0.35) : 1.3); this.pos.addScaledVector(u, b); this.w.resolve(this.pos, 0.27, this.pos.y + 0.5, this.pos.y + 1.5); } } speed = 0; }
      // On foot, the way you came: through doorways and up the stairs. Walls stop it. Shut doors only slow it down.
      const inP = pl.inPool && pl.pos.y < -0.4; { const p = this.w.L.pool; if (this.pos.y < -0.3 && this.pos.x > p.x0 && this.pos.x < p.x1 && this.pos.z > p.z0 && this.pos.z < p.z1) this.swimming = true; } if (speed > 0) { if (this.swimming || (inP && h.zone === this.w.zoneAt(this.pos.x, Math.max(0.5, this.pos.y + 0.5), this.pos.z))) { const l = Math.hypot(d, to.y) || 1; this.pos.x += (to.x / l) * speed * 0.7 * dt; this.pos.z += (to.z / l) * speed * 0.7 * dt; this.w.resolve(this.pos, 0.27, this.pos.y + 0.5, this.pos.y + 1.5); const over = this.pos.x > this.w.L.pool.x0 && this.pos.x < this.w.L.pool.x1 && this.pos.z > this.w.L.pool.z0 && this.pos.z < this.w.L.pool.z1; this.swimming = over; this.pos.y = over ? damp(this.pos.y, pl.pos.y, 2.4, dt) : damp(this.pos.y, 0, 12, dt); }
        else { this.feet.step(this.pos, goal, speed, dt, { onDoor: (D, c, q) => { this.bash = (this.bash || 0) + q; if (this.bash > 0.28 && !this.hitD) { this.hitD = true; this.a.hit('metal', this.pos); } if (this.bash < (D.boards || D.lock ? 1.6 : 0.55)) return false; this.bash = 0; this.hitD = false; h.forceDoor(D, this.pos); return false; } }); if (this.feet.dx !== undefined && d > 2) this.head.rotation.y *= 0.9; } }
      const F = this.mat.uniforms.uFade; F.value = damp(F.value, 0, 6, dt);
      g.position.copy(this.pos); g.scale.setScalar(1);
    }
    this.spd = speed; this.gait = (this.gait || 0) + dt * (2 + speed * 2.6); g.rotation.set(0, this.state === 'bolt' ? Math.atan2(-this.dir.x, -this.dir.z) : Math.atan2(-to.x, -to.z), 0); if (this.lean && this.leanK > 0.01) { const l = Math.sign(this.lean.x * Math.cos(g.rotation.y) - this.lean.z * Math.sin(g.rotation.y)) || 1; g.rotation.z = -l * 0.24 * this.leanK; g.position.addScaledVector(this.lean, 0.08 * this.leanK); } g.updateMatrixWorld();
    const T = this.gait, tw = this.state === 'held' ? rnd(-0.03, 0.03) : 0; this.torso.position.set(tw, 1.02 + 0.03 * Math.sin(T * 2), tw); this.torso.rotation.x = -0.28; this.head.position.set(Math.sin(T * 0.7) * 0.03 + tw, 1.6 + 0.02 * Math.sin(T * 2), -0.17);
    const dir = V().subVectors(eye, this.head.getWorldPosition(V())).normalize(), inv = g.getWorldQuaternion(new THREE.Quaternion()).invert(); this.head.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(V(0, 0, -1), dir.applyQuaternion(inv)), 0.2); this.head.rotation.z += Math.sin(T * 9) * 0.02;
    for (const l of this.limbs) { l.m.visible = l.m2.visible = l.top.visible = l.mid.visible = l.tip.visible = true; const ph = T * 1.7 + (l.s > 0 ? 0 : Math.PI) + (l.kind === 'arm' ? Math.PI : 0), arm = l.kind === 'arm', reach = arm && !this.out ? clamp(1.6 - d * 0.5) : 0, a = arm ? V(l.s * 0.24, 1.31, -0.1) : V(l.s * 0.1, 0.66, 0.06), c = arm ? V(l.s * (0.4 - reach * 0.2), 0.45 + reach * 0.75, -0.25 - reach * 0.55 + Math.sin(ph) * 0.3 * (1 - reach)) : V(l.s * 0.17, 0.05 + Math.max(0, Math.cos(ph)) * 0.16, Math.sin(ph) * 0.38), m = a.clone().lerp(c, 0.5).add(arm ? V(l.s * 0.2, 0.05, 0.16) : V(l.s * 0.05, 0.05, -0.16)); if (this.state === 'held' && arm) { c.set(l.s * 0.06, 0.95, -0.38); m.set(l.s * 0.38, 0.98, -0.1); } this.bone(l.m, a, m); this.bone(l.m2, m, c); l.top.position.copy(a); l.mid.position.copy(m); l.tip.position.copy(c); if (arm) l.tip.quaternion.copy(l.m2.quaternion); }
    if (Math.random() < (this.state === 'peek' ? 0.05 : 0.25)) this.fx.add({ x: this.pos.x + rnd(-0.3, 0.3), y: this.pos.y + rnd(0.2, 1.7), z: this.pos.z + rnd(-0.3, 0.3), vy: 0.25, life: 1.1, s0: 0.2, s1: 0.6, a: 0.5, r: 0.01, gr: 0.01, b: 0.012 });
  }
  bone(m, a, b) { m.position.copy(a); const d = V().subVectors(b, a), l = d.length(); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.divideScalar(l || 1)); }
}
