// Two signs of age: paint coming off the walls, and puddles still enough to mirror the room.
import * as THREE from 'three';
import { U, tex, torchU } from './textures.js';
import { DOOR_W, CEIL, wallPoint, wallLen, sideNormal } from './layout.js';
import { Rng } from './util.js';
import { wetBlob } from './wet.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const UVS = { plaster: 4, plasterBlue: 4, dado: 3 };

// ---- paint -----------------------------------------------------------------
// Torn patches (one picture sheet, four shapes) with curls of paint still hanging on their edges and chips on the floor below.
export function peel(w) {
  const { b, L } = w, rng = new Rng(((L.seed || 0) | 0) * 13 + 501);
  // A curl: a strip that starts flat on the wall at p, runs along d and bends out along n.
  const curl = (mat, p, d, n, len, wd, bend) => {
    const side = V().crossVectors(d, n), rows = 5, pts = [], nor = [], q = p.clone(), skew = rng.range(-0.35, 0.35), j = [0, 1, 2, 3, 4, 5].map(() => rng.range(0.82, 1.12));
    for (let i = 0; i <= rows; i++) { const s = i / rows, a = 0.12 + bend * s * s, k = wd * (1 - 0.45 * s * s) * j[i] * 0.5; if (i) q.addScaledVector(d, Math.cos(a) * len / rows).addScaledVector(n, Math.sin(a) * len / rows).addScaledVector(side, skew * len / rows * s); const N = n.clone().multiplyScalar(Math.cos(a)).addScaledVector(d, -Math.sin(a)); for (const e of [-1, 0, 1]) { pts.push(q.clone().addScaledVector(side, e * k).addScaledVector(N, e ? 0 : wd * 0.06)); nor.push(N); } }
    for (const [m, f] of [[mat, 1], ['peelBack', -1]]) {
      const B = b.bucket(m), k = B.pos.length / 3, s = UVS[mat]; pts.forEach((o, i) => { B.pos.push(o.x, o.y, o.z); B.nor.push(nor[i].x * f, nor[i].y * f, nor[i].z * f); B.uv.push((Math.abs(n.x) > 0.5 ? o.z : o.x) / s, o.y / s); });
      for (let r = 0; r < rows; r++) for (let c = 0; c < 2; c++) { const i = k + r * 3 + c, t = [i, i + 1, i + 3, i + 1, i + 4, i + 3]; B.idx.push(...(f > 0 ? t : [t[0], t[2], t[1], t[3], t[5], t[4]])); }
    }
  };
  for (const a of w.areas) {
    const z = a.zone, r = a.room; if (z.wall !== 'plaster' && z.wall !== 'plasterBlue' && !z.dado) continue; b.zone = z.key;
    const round = [0, 1, 2, 3].reduce((s, q) => s + wallLen(r, q), 0), wear = rng.weighted({ 0: 1.2, 1: 3, 2: 3, 3: 1.6 }) * (b.clean.has(z.key) ? 0.5 : 1), n = Math.round((round / 16) * wear * 1.25), done = [];
    for (let i = 0; i < n; i++) for (let t = 0; t < 14; t++) {
      const low = z.dado && (z.wall === 'brick' || z.wall === 'concrete' || rng.chance(0.45)), s = rng.int(0, 3), len = wallLen(r, s), k = rng.range(0.75, low ? 1.15 : 2), wd = k * rng.range(0.95, 1.25);
      if (len < wd + 0.4) continue; const u = rng.range(wd / 2 + 0.14, len - wd / 2 - 0.14), y = low ? rng.range(k / 2 + 0.03, Math.max(k / 2 + 0.04, 1.26 - k * 0.42)) : rng.range((z.dado ? 1.36 : 0.05) + k * 0.44, CEIL - 0.25 - k / 2);
      if (a.doors.some((d) => w.sideOf(r, d) === s && Math.abs((s < 2 ? d.pz - r.z0 : d.px - r.x0) - u) < DOOR_W / 2 + 0.12 + wd / 2) || (r.kind === 'pool' && s === L.pool.side) || done.some((o) => o[0] === s && Math.abs(o[1] - u) < (o[3] + wd) * 0.46 && Math.abs(o[2] - y) < (o[4] + k) * 0.46)) continue;
      done.push([s, u, y, wd, k]); const nn = sideNormal(s), N = V(nn[0], 0, nn[1]), q = wallPoint(r, s, u, 0.1262), c = V(q[0], a.y + y, q[1]), turn = rng.chance(0.5) ? -1 : 1, up = V(0, turn, 0), X = V().crossVectors(up, N), cell = (low ? 0 : 2) + rng.int(0, 1), mat = low ? 'dado' : z.wall, back = [];
      b.decal('peel', c, N, up, wd, k); { const B = b.bucket('peel'), x0 = (cell % 2) * 0.5, y0 = (cell >> 1) * 0.5; for (let j = B.uv.length - 18; j < B.uv.length; j += 2) { B.uv[j] = x0 + B.uv[j] * 0.5; B.uv[j + 1] = y0 + B.uv[j + 1] * 0.5; } }
      const E = tex.peelEdge[cell]; for (let j = rng.int(5, 11); j > 0; j--) {
        const e = rng.pick(E), p = c.clone().addScaledVector(X, (e[0] - 0.5) * wd).addScaledVector(up, (e[1] - 0.5) * k), d = X.clone().multiplyScalar(-e[2]).addScaledVector(up, -e[3]).normalize(); if (back.some((o) => o.distanceTo(p) < 0.1) || p.y < a.y + 0.06) continue; back.push(p);
        const top = d.y < -0.3, l = rng.range(0.07, 0.15) * (top ? rng.range(1, 2) : 1), g = p.clone().addScaledVector(d, l / 2), m = 0.07; p.addScaledVector(d, -0.012).addScaledVector(N, 0.0015);
        if (!w.clearBox(g.x - m - N.x * 0, g.y - m, g.z - m, g.x + m + N.x * 0.03, g.y + m, g.z + m + N.z * 0.03, 0)) continue; curl(mat, p, d, N, l, rng.range(0.07, 0.17) * (top ? 1.25 : 1), rng.range(0.7, 2.7));
      }
      // what already came off
      for (let j = rng.int(4, 13); j > 0; j--) {
        const o = wallPoint(r, s, u + rng.range(-0.6, 0.6) * wd, 0.16 + rng.f() ** 2 * 0.75), f = w.groundAt(o[0], o[1], a.y + 0.2).y; if (Math.abs(f - a.y) > 0.04 || w.solidAt(a, o[0], o[1])) continue;
        const R = rng.range(0.015, 0.055), n5 = 5, ph = rng.range(0, 6.28), tilt = rng.range(0, 0.35), P = Array.from({ length: n5 }, (_, i2) => { const e = ph + (i2 / n5) * 6.283, q2 = R * rng.range(0.6, 1.25); return V(o[0] + Math.cos(e) * q2, a.y + 0.004 + rng.range(0, 0.003) + Math.max(0, Math.cos(e)) * q2 * tilt, o[1] + Math.sin(e) * q2); });
        b.poly(rng.chance(0.55) ? mat : 'peelBack', P, UP);
      }
      break;
    }
  }
}

// ---- puddles that mirror ----------------------------------------------------
// The room is photographed once per puddle while the level loads (once as it is lit, once as bare colour so the torch can light the reflection too). After that it costs two texture reads.
const FS = `varying vec3 vP; varying vec2 vUv; uniform float uT, uPower, fInt, uMask, uSeed; uniform vec3 fPos, fDir, uC, uA, uB, uTint; uniform sampler2D map; uniform samplerCube lit, raw;
  void main() {
    float cover = 1.0; if (uMask > 0.5) { float e = texture2D(map, vUv).a / 0.72 + 0.16 * sin(vP.x * 9.0 + uSeed) * sin(vP.z * 11.0 - uSeed) + 0.07 * sin(vP.x * 31.0 + vP.z * 23.0); cover = smoothstep(0.3, 0.62, e); } if (cover < 0.01) discard;
    vec2 q = vP.xz; vec3 n = normalize(vec3(0.0035 * sin(q.x * 5.1 + uT * 0.6 + 1.7 * sin(q.y * 2.7)) + 0.0025 * sin(q.y * 13.0 - uT * 0.9 + q.x * 6.0), 1.0, 0.0035 * sin(q.y * 4.6 - uT * 0.5 + 1.5 * sin(q.x * 3.1)) + 0.0025 * sin(q.x * 12.0 + uT * 0.8)));
    vec3 v = cameraPosition - vP; float D = length(v); v /= D; float fr = 0.28 + 0.72 * pow(1.0 - max(dot(n, v), 0.0), 2.0); vec3 r = reflect(-v, n); r.y = max(r.y, 0.004);
    vec3 t3 = max((uB - vP) / r, (uA - vP) / r); vec3 H = vP + r * min(t3.x, min(t3.y, t3.z)), c = H - uC;
    vec3 l = H - fPos; float d = length(l); l /= max(d, 0.001); float torch = fInt * smoothstep(0.85, 0.985, dot(l, fDir)) * 5.2 / (0.5 + pow(d, 1.55));
    vec3 col = textureCube(lit, c).rgb * mix(0.35, 1.0, uPower) + min(textureCube(raw, c).rgb, vec3(1.0)) * torch;
    vec3 k = vP - fPos; float kl = length(k); k /= max(kl, 0.001); float cone = fInt * smoothstep(0.86, 0.98, dot(k, fDir)); float glint = pow(max(dot(r, -k), 0.0), 400.0) * cone * 2.5;
    float a = cover * clamp(0.76 + 0.3 * fr, 0.0, 1.0); vec3 body = uTint * (0.25 + cone / (1.0 + kl * kl * 0.12)); gl_FragColor = vec4((col * fr + glint + body) * cover, a);
  }`;
export class Mirrors {
  constructor(w) { this.w = w; this.list = []; this.rts = []; this.rng = new Rng(((w.L.seed || 0) | 0) * 7 + 77); }
  // Would a puddle here mirror? Some do, in rooms with clear air, up to six in a level.
  want(p, k) { const z = p.area?.zone; return !!z && this.list.length < 6 && z.air === 'clear' && !z.flood && !this.list.some((m) => m.zone === z) && this.rng.chance(k); }
  // Water that stands so still the whole room lies upside down in it.
  still(a, y, box, yes) { const z = a.zone; if (!yes || this.list.length > 6 || z.air !== 'clear') return false; const cx = (box[0] + box[2]) / 2, cz = (box[1] + box[3]) / 2, m = new THREE.Mesh(new THREE.PlaneGeometry(box[2] - box[0], box[3] - box[1]).rotateX(-Math.PI / 2), this.mat({ x: cx, y, z: cz, area: a }, 0)); m.position.set(cx, y, cz); m.renderOrder = 1; m.zone = z; this.w.group.add(m); z.still = true; return true; }
  mat(p, mask) {
    const w = this.w, a = p.area, r = a.room, z = a.zone, m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'varying vec3 vP; varying vec2 vUv; void main() { vUv = uv; vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }', fragmentShader: FS,
      uniforms: { uT: U.uTime, uPower: U.uPower, ...torchU, map: { value: tex.puddle }, lit: { value: null }, raw: { value: null }, uMask: { value: mask }, uSeed: { value: this.rng.range(0, 40) }, uTint: { value: new THREE.Color(0.006, 0.0065, 0.0055) }, uC: { value: V(p.x, p.y + 0.35, p.z) }, uA: { value: V(r.x0 + 0.125, a.y - 0.1, r.z0 + 0.125) }, uB: { value: V(r.x1 - 0.125, a.y + w.topAt(a, p.x, p.z), r.z1 - 0.125) } } });
    this.list.push({ m, zone: z, a }); return m;
  }
  add(p, s, dir) { wetBlob(this.w.b, 'puddle', p, V(-dir.x, 0, -dir.z), s, s); const g = new THREE.PlaneGeometry(s, s).rotateX(-Math.PI / 2), m = new THREE.Mesh(g, this.mat(p, 1)); m.position.set(p.x, p.y + 0.016, p.z); m.rotation.y = Math.atan2(dir.x, dir.z); m.renderOrder = 1; m.zone = p.area.zone; this.w.group.add(m); }
  shoot(renderer, scene, size) {
    const kids = this.w.group.children, amb = U.uAmb.value.clone(), pow = U.uPower.value;
    for (const { m, zone: z } of this.list) {
      const was = kids.map((o) => o.visible); kids.forEach((o) => { const u = o.userData; if (u.zone !== undefined ? u.zone !== z.key : o.position.lengthSq() < 1e-6 || o.position.x < z.x0 || o.position.x > z.x1 || o.position.z < z.z0 || o.position.z > z.z1 || o.position.y < z.y0 - 0.5 || o.position.y > z.y1 || o.material === m || o.material?.isShaderMaterial) o.visible = false; });
      for (const k of ['lit', 'raw']) { const raw = k === 'raw', rt = new THREE.WebGLCubeRenderTarget(size, { type: raw ? THREE.UnsignedByteType : THREE.HalfFloatType, generateMipmaps: false }), cc = new THREE.CubeCamera(0.06, 60, rt); cc.position.copy(m.uniforms.uC.value); if (raw) { U.uAmb.value.setRGB(1, 1, 1); U.uPower.value = 0; } scene.add(cc); cc.update(renderer, scene); scene.remove(cc); U.uAmb.value.copy(amb); U.uPower.value = pow; m.uniforms[k].value = rt.texture; this.rts.push(rt); }
      kids.forEach((o, i) => { o.visible = was[i]; });
    }
  }
  dispose() { for (const r of this.rts) r.dispose(); for (const q of this.list) q.m.dispose(); this.rts.length = 0; }
}
