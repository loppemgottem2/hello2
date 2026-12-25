// Soft particles (steam, gas, fog, sparks, drips), dust motes and the post-processing chain.
import * as THREE from 'three';
import { tex, U, torchU } from './textures.js';
import { rnd } from './util.js';

const LIT = `uniform vec3 fPos; uniform vec3 fDir; uniform float fInt;
  float torch(vec3 p) { vec3 d = p - fPos; float l = length(d); d /= max(l, 0.001); return fInt * smoothstep(0.86, 0.985, dot(d, fDir)) / (1.0 + l * l * 0.09); }`;
export { torchU };

export class Particles {
  constructor(scene, max = 1000) {
    this.max = max; this.n = 0; this.i = 0;
    this.p = Array.from({ length: max }, () => ({ life: 0 }));
    const g = (this.g = new THREE.BufferGeometry());
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.siz = new Float32Array(max * 2); this.box = new Float32Array(max * 4); this.lev = new Float32Array(max * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('col', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('siz', new THREE.BufferAttribute(this.siz, 2).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('box', new THREE.BufferAttribute(this.box, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('lev', new THREE.BufferAttribute(this.lev, 2).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { map: { value: tex.puff }, uH: { value: 600 }, uAmb: U.uAmb, uDyn: U.uDyn, uPower: U.uPower, ...torchU },
      vertexShader: `attribute vec4 col, box; attribute vec2 siz, lev; varying vec4 vC, vB; varying vec2 vL; varying vec3 vP, vR, vT; varying float vS; uniform float uH; uniform vec3 uAmb; uniform vec3 uDyn; uniform float uPower; ${LIT}
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float d = -mv.z;
          float ps = min(siz.x * uH / max(d, 0.05), 900.0), ws = ps * max(d, 0.05) / uH; gl_PointSize = ps; vS = siz.y; vB = box; vL = lev; vP = position; vR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * ws; vT = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * ws;
          vec3 l = siz.y > 0.5 ? vec3(1.0) : uAmb * 2.0 + uDyn * uPower * 1.1 + vec3(1.0, 0.94, 0.8) * torch(position) * 1.5;
          vC = vec4(col.rgb * l, col.a * (siz.y > 0.5 ? 1.0 : smoothstep(0.15, 1.3, d))); }`,
      fragmentShader: `uniform sampler2D map; varying vec4 vC, vB; varying vec2 vL; varying vec3 vP, vR, vT; varying float vS;
        // A cloud sprite is cut off where its own room ends, so it never shows on the far side of a wall.
        void main() { float a = vS > 0.5 ? smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) : texture2D(map, gl_PointCoord).a; if (vB.x < vB.z) { vec3 p = vP + vR * (gl_PointCoord.x - 0.5) + vT * (0.5 - gl_PointCoord.y); float e = min(min(p.x - vB.x, vB.z - p.x), min(min(p.z - vB.y, vB.w - p.z), min(p.y - vL.x, vL.y - p.y))); a *= smoothstep(0.0, 0.3, e); } if (a * vC.a < 0.004) discard; gl_FragColor = vec4(vC.rgb, vC.a * a); }`,
    });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 5; scene.add(this.pts);
  }
  // add: glow (ignores lighting). s0/s1 sizes, a alpha, g gravity.
  add(o) { const q = this.p[this.i]; this.i = (this.i + 1) % this.max; Object.assign(q, { vx: 0, vy: 0, vz: 0, s0: 0.3, s1: 0.8, a: 0.2, g: 0, r: 0.8, gr: 0.8, b: 0.8, glow: 0, drag: 0, floor: -99, zone: null }, o); q.max = q.life; }
  update(dt) {
    let n = 0;
    for (const q of this.p) {
      if (q.life <= 0) continue; q.life -= dt; if (q.life <= 0) continue;
      q.vy -= q.g * dt; const k = Math.exp(-q.drag * dt); q.vx *= k; q.vy *= k; q.vz *= k;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.y < q.floor) { if (q.glow) { q.y = q.floor; q.vy *= -0.4; } else { q.life = 0; q.onEnd?.(q); continue; } }
      const t = 1 - q.life / q.max, a = q.a * Math.min(1, t * 7) * Math.min(1, (1 - t) * 2.2);
      this.pos[n * 3] = q.x; this.pos[n * 3 + 1] = q.y; this.pos[n * 3 + 2] = q.z;
      this.col[n * 4] = q.r; this.col[n * 4 + 1] = q.gr; this.col[n * 4 + 2] = q.b; this.col[n * 4 + 3] = a;
      this.siz[n * 2] = q.s0 + (q.s1 - q.s0) * t; this.siz[n * 2 + 1] = q.glow; const Z = q.zone; if (Z) { this.box[n * 4] = Z.x0 + 0.12; this.box[n * 4 + 1] = Z.z0 + 0.12; this.box[n * 4 + 2] = Z.x1 - 0.12; this.box[n * 4 + 3] = Z.z1 - 0.12; this.lev[n * 2] = Z.y0; this.lev[n * 2 + 1] = Z.y1; } else this.box[n * 4] = this.box[n * 4 + 2] = 0; n++;
    }
    this.g.setDrawRange(0, n); for (const k of ['position', 'col', 'siz', 'box', 'lev']) this.g.attributes[k].needsUpdate = true;
  }
  sparks(p, n = 14, col = [6, 4.4, 2]) { for (let i = 0; i < n; i++) this.add({ x: p.x, y: p.y, z: p.z, vx: rnd(-2, 2), vy: rnd(-0.5, 2.8), vz: rnd(-2, 2), g: 9, life: rnd(0.25, 0.8), s0: 0.022, s1: 0.008, a: 1, glow: 1, r: col[0], gr: col[1], b: col[2], floor: p.floor ?? -99 }); }
  puff(p, n, o = {}) { for (let i = 0; i < n; i++) this.add({ x: p.x + rnd(-0.1, 0.1), y: p.y + rnd(-0.1, 0.1), z: p.z + rnd(-0.1, 0.1), vx: rnd(-0.6, 0.6), vy: rnd(-0.2, 0.6), vz: rnd(-0.6, 0.6), drag: 2, life: rnd(0.7, 1.8), s0: 0.15, s1: 0.8, a: 0.5, r: 0.4, gr: 0.36, b: 0.3, ...o }); }
}

// Specks: in the deep pool below where its own silt ends, and dust in the air of the rooms, in drifting patches. Never in the air above the pool.
export class Motes {
  constructor(scene, n = 900) {
    const g = new THREE.BufferGeometry(), a = new Float32Array(n * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random();
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    this.u = { uT: U.uTime, uC: { value: new THREE.Vector3() }, uH: { value: 600 }, uK: { value: 1 }, uUnder: { value: 0 }, uPool: { value: new THREE.Vector4() }, uTint: { value: new THREE.Color(1, 0.92, 0.75) }, uDyn: U.uDyn, uPower: U.uPower, ...torchU };
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u,
      vertexShader: `uniform float uT; uniform vec3 uC; uniform float uH; uniform float uK, uUnder; uniform vec4 uPool; uniform vec3 uDyn; uniform float uPower; varying float vA; ${LIT}
        void main() { vec3 s = position; vec3 B = vec3(7.0, 4.0, 7.0);
          vec3 q = s * B + vec3(sin(uT * 0.13 + s.y * 40.0), -uT * 0.05 + sin(uT * 0.2 + s.x * 30.0) * 0.3, cos(uT * 0.11 + s.x * 50.0)) * 0.5;
          vec3 p = mod(q - uC + B * 0.5, B) - B * 0.5 + uC; vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; float d = -mv.z;
          gl_PointSize = clamp((0.004 + 0.007 * fract(s.x * 91.0)) * uH / max(d, 0.1), 1.0, 7.0); vA = (torch(p) * 0.55 + dot(uDyn, vec3(0.05)) * uPower) * uK * smoothstep(0.2, 0.7, d);
          float inPool = step(uPool.x, p.x) * step(p.x, uPool.z) * step(uPool.y, p.z) * step(p.z, uPool.w);
          vA *= uUnder > 0.5 ? smoothstep(-3.0, -3.8, p.y) : 1.0 - inPool; }`,
      fragmentShader: `varying float vA; uniform vec3 uTint; void main() { gl_FragColor = vec4(uTint, vA * smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5))); }`,
    })); this.pts.frustumCulled = false; this.pts.renderOrder = 6; scene.add(this.pts);
  }
}

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export class Post {
  constructor(r) {
    this.r = r; const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.main = new THREE.WebGLRenderTarget(4, 4, { ...o, samples: 4 }); this.a = new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: false }); this.b = this.a.clone();
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.blur = new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() }, k: { value: 0 } }, vertexShader: VS,
      fragmentShader: `uniform sampler2D t; uniform vec2 d; uniform float k; varying vec2 vUv;
        vec3 s(vec2 o) { vec3 c = min(texture2D(t, vUv + o).rgb, vec3(12.0)); if (k > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(k, k * 2.6, l); } return c; }
        void main() { vec3 c = s(vec2(0.0)) * 0.227 + (s(d * 1.385) + s(-d * 1.385)) * 0.316 + (s(d * 3.231) + s(-d * 3.231)) * 0.0703; gl_FragColor = vec4(c, 1.0); }` });
    this.u = { t: { value: this.main.texture }, bl: { value: this.b.texture }, uT: U.uTime, res: { value: new THREE.Vector2() }, hurt: { value: 0 }, low: { value: 0 }, blurry: { value: 0 }, warp: { value: 0 }, under: { value: 0 }, black: { value: 1 }, sick: { value: 0 }, mind: { value: 0 }, eye: { value: 0 }, trip: { value: 0 }, murk: { value: 0 }, wet: { value: 0 }, muck: { value: 0 }, stroke: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 0, 1)) }, gain: { value: 1.25 } };
    this.fin = new THREE.ShaderMaterial({ depthTest: false, uniforms: this.u, vertexShader: VS,
      fragmentShader: `uniform sampler2D t; uniform sampler2D bl; uniform float uT, hurt, low, blurry, warp, under, black, sick, mind, eye, trip, murk, gain, wet, muck; uniform vec4 stroke[3]; uniform vec2 res; varying vec2 vUv;
        float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
        float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        // Water on the eye as a height field: beads that sit, drops that slide in fits and leave a wet trail, a running film when there is a lot of it.
        float lens(vec2 p) {
          float z = 0.0; for (int k = 0; k < 2; k++) { float s = k == 0 ? 9.0 : 21.0; vec2 g = p * s + float(k) * 5.3, i = floor(g), f = fract(g) - 0.5; float a = h(i), b = h(i + 17.0), e = h(i + 41.0), R = (0.1 + 0.3 * e * e) * smoothstep(b * 0.95, b * 0.95 + 0.22, wet); vec2 q = f - (vec2(a, e) - 0.5) * 0.3; q *= vec2(1.0 + 0.3 * a, 0.86); q.x += 0.05 * sin(q.y * 14.0 + a * 6.0); if (R > 0.01) z = max(z, sqrt(max(0.0, 1.0 - dot(q, q) / (R * R))) * R / s); }
          for (int k = 0; k < 2; k++) { float n = k == 0 ? 7.0 : 12.0, c0 = floor(p.x * n), r = h(vec2(c0, float(k) + 3.0)), T = uT * (0.09 + 0.2 * r) + r * 9.0, id = floor(T), y = fract(T); y += 0.045 * sin(y * 21.0 + r * 6.0); float o = h(vec2(c0 + id * 13.0, 5.0)); if (o > wet * 1.15) continue; float Y = 1.12 - y * 1.3, X = (c0 + 0.3 + 0.4 * h(vec2(c0, id))) / n + 0.006 * sin(p.y * 19.0 + r * 9.0) + 0.003 * sin(p.y * 47.0 + o * 20.0), R = (0.011 + 0.011 * o) * (k == 0 ? 1.0 : 0.7); vec2 q = p - vec2(X, Y); q.y *= q.y > 0.0 ? 0.55 : 0.95; z = max(z, sqrt(max(0.0, 1.0 - dot(q, q) / (R * R))) * R); float up = p.y - Y; if (up > 0.0) { float W = R * 0.62 * exp(-up * 1.9), dx = abs(p.x - X); W *= 0.75 + 0.4 * sin(p.y * 60.0 + o * 30.0) * smoothstep(0.05, 0.4, up); z = max(z, sqrt(max(0.0, 1.0 - dx * dx / (W * W))) * W * 0.55); } }
          float film = smoothstep(0.5, 1.0, wet); if (film > 0.0) z += film * 0.02 * vn(vec2(p.x * 6.0 + 0.6 * sin(p.y * 3.0), p.y * 2.0 + uT * 1.9)) + film * 0.006 * vn(vec2(p.x * 17.0, p.y * 5.0 + uT * 3.1)); return z; }
        void main() {
          vec2 uv = vUv, c = uv - 0.5; float r = length(c * vec2(1.15, 1.0));
          uv += warp * 0.03 * vec2(sin(uv.y * 9.0 + uT * 1.3) + 0.5 * sin(uv.y * 23.0 - uT * 2.1), cos(uv.x * 8.0 + uT * 1.1));
          uv += warp * c * 0.12 * sin(uT * 0.8 + r * 7.0);
          uv += under * 0.006 * vec2(sin(uv.y * 14.0 + uT * 1.7), cos(uv.x * 12.0 + uT * 1.4));
          float wz = 0.0, wg = 0.0; if (wet > 0.015) { vec2 p = vec2(vUv.x * res.x / res.y, vUv.y); wz = lens(p); vec2 G = vec2(lens(p + vec2(0.0016, 0.0)) - wz, lens(p + vec2(0.0, 0.0016)) - wz) / 0.0016; wg = min(length(G), 2.0); G /= max(1.0, length(G) / 1.6); float keep = 1.0; for (int k = 0; k < 3; k++) if (stroke[k].z > 0.0) { float x = stroke[k].w > 0.0 ? vUv.x : 1.0 - vUv.x, y = abs(vUv.y - stroke[k].x + 0.09 * (x - 0.5) * (x - 0.5) * 4.0 + 0.02 * vn(vec2(vUv.x * 9.0, vUv.y * 60.0))); keep *= 1.0 - stroke[k].z * smoothstep(0.21, 0.15, y) * smoothstep(stroke[k].y, stroke[k].y - 0.1, x); } wz *= keep; wg *= keep; G *= keep; uv += G * 0.045 * vec2(res.y / res.x, 1.0); }
          uv = clamp(uv, 0.001, 0.999);
          float ca = 0.0011 + 0.006 * warp + 0.004 * hurt + 0.003 * mind; vec2 o = c * r * ca * 3.0;
          vec3 col = vec3(texture2D(t, uv + o).r, texture2D(t, uv).g, texture2D(t, uv - o).b);
          vec3 soft = texture2D(bl, uv).rgb;
          float side = eye > 0.0 ? smoothstep(0.46, 0.54, vUv.x) * eye : 0.0, blr = max(blurry, side * 1.9);
          if (blr > 0.01) { vec3 s = vec3(0.0); float k = blr * 0.012; for (int i = 0; i < 12; i++) { float a = float(i) * 2.4, q = sqrt((float(i) + 0.5) / 12.0) * k; s += texture2D(t, uv + vec2(cos(a), sin(a)) * q * vec2(res.y / res.x, 1.0)).rgb; } s /= 12.0;
            vec3 dbl = texture2D(t, uv + vec2(0.02 * blr * sin(uT * 0.7), 0.008 * blr)).rgb; col = mix(col, mix(s, dbl, 0.3), min(1.0, blr * 1.6)); col = mix(col, col * vec3(1.05, 0.72, 0.68) + vec3(0.012, 0.002, 0.003), side); }
          col += soft * 0.55; if (wz > 0.0) { col *= 1.0 - 0.17 * wg; col += soft * 0.1 * smoothstep(0.9, 1.6, wg); float m = muck * smoothstep(0.0, 0.006, wz); col = mix(col, col * vec3(0.42, 0.29, 0.13) + vec3(0.004, 0.0025, 0.0008), m * 0.9); }
          col = mix(col, col * vec3(0.55, 0.95, 0.9) + vec3(0.0, 0.004, 0.004), under);
          col = mix(col, col * vec3(0.92, 1.1, 0.72), sick);
          if (trip > 0.01) { float a = trip * (0.9 + 0.5 * sin(uT * 0.6)) * sin(uT * 0.37 + r * 3.0); vec3 k = vec3(0.57735); col = max(vec3(0.0), col * cos(a) + cross(k, col) * sin(a) + k * dot(k, col) * (1.0 - cos(a))) * (1.0 + 0.35 * trip); }
          col = aces(col * gain);
          float g = dot(col, vec3(0.3, 0.59, 0.11)); col = mix(col, vec3(g), 0.14 + 0.45 * low + 0.25 * mind);
          col *= vec3(1.0, 0.985, 0.94);
          float v = smoothstep(0.95 - 0.25 * max(low, mind) - 0.2 * blurry, 0.28, r); col *= mix(0.25, 1.0, v);
          col = mix(col, vec3(0.32, 0.01, 0.005), hurt * smoothstep(0.25, 0.85, r) * 0.62);
          col = mix(col, vec3(0.2, 0.0, 0.0), low * smoothstep(0.42, 0.85, r) * (0.45 + 0.25 * sin(uT * 5.0)));
          col = pow(col, vec3(1.0 / 2.2));
          col += (h(vUv * res + fract(uT) * 91.0) - 0.5) * (0.035 + 0.05 * mind + murk);
          gl_FragColor = vec4(col * black, 1.0); }` });
  }
  size(w, h) { this.main.setSize(w, h); this.a.setSize(w >> 2, h >> 2); this.b.setSize(w >> 2, h >> 2); this.u.res.value.set(w, h); }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  // Nearest first: whatever hides behind a near wall is then never coloured in. The picture is the same, the graphics chip does less.
  near(o, frame) {
    const u = o.userData; if (u.nf === frame) return u.nd; u.nf = frame; const e = this.eye, b = u.box; if (b) return (u.nd = b.distanceToPoint(e)); const m = o.matrixWorld.elements; return (u.nd = Math.hypot(m[12] - e.x, m[13] - e.y, m[14] - e.z));
  }
  render(scene, cam) {
    if (!this.eye) { this.eye = new THREE.Vector3(); this.fr = 0; this.r.setOpaqueSort((a, b) => {
      let d = a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder; if (d) return d; const A = a.object.userData.box ? 1 : 0, B = b.object.userData.box ? 1 : 0; if (A !== B) return B - A;
      // The building goes first, nearest part before the next. All the small things after it, one material at a time: changing material is what costs a phone most.
      if (A && (d = Math.floor(this.near(a.object, this.fr) / 5) - Math.floor(this.near(b.object, this.fr) / 5))) return d; return a.material.id - b.material.id || a.z - b.z || a.id - b.id;
    }); }
    cam.getWorldPosition(this.eye); this.fr++;
    this.r.setRenderTarget(this.main); this.r.clear(); const c = scene.userData.cull; c?.hide(cam); this.r.render(scene, cam); c?.back();
    const b = this.blur.uniforms, w = this.a.width, h = this.a.height;
    b.t.value = this.main.texture; b.d.value.set(1 / w, 0); b.k.value = 0.75; this.pass(this.blur, this.a);
    b.k.value = 0; b.t.value = this.a.texture; b.d.value.set(0, 1.4 / h); this.pass(this.blur, this.b);
    b.t.value = this.b.texture; b.d.value.set(3 / w, 0); this.pass(this.blur, this.a); b.t.value = this.a.texture; b.d.value.set(0, 3 / h); this.pass(this.blur, this.b);
    this.pass(this.fin, null);
  }
}
