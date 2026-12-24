// Procedural, tileable PBR textures and the shared material library.
import * as THREE from 'three';
import { Rng, clamp, smooth, lerp } from './util.js';

const S = 512, M = S - 1;

function fbm(seed, px, py, oct, ridged = false) {
  const out = new Float32Array(S * S);
  const rng = new Rng(seed);
  let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const w = px << o, h = py << o;
    if (w > S || h > S) break;
    const g = new Float32Array(w * h);
    for (let i = 0; i < g.length; i++) g[i] = rng.f();
    for (let y = 0; y < S; y++) {
      const fy = (y / S) * h, y0 = fy | 0, y1 = (y0 + 1) % h;
      let ty = fy - y0; ty = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < S; x++) {
        const fx = (x / S) * w, x0 = fx | 0, x1 = (x0 + 1) % w;
        let tx = fx - x0; tx = tx * tx * (3 - 2 * tx);
        const a = g[y0 * w + x0], b = g[y0 * w + x1], c = g[y1 * w + x0], d = g[y1 * w + x1];
        let v = a + (b - a) * tx + (c - a + (a - b - c + d) * tx) * ty;
        if (ridged) v = 1 - Math.abs(v * 2 - 1);
        out[y * S + x] += v * amp;
      }
    }
    tot += amp; amp *= 0.55;
  }
  // Normalise to roughly 0..1 with contrast.
  let lo = 1e9, hi = -1e9;
  for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  return out;
}

let N;
const at = (a, x, y) => a[((y & M) << 9) | (x & M)];
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

const RUST_D = [44, 24, 15], RUST_M = [94, 52, 30], RUST_L = [142, 84, 46];
function rustCol(x, y) {
  const a = at(N.a, x, y), b = at(N.b, x + 90, y + 33), f = at(N.fine, x, y);
  let c = mix3(RUST_D, RUST_M, smooth(0.25, 0.62, a * 0.7 + b * 0.3));
  c = mix3(c, RUST_L, smooth(0.55, 0.85, b * 0.6 + f * 0.4) * 0.75);
  const k = 0.75 + f * 0.45;
  return { r: c[0] * k, g: c[1] * k, b: c[2] * k, h: a * 0.35 + b * 0.3 + f * 0.35, o: 0.78 + f * 0.2, m: 0.25 };
}
const DEFS = {
  rust: { n: 2.6, f: rustCol },
  pipe: { n: 2.0, f(x, y) {
    const r = rustCol(x, y), s = at(N.streak, x, y), a = at(N.a, x + 200, y);
    const t = smooth(0.42, 0.6, a * 0.55 + s * 0.45);
    const g = 58 + at(N.fine, x, y) * 26;
    return { r: lerp(g * 1.02, r.r, t), g: lerp(g, r.g, t), b: lerp(g * 0.94, r.b, t), h: r.h * t + 0.62 * (1 - t), o: lerp(0.5, r.o, t), m: lerp(0.65, 0.2, t) };
  } },
  paint: { n: 2.4, f(x, y) { return painted(x, y, [74, 92, 84]); } },
  paintRed: { n: 2.4, f(x, y) { return painted(x, y, [112, 40, 32]); } },
  paintYellow: { n: 2.4, f(x, y) { return painted(x, y, [150, 116, 38]); } },
  concrete: { n: 1.8, f(x, y) {
    const a = at(N.a, x, y), b = at(N.b, x, y), f = at(N.fine, x, y), cr = at(N.crack, x, y);
    let k = 62 + a * 44 + f * 20 - 8;
    const stain = smooth(0.55, 0.8, at(N.a, x + 130, y + 300));
    k *= 1 - stain * 0.4;
    const crack = smooth(0.955, 0.985, cr);
    k *= 1 - crack * 0.65;
    return { r: k * 1.03 + stain * 9, g: k * 0.98 + stain * 2, b: k * 0.9, h: 0.5 + f * 0.22 + b * 0.3 - crack * 0.7, o: 0.93 - stain * 0.3, m: 0 };
  } },
  plaster: { n: 2.0, f(x, y) { return wall(x, y, [118, 124, 106]); } },
  plasterBlue: { n: 2.0, f(x, y) { return wall(x, y, [92, 110, 114]); } },
  dado: { n: 2.0, f(x, y) { return wall(x, y, [52, 70, 60]); } },
  brick: { n: 3.2, f(x, y) {
    const row = (y / 32) | 0, ox = (x + (row & 1) * 32) & M, col = (ox / 64) | 0;
    const u = ox % 64, v = y % 32, f = at(N.fine, x, y), a = at(N.a, x, y);
    const e = Math.min(u, 63 - u, v, 31 - v) + (at(N.b, x, y) - 0.5) * 4;
    const g = smooth(1.2, 3.6, e);
    const t = at(N.fine, col * 37 + 11, row * 53 + 7);
    const c = mix3([84, 46, 34], [120, 66, 46], t), k = 0.6 + f * 0.3 + a * 0.35;
    const m = 60 + f * 26;
    const s = 1 - smooth(0.55, 0.8, at(N.streak, x, y)) * 0.45;
    return { r: lerp(m, c[0] * k, g) * s, g: lerp(m * 0.95, c[1] * k, g) * s, b: lerp(m * 0.86, c[2] * k, g) * s, h: g * 0.8 + f * 0.2, o: 0.95, m: 0 };
  } },
  tile: { n: 2.2, f(x, y) {
    const T = 64, u = x % T, v = y % T, i = (x / T) | 0, j = (y / T) | 0;
    const e = Math.min(u, T - 1 - u, v, T - 1 - v), g = smooth(1, 3, e);
    const id = at(N.fine, i * 71 + 5, j * 43 + 9), a = at(N.a, x, y), f = at(N.fine, x, y);
    const miss = id > 0.8 ? 1 : 0;
    const grime = smooth(0.35, 0.8, a * 0.6 + at(N.streak, x, y) * 0.4);
    let c = mix3([122, 136, 122], [100, 122, 112], id);
    c = mix3(c, [58, 50, 34], grime * 0.8);
    if (miss) c = [66 + f * 24, 62 + f * 22, 54 + f * 20];
    const k = lerp(0.35, 1, g);
    return { r: c[0] * k, g: c[1] * k, b: c[2] * k, h: miss ? 0.15 + f * 0.2 : g * 0.75, o: miss ? 0.95 : lerp(0.35, 0.85, grime), m: 0 };
  } },
  floorOld: { n: 1.6, f(x, y) {
    const T = 128, u = x % T, v = y % T, i = (x / T) | 0, j = (y / T) | 0, e = Math.min(u, T - 1 - u, v, T - 1 - v), g = smooth(0.5, 2.5, e), a = at(N.a, x, y), f = at(N.fine, x, y), b = at(N.b, x, y);
    let c = (i + j) & 1 ? [104, 100, 84] : [70, 76, 68]; c = mix3(c, [46, 42, 34], smooth(0.4, 0.85, a * 0.6 + b * 0.4) * 0.75); const w = smooth(0.7, 0.9, at(N.b, x + 200, y + 50)); c = mix3(c, [124, 118, 100], w * 0.35);
    const k = (0.8 + f * 0.26) * lerp(0.4, 1, g); return { r: c[0] * k, g: c[1] * k, b: c[2] * k, h: g * 0.7 + f * 0.12, o: 0.62 + a * 0.3, m: 0 };
  } },
  smooth: { n: 0.8, f(x, y) { // poured, trowelled concrete
    const a = at(N.a, x, y), f = at(N.fine, x, y), s = at(N.a, y + 90, x + 40), cr = at(N.crack, x + 200, y + 70), crack = smooth(0.968, 0.99, cr); let k = 66 + a * 20 + f * 5; k *= 1 - smooth(0.55, 0.85, s) * 0.22; k *= 1 - crack * 0.7; return { r: k, g: k * 0.985, b: k * 0.95, h: 0.6 + f * 0.05 - crack * 0.6, o: lerp(0.42, 0.7, s), m: 0 };
  } },
  plate: { n: 3.0, f(x, y) {
    const r = rustCol(x, y), P = 32, i = (x / P) | 0, j = (y / P) | 0;
    let u = (x % P) - 16, v = (y % P) - 16;
    if ((i + j) & 1) [u, v] = [v, -u];
    const d = Math.abs((u + v) * 0.7071) / 10 + Math.abs((u - v) * 0.7071) / 2.6;
    const b = 1 - smooth(0.7, 1.1, d);
    const t = smooth(0.35, 0.62, at(N.a, x + 60, y + 90) - b * 0.12), g = 54 + at(N.fine, x, y) * 22 + b * 26;
    return { r: lerp(g, r.r, t), g: lerp(g * 0.98, r.g, t), b: lerp(g * 0.92, r.b, t), h: b * 0.7 + r.h * 0.3, o: lerp(0.45, 0.9, t), m: lerp(0.7, 0.2, t) };
  } },
  grate: { n: 1.5, f(x, y) {
    const u = x % 32, v = y % 128, on = u < 8 || v < 12;
    const r = rustCol(x, y);
    return { ...r, h: on ? 1 : 0, al: on ? 255 : 0 };
  } },
  wood: { n: 2.6, f(x, y) {
    const P = 128, i = (x / P) | 0, u = x % P, e = Math.min(u, P - 1 - u);
    const gr = at(N.grain, x + i * 97, y + i * 211), f = at(N.fine, x, y), a = at(N.a, x, y);
    const g = smooth(1, 5, e), k = (0.45 + gr * 0.75) * (0.7 + 0.12 * (i % 3)) * (1 - smooth(0.5, 0.85, a) * 0.5);
    return { r: 104 * k * g + 6, g: 78 * k * g + 5, b: 54 * k * g + 4, h: g * 0.6 + gr * 0.35 + f * 0.05, o: 0.92, m: 0 };
  } },
  // Old and grubby, but without rust.
  pipeOld: { n: 1.6, f(x, y) {
    const a = at(N.a, x + 40, y + 11), b = at(N.b, x, y), f = at(N.fine, x, y), s = at(N.streak, x, y), d = smooth(0.45, 0.85, a * 0.6 + s * 0.4), lime = smooth(0.72, 0.9, b);
    let c = mix3([112, 117, 108], [66, 66, 57], d); c = mix3(c, [158, 160, 146], lime * 0.5); const k = 0.82 + f * 0.24;
    return { r: c[0] * k, g: c[1] * k, b: c[2] * k, h: 0.6 + f * 0.12 + lime * 0.25 - d * 0.1, o: 0.55 + d * 0.3, m: 0.3 };
  } },
  plasterOld: { n: 1.5, f(x, y) {
    const a = at(N.a, x + 9, y + 300), b = at(N.b, x + 31, y + 77), f = at(N.fine, x, y), s = at(N.streak, x + 60, y), ring = Math.exp(-(((a - 0.62) / 0.018) ** 2));
    let c = mix3([150, 144, 122], [118, 110, 88], smooth(0.3, 0.9, a * 0.5 + b * 0.5)); c = mix3(c, [92, 84, 62], smooth(0.55, 0.95, s) * 0.55); c = mix3(c, [96, 78, 48], ring * 0.55);
    const cr = smooth(0.965, 0.985, at(N.crack, x + 99, y)), k = (0.86 + f * 0.16) * (1 - cr * 0.55); return { r: c[0] * k, g: c[1] * k, b: c[2] * k, h: 0.7 + f * 0.1 - cr * 0.4, o: 0.88, m: 0 };
  } },
  // Tread plate that never rusted: dull grey steel, scuffed on the raised marks.
  plateOld: { n: 2.6, f(x, y) {
    const S = 32, i = (x / S) | 0, j = (y / S) | 0; let u = (x % S) - 16, v = (y % S) - 16; if ((i + j) & 1) [u, v] = [v, -u];
    const b = 1 - smooth(0.7, 1.1, Math.abs((u + v) * 0.7071) / 10 + Math.abs((u - v) * 0.7071) / 2.6), a = at(N.a, x + 30, y + 70), f = at(N.fine, x, y), d = smooth(0.4, 0.8, a * 0.65 + at(N.streak, y, x) * 0.35), g = (62 + f * 20 + b * 24) * (1 - d * 0.42);
    return { r: g, g: g * 0.99, b: g * 0.96, h: b * 0.7 + f * 0.1, o: lerp(0.42, 0.85, d), m: lerp(0.75, 0.3, d) };
  } },
  cloth: { n: 1.4, f(x, y) {
    const w = ((x >> 1) + (y >> 1)) & 3, f = at(N.fine, x, y), a = at(N.a, x, y);
    const k = 0.72 + (w === 0 ? 0.2 : 0) + f * 0.2 - smooth(0.6, 0.9, a) * 0.25;
    return { r: 205 * k, g: 205 * k, b: 205 * k, h: w === 0 ? 0.8 : 0.3 + f * 0.3, o: 0.97, m: 0 };
  } },
};
function painted(x, y, col) {
  const r = rustCol(x, y), a = at(N.a, x + 77, y + 140), b = at(N.b, x, y), s = at(N.streak, x + 40, y);
  const v = a * 0.5 + b * 0.25 + s * 0.35;
  const t = smooth(0.55, 0.6, v), run = smooth(0.42, 0.56, v) * 0.5;
  const k = 0.7 + at(N.fine, x, y) * 0.35;
  let c = [col[0] * k, col[1] * k, col[2] * k];
  c = mix3(c, [96, 56, 30], run);
  return { r: lerp(c[0], r.r, t), g: lerp(c[1], r.g, t), b: lerp(c[2], r.b, t), h: lerp(0.8, r.h * 0.6, t), o: lerp(0.55, 0.92, t), m: 0.15 };
}
function wall(x, y, col) {
  const a = at(N.a, x, y), b = at(N.b, x + 31, y + 77), f = at(N.fine, x, y), s = at(N.streak, x, y);
  const v = a * 0.62 + b * 0.38, peel = smooth(0.6, 0.625, v), edge = smooth(0.57, 0.6, v) * (1 - peel);
  const k = 0.82 + f * 0.16 + b * 0.12, m = 70 + f * 30 + a * 14;
  let c = [col[0] * k, col[1] * k, col[2] * k];
  const run = smooth(0.52, 0.85, s);
  c = mix3(c, [66, 46, 28], run * 0.75);
  c = mix3(c, [150, 146, 128], edge * 0.35);
  const cr = smooth(0.96, 0.985, at(N.crack, x + 99, y));
  const q = 1 - cr * 0.6;
  return { r: lerp(c[0], m, peel) * q, g: lerp(c[1], m * 0.96, peel) * q, b: lerp(c[2], m * 0.88, peel) * q, h: lerp(0.8, 0.35 + f * 0.2, peel) - cr * 0.4, o: lerp(0.75, 0.96, peel), m: 0 };
}

function makeTex(def, aniso) {
  const rgb = new Uint8Array(S * S * 4), nor = new Uint8Array(S * S * 4), orm = new Uint8Array(S * S * 4);
  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const p = def.f(x, y), i = y * S + x, j = i * 4;
    rgb[j] = clamp(p.r, 0, 255); rgb[j + 1] = clamp(p.g, 0, 255); rgb[j + 2] = clamp(p.b, 0, 255); rgb[j + 3] = p.al ?? 255;
    orm[j] = 255; orm[j + 1] = clamp(p.o) * 255; orm[j + 2] = clamp(p.m) * 255; orm[j + 3] = 255;
    h[i] = p.h;
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const j = (y * S + x) * 4;
    const dx = (at(h, x - 1, y) - at(h, x + 1, y)) * def.n, dy = (at(h, x, y - 1) - at(h, x, y + 1)) * def.n;
    const l = 1 / Math.hypot(dx, dy, 1);
    nor[j] = (dx * l * 0.5 + 0.5) * 255; nor[j + 1] = (dy * l * 0.5 + 0.5) * 255; nor[j + 2] = (l * 0.5 + 0.5) * 255; nor[j + 3] = 255;
  }
  const mk = (data, srgb) => {
    const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: mk(rgb, true), normalMap: mk(nor), orm: mk(orm) };
}

// ---- shared shader uniforms -------------------------------------------------
export const U = {
  uPower: { value: 1 },                        // facility lighting level
  uAmb: { value: new THREE.Color(0.095, 0.102, 0.098) },
  uDyn: { value: new THREE.Color(0, 0, 0) },   // baked light sampled at the player, for moving things
  uPool: { value: new THREE.Vector4() },       // x0 z0 x1 z1
  uWaterY: { value: -0.02 },
  uTime: { value: 0 },
  // Air that belongs to one room: each box has its own fog, so it stops at the walls.
  uFa: { value: [0, 1, 2].map(() => new THREE.Vector3()) }, uFb: { value: [0, 1, 2].map(() => new THREE.Vector3()) }, uFc: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uFog0: { value: new THREE.Vector4(0, 0, 0, 0.016) },
  // Lights that come and go (flicker, arcs, fire). Each only reaches the room it is in.
  uRp: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uRc: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uRa: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uRb: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
  uHoleN: { value: 0 }, uHoleP: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, uHoleD: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, // holes blown through walls
  uRing: { value: new THREE.Vector3() },       // hall gallery opening: cx cz radius
};

export const torchU = { fPos: { value: new THREE.Vector3() }, fDir: { value: new THREE.Vector3(0, 0, -1) }, fInt: { value: 0 } };

const nears = new Map();
// The same material, drawn in front of the world: for your own arms and what is on them.
export function nearMat(m) {
  if (!m || m.isShaderMaterial || m.userData.isNear) return m; if (nears.has(m)) return nears.get(m); const c = m.clone(); if (m.userData.opts) patch(c, { ...m.userData.opts, near: 1 }); else { c.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z = (gl_Position.z + gl_Position.w) * 0.12 - gl_Position.w;'); }; c.customProgramCacheKey = () => 'near'; } c.userData.isNear = true; nears.set(m, c); return c;
}
// Cutting holes in walls costs every pixel (the graphics chip can no longer skip what is hidden), so it is only built in when something can blow a wall open.
let HOLES = false;
export function wallHoles(on) {
  if (on === HOLES) return; HOLES = on; const f = (m) => { if (m?.isMaterial && m.userData.opts && !m.userData.opts.dyn) m.needsUpdate = true; }; for (const v of Object.values(mats)) Array.isArray(v) ? v.forEach(f) : f(v); nears.forEach(f);
}
export function patch(mat, opts = {}) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 bake; ${opts.cut ? 'attribute float cut; varying float vCut;' : ''} varying vec4 vBake; varying vec3 vWP2; varying vec3 vWN2; uniform float uTime;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${opts.vert || ''}`).replace('void main() {', `${opts.head || ''}\nvoid main() {`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vBake = bake; ${opts.cut ? 'vCut = cut;' : ''}
        #ifdef USE_INSTANCING
          vWP2 = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vWN2 = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
        #else
          
          #ifdef USE_INSTANCING
            vWP2 = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vWN2 = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
          #else
            vWP2 = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN2 = normalize(mat3(modelMatrix) * objectNormal);
          #endif
        #endif
        ${opts.near ? 'gl_Position.z = (gl_Position.z + gl_Position.w) * 0.12 - gl_Position.w;' : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vBake; varying vec3 vWP2; varying vec3 vWN2; ${opts.cut ? 'varying float vCut;' : ''}
        uniform float uPower; uniform vec3 uAmb; uniform vec3 uDyn; uniform vec4 uPool; uniform float uWaterY; uniform float uTime;
        uniform int uHoleN; uniform vec4 uHoleP[6], uHoleD[6]; uniform vec3 uFa[3], uFb[3]; uniform vec4 uFc[3], uFog0; uniform vec3 uRp[4], uRc[4], uRa[4], uRb[4], uRing;
        vec3 roomLights(vec3 p, vec3 n) { vec3 o = vec3(0.0);
          for (int i = 0; i < 4; i++) { if (uRc[i].r + uRc[i].g < 0.004 || any(lessThan(p, uRa[i])) || any(greaterThan(p, uRb[i]))) continue; vec3 l = uRp[i] - p;
            if ((uRp[i].y - 4.35) * (p.y - 4.35) < 0.0) { vec3 c = p + l * ((4.35 - p.y) / l.y); if (distance(c.xz, uRing.xy) > uRing.z) continue; }
            float d2 = dot(l, l); o += uRc[i] * (max(dot(n, l) / sqrt(d2 + 0.001), 0.0) * 0.85 + 0.15) / (0.35 + d2) * smoothstep(196.0, 60.0, d2); } return o; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        ${opts.dyn || !HOLES ? '' : `for (int i = 0; i < 6; i++) { if (i >= uHoleN) break; vec3 h = vWP2 - uHoleP[i].xyz; if (abs(dot(h.xz, uHoleD[i].xy)) > 0.24) continue; vec2 q = vec2(dot(h.xz, uHoleD[i].yx), h.y); float th = atan(q.y, q.x), sd = uHoleD[i].z; if (length(q) < uHoleP[i].w * (1.0 + 0.13 * sin(3.0 * th + sd) + 0.08 * sin(7.0 * th + sd * 2.0) + 0.045 * sin(17.0 * th + sd))) discard; }`}
        ${opts.cut ? `float cv = vCut + 0.11 * sin(vWP2.x * 61.0 + vWP2.y * 47.0) * sin(vWP2.z * 57.0 - vWP2.y * 39.0) + 0.06 * sin(vWP2.x * 131.0 + vWP2.z * 117.0 + vWP2.y * 143.0); if (cv < 0.0) discard; diffuseColor.rgb *= 0.35 + 0.65 * smoothstep(0.0, 0.5, cv); diffuseColor.rgb = mix(vec3(0.32, 0.15, 0.06), diffuseColor.rgb, smoothstep(0.0, 0.12, cv));` : ''}
        ${opts.dust === 0 ? '' : `{ float up = smoothstep(0.6, 0.95, vWN2.y) * step(uWaterY, vWP2.y);
          float n = 0.5 + 0.25 * sin(vWP2.x * 3.1 + sin(vWP2.z * 2.3)) + 0.25 * sin(vWP2.z * 4.7 + sin(vWP2.x * 1.9));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.135, 0.118, 0.092), up * n * ${(opts.dust ?? 0.5).toFixed(2)}); }`}
        diffuseColor.rgb *= mix(1.0, vBake.a, 0.55);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${opts.ripple ? `{ vec2 q = vWP2.xz; vec2 s = vec2(cos(q.x * 4.1 + q.y * 2.3 + uTime * 0.9 + 1.4 * sin(q.y * 1.9 + uTime * 0.3)) + 0.5 * cos(q.x * 9.7 - q.y * 6.1 + uTime * 1.5), cos(q.y * 3.7 - q.x * 1.6 - uTime * 0.8 + 1.4 * sin(q.x * 2.3)) + 0.5 * cos(q.y * 8.9 + q.x * 5.3 + uTime * 1.3)) * 0.03; normal = normalize(normal + mat3(viewMatrix) * vec3(s.x, 0.0, s.y)); float m = 0.5 + 0.25 * sin(q.x * 1.7 + sin(q.y * 2.3 + uTime * 0.05)) + 0.25 * sin(q.y * 2.1 + sin(q.x * 1.3)); diffuseColor.a *= 0.8 + 0.35 * m; diffuseColor.rgb *= 0.7 + 0.8 * m; }` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 upV = normalize((viewMatrix * vec4(0.25, 1.0, 0.15, 0.0)).xyz);
          float rel = clamp(1.0 + dot(normal - normalize(vNormal), upV) * 1.1, 0.35, 1.8);
          vec3 base = ${opts.dyn ? 'uDyn' : 'vBake.rgb'} * uPower;
          totalEmissiveRadiance += diffuseColor.rgb * ((base + uAmb * vBake.a) * rel + roomLights(vWP2, normalize((vec4(normal, 0.0) * viewMatrix).xyz))) * ${(opts.gain ?? 1).toFixed(2)}; }`)
      .replace('#include <fog_fragment>', `
        float fogK = 1.0;
        if (vWP2.y < uWaterY && vWP2.x > uPool.x - 0.3 && vWP2.x < uPool.z + 0.3 && vWP2.z > uPool.y - 0.3 && vWP2.z < uPool.w + 0.3) {
          vec3 ray = vWP2 - cameraPosition;
          float f = cameraPosition.y > uWaterY ? (uWaterY - vWP2.y) / max(cameraPosition.y - vWP2.y, 0.001) : 1.0;
          float d = length(ray) * f;
          fogK = 1.0 - f + step(cameraPosition.y, uWaterY);
          vec3 T = exp(-d * vec3(0.5, 0.2, 0.24)) * exp(-max(uWaterY - vWP2.y, 0.0) * 0.12);
          gl_FragColor.rgb = gl_FragColor.rgb * T + vec3(0.0014, 0.0036, 0.0026) * (1.0 - T);
        }
        #ifdef USE_FOG
        { vec3 ray = vWP2 - cameraPosition; float L = length(ray), seg = L * fogK, tau = 0.0, rest = seg; ray /= max(L, 0.001); ray += vec3(1e-5); vec3 fc = vec3(0.0);
          for (int i = 0; i < 3; i++) { if (uFc[i].a <= 0.0) continue; vec3 a = (uFa[i] - cameraPosition) / ray, b = (uFb[i] - cameraPosition) / ray, lo = min(a, b), hi = max(a, b);
            float l = min(min(hi.x, min(hi.y, hi.z)), seg) - max(max(lo.x, max(lo.y, lo.z)), 0.0); if (l > 0.0) { tau += l * uFc[i].a; fc += uFc[i].rgb * l * uFc[i].a; rest -= l; } }
          rest = max(rest, 0.0) * uFog0.a; tau += rest; fc += uFog0.rgb * rest; gl_FragColor.rgb = mix(gl_FragColor.rgb, fc / max(tau, 1e-5), 1.0 - exp(-tau * tau)); }
        #endif`);
  };
  mat.customProgramCacheKey = () => JSON.stringify(opts) + (HOLES && !opts.dyn ? 'h' : ''); mat.userData.opts = opts;
  return mat;
}

export const mats = {};
export const tex = {};

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function splat(g, x, y, r, rng, col) {
  g.fillStyle = col;
  g.beginPath();
  const n = 26; const j = Array.from({ length: n }, () => 0.72 + rng.f() * 0.5);
  for (let i = 0; i <= n; i++) { const a = (i / n) * 6.283; const q = r * j[i % n]; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  g.fill();
}
const BLOOD = ['rgba(74,6,4,.96)', 'rgba(92,8,6,.92)', 'rgba(58,4,3,.96)'];
// Letters as finger strokes in a unit box, y down.
const GLYPH = { A: [[[0.02, 1], [0.45, 0], [0.98, 1.02]], [[0.2, 0.64], [0.8, 0.58]]], D: [[[0.1, 0], [0.14, 1]], [[0.02, 0.05], [0.6, 0.12], [0.92, 0.5], [0.62, 0.92], [0.05, 1]]], E: [[[0.85, 0.02], [0.12, 0.05], [0.14, 0.98], [0.9, 0.95]], [[0.14, 0.5], [0.72, 0.46]]], F: [[[0.85, 0.02], [0.12, 0.05], [0.14, 1]], [[0.14, 0.48], [0.7, 0.44]]], G: [[[0.9, 0.18], [0.5, 0], [0.08, 0.45], [0.4, 1], [0.88, 0.84], [0.86, 0.55], [0.55, 0.56]]], H: [[[0.1, 0], [0.12, 1]], [[0.86, -0.03], [0.9, 1.02]], [[0.12, 0.54], [0.88, 0.47]]], I: [[[0.5, 0], [0.47, 1]]], K: [[[0.1, 0], [0.13, 1]], [[0.85, 0], [0.14, 0.56], [0.92, 1]]], L: [[[0.12, 0], [0.12, 0.96], [0.9, 0.93]]], N: [[[0.08, 1], [0.12, 0], [0.86, 1], [0.9, 0]]], O: [[[0.5, 0], [0.08, 0.4], [0.35, 1], [0.86, 0.75], [0.8, 0.15], [0.42, -0.02]]], R: [[[0.12, 1], [0.1, 0.02], [0.75, 0.08], [0.72, 0.45], [0.14, 0.52], [0.92, 1]]], S: [[[0.88, 0.12], [0.45, 0], [0.12, 0.25], [0.5, 0.48], [0.88, 0.74], [0.5, 1], [0.06, 0.88]]], T: [[[0.02, 0.05], [0.98, 0]], [[0.5, 0.03], [0.46, 1]]], U: [[[0.08, 0], [0.12, 0.75], [0.5, 1], [0.86, 0.72], [0.9, 0]]], V: [[[0.05, 0], [0.48, 1], [0.95, -0.02]]], W: [[[0.02, 0], [0.25, 1], [0.5, 0.3], [0.75, 1], [1, 0]]], Y: [[[0.05, 0], [0.5, 0.5]], [[0.95, 0], [0.42, 1]]] };
function bloodText(text, seed = 5) {
  return canvasTex(1024, 512, (g, w, h) => {
    const rng = new Rng(text.length * 77 + seed), words = text.split(' '), lines = text.length > 8 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [text], LH = lines.length > 1 ? 205 : 300;
    // One drag of a finger: hair-thin streaks that run dry, thick where it starts and where it turns.
    const drag = (pts, wd) => {
      const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x + rng.range(-9, 9), y + rng.range(-11, 11), 0)), false, 'catmullrom', 0.35), len = c.getLength(), n = Math.ceil(len / 3), B = 17, ph = Array.from({ length: B }, () => rng.range(0, 40)), dry = Array.from({ length: B }, () => rng.range(0.35, 1.25));
      for (let i = 0; i <= n; i++) { const t = i / n, p = c.getPointAt(t), d = c.getTangentAt(t), load = 1 - t * 0.75, q = wd * (0.72 + 0.28 * Math.sin(t * 9 + ph[0])) * (0.75 + load * 0.35); for (let k = 0; k < B; k++) { const o = (k / (B - 1) - 0.5) * 2, wet = load * 1.25 - Math.abs(o) ** 3 * 0.35 + 0.28 * Math.sin(ph[k] + t * 19) - (1 - load) * dry[k]; if (wet < 0.12) continue; g.globalAlpha = clamp(wet * 0.5, 0.06, 0.5); g.fillStyle = k % 5 === 1 ? '#6d0a06' : k % 3 ? '#4a0403' : '#300202'; g.beginPath(); g.arc(p.x - d.y * o * q, p.y + d.x * o * q, wd * 0.13, 0, 7); g.fill(); } }
      g.globalAlpha = 0.85; splat(g, pts[0][0], pts[0][1], wd * rng.range(0.7, 1), rng, '#3d0302');
      for (let k = rng.int(0, 2); k >= 0; k--) { const p = c.getPointAt(rng.range(0, 0.7)), l = rng.range(30, 170) * (lines.length > 1 ? 0.6 : 1), t = rng.range(2, 5.5); let x = p.x; g.globalAlpha = 0.9; g.strokeStyle = BLOOD[k % 3]; g.lineCap = 'round'; for (let y = 0; y < l; y += 6) { const e = x + rng.range(-1.2, 1.2); g.lineWidth = t * (1 - (y / l) * 0.55); g.beginPath(); g.moveTo(x, p.y + y); g.lineTo(e, p.y + y + 6); g.stroke(); x = e; } g.fillStyle = BLOOD[2]; g.beginPath(); g.ellipse(x, p.y + l, t * 0.62, t * 1.1, 0, 0, 7); g.fill(); }
    };
    lines.forEach((ln, li) => { const cw = Math.min(170, (w * 0.86) / ln.length); let x = w / 2 - (cw * ln.length) / 2, base = lines.length > 1 ? 40 + li * (LH + 24) : 80; for (const ch of ln) { const k = rng.range(0.82, 1.14), oy = rng.range(-22, 22), sl = rng.range(-0.16, 0.16); for (const st of GLYPH[ch] || []) drag(st.map(([a, b]) => [x + cw * 0.1 + (a * 0.78 + (0.5 - b) * sl) * cw, base + oy + b * LH * 0.86 * k]), cw * 0.085 + 4); x += cw * rng.range(0.92, 1.06); } });
    // a hand dragged off the end, and spatter
    g.globalAlpha = 0.55; const hx = w * rng.range(0.78, 0.9), hy = h * 0.72; for (let f = 0; f < 4; f++) drag([[hx + f * 20, hy], [hx + f * 21 + 6, hy + 60 + rng.range(0, 60)]], 7);
    g.globalAlpha = 0.9; for (let i = 0; i < 60; i++) splat(g, rng.range(0, w), rng.range(0, h * 0.9), rng.f() ** 3 * 9 + 0.8, rng, rng.pick(BLOOD));
  });
}

// Where paint has come off: a sheet of four torn patches. The lower pair shows plaster (for the dark band of paint), the upper pair goes down to brick.
// Also returns points along each tear, so curls of paint can hang exactly on its edge.
function makePeel(aniso) {
  const W = S * 2, rgb = new Uint8Array(W * W * 4), nor = new Uint8Array(W * W * 4), hh = new Float32Array(W * W).fill(1), edge = [];
  for (let c = 0; c < 4; c++) {
    const ox = (c % 2) * S, oy = (c >> 1) * S, sx = c * 137 + 20, sy = c * 211 + 60, brick = c > 1;
    const val = (x, y) => { const p = (x - 256) / 256, q = (y - 256) / 256, r = Math.max(Math.abs(p), Math.abs(q)); return Math.min(0.5 - (p * p + q * q) * 0.95 + (at(N.a, x + sx, y + sy) - 0.5) * 1.15 + (at(N.b, x + sy, y + sx) - 0.5) * 0.62 + (at(N.crack, x + sx, y + sy) - 0.6) * 0.16, (0.955 - r) * 6); };
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const v = val(x, y), i = (y + oy) * W + x + ox, j = i * 4, f = at(N.fine, x, y), a = at(N.a, x + 90, y + 40), b = at(N.b, x, y + 200), run = smooth(0.5, 0.85, at(N.streak, x + sx, y));
      const m = (brick ? 78 : 104) + f * 24 + a * 26; let col = [m * 1.03, m * 0.97, m * 0.86], h = 0.5 + f * 0.1;
      col = mix3(col, [70, 48, 30], run * 0.55); const cr = smooth(0.95, 0.985, at(N.crack, x + 60, y + sx)); col = col.map((k) => k * (1 - cr * 0.55)); h -= cr * 0.2;
      if (brick) { const d = v - 0.36 - (b - 0.5) * 0.3, t = smooth(0, 0.02, d); if (t > 0) { const q = DEFS.brick.f((x * 0.62) | 0, (y * 0.62) | 0), k = (0.62 + 0.38 * smooth(0, 0.09, d)) * 0.95; col = mix3(col, [q.r * k, q.g * k, q.b * k], t); h = lerp(h, 0.05 + q.h * 0.2, t); } else col = mix3(col, [128, 122, 108], smooth(-0.05, 0, d) * 0.5); }
      const lip = 1 - smooth(0.012, 0.03 + b * 0.03, v); col = mix3(col.map((k) => k * (0.55 + 0.45 * smooth(0.02, 0.1, v))), [148, 142, 124], lip * 0.85); h = lerp(h, 0.82, lip); if (v < 0) h = 1;
      rgb[j] = clamp(col[0], 0, 255); rgb[j + 1] = clamp(col[1], 0, 255); rgb[j + 2] = clamp(col[2], 0, 255); rgb[j + 3] = smooth(-0.004, 0.012, v) * 255; hh[i] = h;
    }
    const E = []; for (let k = 0; k < 72; k++) { const t = (k / 72) * 6.283, dx = Math.cos(t), dy = Math.sin(t); for (let r = 250; r > 20; r -= 2) { const x = Math.round(256 + dx * r), y = Math.round(256 + dy * r); if (x < 4 || y < 4 || x > 507 || y > 507 || val(x, y) < 0.004) continue; if (r < 246) { const gx = val(x - 5, y) - val(x + 5, y), gy = val(x, y - 5) - val(x, y + 5), l = Math.hypot(gx, gy) || 1; E.push([x / S, y / S, gx / l, gy / l]); } break; } } edge.push(E);
  }
  const H = (x, y) => hh[clamp(y, 0, W - 1) * W + clamp(x, 0, W - 1)];
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const j = (y * W + x) * 4, dx = (H(x - 1, y) - H(x + 1, y)) * 2.6, dy = (H(x, y - 1) - H(x, y + 1)) * 2.6, l = 1 / Math.hypot(dx, dy, 1); nor[j] = (dx * l * 0.5 + 0.5) * 255; nor[j + 1] = (dy * l * 0.5 + 0.5) * 255; nor[j + 2] = (l * 0.5 + 0.5) * 255; nor[j + 3] = 255; }
  const mk = (data, srgb) => { const t = new THREE.DataTexture(data, W, W, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  tex.peelEdge = edge; return { map: mk(rgb, true), normalMap: mk(nor) };
}

export function buildMaterials(aniso) {
  N = {
    a: fbm(11, 4, 4, 7), b: fbm(23, 9, 9, 6), fine: fbm(37, 64, 64, 3), streak: fbm(53, 48, 2, 4),
    crack: fbm(71, 5, 5, 4, true), grain: fbm(83, 96, 3, 3),
  };
  const std = (name, opts = {}, p = {}) => {
    const t = tex[name] || (tex[name] = makeTex(DEFS[name], aniso));
    return patch(new THREE.MeshStandardMaterial({
      map: t.map, normalMap: t.normalMap, roughnessMap: t.orm, metalnessMap: t.orm, roughness: 1, metalness: 1, ...p,
    }), opts);
  };
  for (const n of ['rust', 'pipe', 'paint', 'paintRed', 'paintYellow', 'concrete', 'plaster', 'plasterBlue', 'dado', 'brick', 'tile', 'smooth', 'plate', 'wood', 'pipeOld', 'plasterOld', 'floorOld', 'plateOld']) mats[n] = std(n);
  mats.grate = std('grate', {}, { alphaTest: 0.5, side: THREE.DoubleSide });
  mats.shell = std('rust', { dust: 0.3, cut: 1 }, { side: THREE.DoubleSide });
  mats.shellOld = std('pipeOld', { dust: 0.3, cut: 1 }, { side: THREE.DoubleSide });
  mats.bone = std('cloth', { dust: 0.2 }, { color: 0xb9ab88 }); mats.sCloth = std('cloth', { dust: 0 }, { color: 0x12160f }); mats.sJeans = std('cloth', { dust: 0 }, { color: 0x0d121c }); mats.sSkin = std('concrete', { dust: 0 }, { color: 0x5c5a3c }); mats.sHair = std('cloth', { dust: 0 }, { color: 0x060403 }); for (const k of ['bone', 'sCloth', 'sJeans', 'sSkin', 'sHair']) mats[k].metalness = 0;
  mats.dark = patch(new THREE.MeshStandardMaterial({ color: 0x0b0908, roughness: 1, side: THREE.DoubleSide }), { dust: 0, cut: 1 });

  // Moving things are lit by the light sampled where the player is.
  const dyn = (n, p = {}, o = {}) => std(n, { dyn: 1, dust: 0, ...o }, p);
  mats.dRust = dyn('rust'); mats.dPipe = dyn('pipe'); mats.dWood = dyn('wood'); mats.dPaint = dyn('paint'); mats.dPlate = dyn('plate'); mats.dRed = dyn('paintRed'); mats.dYellow = dyn('paintYellow'); mats.dOld = dyn('pipeOld'); mats.dOil = dyn('pipeOld', { color: 0x3d4550 }); mats.dDoor = dyn('plasterOld', { color: 0x9aa08c }); mats.dDoor2 = dyn('pipeOld', { color: 0x7f8f98 }); 
  mats.dRustD = dyn('rust', { side: THREE.DoubleSide });
  mats.dGrate = dyn('grate', { alphaTest: 0.5, side: THREE.DoubleSide });
  const cloth = (c, r = 0.95) => { const m = dyn('cloth', { color: c }); m.metalness = 0; m.roughness = r; return m; };
  mats.shirt = cloth(0x3f4a52); mats.jeans = cloth(0x2c3a55); mats.glove = cloth(0x7a5a34, 0.8); mats.shoe = cloth(0x2a2522, 0.7);
  mats.shoeSole = cloth(0x8f897c); mats.fur = cloth(0x4a4038); mats.trash = cloth(0x20231f, 0.35); mats.bandage = cloth(0xb9ad96);
  const flat = (c, p = {}, o = {}) => patch(new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0, ...p }), { dyn: 1, dust: 0, ...o });
  mats.skin = flat(0x9a6a5a); mats.bruise = flat(0x4d2a45, { roughness: 0.62 }); mats.gore = flat(0x560604, { roughness: 0.22 }); mats.dIce = flat(0x9dbcc8, { roughness: 0.08, transparent: true, opacity: 0.72 }); mats.leech = flat(0x5a4530, { roughness: 0.2 }); mats.face = flat(0x4a332a, { roughness: 0.8 }); mats.steel = flat(0x8d9299, { roughness: 0.28, metalness: 0.85 });
  mats.black = flat(0x0d0d0e, { roughness: 0.45 }); mats.rubber = flat(0x191817, { roughness: 0.8 });
  mats.spider = flat(0x2a1f16, { roughness: 0.6 }); mats.spiderBig = flat(0x050506, { roughness: 0.12, metalness: 0.15 }); mats.silkLine = new THREE.ShaderMaterial({ uniforms: { uDyn: U.uDyn, uPower: U.uPower, ...torchU }, transparent: true, depthWrite: false, vertexShader: `attribute float fade; varying float vL, vA; uniform float uPower, fInt; uniform vec3 uDyn, fPos, fDir; float lit(vec3 p) { vec3 d = p - fPos; float l = length(d); return fInt * smoothstep(0.84, 0.985, dot(d / max(l, 0.001), fDir)) / (1.0 + l * l * 0.12) + dot(uDyn, vec3(0.3)) * uPower * 0.5 + 0.02; }
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vL = lit(w.xyz); vec4 mv = viewMatrix * w; vA = fade * clamp(1.5 / (1.0 + length(mv.xyz) * 0.55), 0.12, 1.0); gl_Position = projectionMatrix * mv; }`, fragmentShader: 'varying float vL, vA; void main() { gl_FragColor = vec4(vec3(0.5, 0.5, 0.45) * min(1.0, vL * 1.15 + 0.03), vA * 0.62); }' }); mats.gold = flat(0xd69a1e, { roughness: 0.2, metalness: 0.9, emissive: 0x2a1700 }); mats.maggot = flat(0xb5a47c, { roughness: 0.35 }); mats.bun = flat(0x9a5a22, { roughness: 0.5 }); mats.bunBad = flat(0x5a5038, { roughness: 0.95 }); mats.patty = flat(0x2c1609, { roughness: 0.8 }); mats.cheese = flat(0xc98a1a, { roughness: 0.45 }); mats.leaf = flat(0x3f6a1e, { roughness: 0.6 }); mats.fluff = flat(0x8d9586, { roughness: 1 }); mats.dStone = dyn('concrete'); mats.rim = dyn('concrete', { side: THREE.DoubleSide }); mats.tracer = new THREE.LineBasicMaterial({ color: 0xffb35a, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false });
  { const R2 = new Rng(77), hole = (tear) => canvasTex(128, 128, (g) => { const n = 34, pts = (k, j) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283, r = k * (1 + (R2.f() - 0.5) * j); return [64 + Math.cos(a) * r, 64 + Math.sin(a) * r]; }), fill = (p, c) => { g.fillStyle = c; g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.fill(); }; const gr = g.createRadialGradient(64, 64, 14, 64, 64, 62); gr.addColorStop(0, 'rgba(12,10,8,.75)'); gr.addColorStop(1, 'rgba(12,10,8,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); fill(pts(tear ? 40 : 34, tear ? 0.7 : 0.5), tear ? 'rgba(116,108,98,.95)' : 'rgba(104,98,88,.9)'); fill(pts(tear ? 31 : 21, tear ? 0.6 : 0.35), 'rgba(30,26,22,1)'); fill(pts(tear ? 25 : 16, 0.4), '#020202'); }), mk = (t) => patch(new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3 }), { dyn: 1, dust: 0 }); mats.bulletHole = mk(hole(false)); mats.tear = mk(hole(true)); }
  mats.pit = new THREE.MeshBasicMaterial({ color: 0x020202, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); mats.thread = new THREE.LineBasicMaterial({ color: 0x3a3c38, transparent: true, opacity: 0.5, depthWrite: false }); mats.daddy = flat(0x3a2a1c, { roughness: 0.75 }); mats.furDark = cloth(0x2b2521); for (const [k, a, b2] of [['brown', 0x2e1c10, 0x5a3a20], ['black', 0x0a0908, 0x241c18], ['red', 0x3a0906, 0x7e1a0c], ['blue', 0x0c1830, 0x20407a]]) { mats['tar_' + k] = flat(a, { roughness: 0.92 }); mats['tarb_' + k] = flat(b2, { roughness: 0.9 }); } mats.widow = flat(0xa8120a, { roughness: 0.25 });
  mats.red = flat(0x7d1712); mats.green = flat(0x33502f); mats.white = flat(0xb8b3a4); mats.brass = flat(0x8a6a2c, { metalness: 0.8, roughness: 0.4 });
  mats.orange = flat(0xa34d12); mats.rotten = flat(0x2c1a0c, { roughness: 0.5 }); mats.blue = flat(0x274b6e);
  mats.glass = patch(new THREE.MeshStandardMaterial({ color: 0x9fb8b0, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.42, side: THREE.DoubleSide }), { dust: 0 });
  mats.lampOn = new THREE.MeshBasicMaterial({ color: new THREE.Color(5.5, 4.4, 2.6) });
  mats.lampOnG = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 4.6, 3.4) });
  mats.lampRed = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.35, 0.2) });
  mats.lampDeep = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.4, 1.7) });
  mats.lampOff = flat(0x2b2a26, { roughness: 0.2 }, { dyn: 0 });

  // Decals.
  const decal = (t, p = {}, o = {}) => patch(new THREE.MeshStandardMaterial({
    map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.7, metalness: 0, ...p,
  }), { dust: 0, ...o });
  const rng = new Rng(99);
  mats.blood = decal(canvasTex(512, 512, (g) => {
    splat(g, 256, 230, 95, rng, BLOOD[0]); splat(g, 280, 250, 70, rng, BLOOD[2]);
    for (let i = 0; i < 150; i++) { const a = rng.f() * 6.28, r = 80 + rng.f() ** 1.6 * 160; splat(g, 256 + Math.cos(a) * r, 240 + Math.sin(a) * r, rng.range(1, 13) * (1 - r / 320), rng, rng.pick(BLOOD)); }
    for (let i = 0; i < 9; i++) { g.strokeStyle = BLOOD[i % 3]; g.lineWidth = rng.range(3, 8); g.lineCap = 'round'; const x = 256 + rng.range(-90, 90); g.beginPath(); g.moveTo(x, 260); g.lineTo(x + rng.range(-4, 4), rng.range(340, 500)); g.stroke(); }
  }), { roughness: 0.4 });
  { const p = makePeel(aniso); mats.peel = decal(p.map, { normalMap: p.normalMap, roughness: 0.94, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); mats.peel.userData.order = 0.5; mats.peelBack = std('plasterOld', { dust: 0 }, { color: 0xd8d0ba }); }
  // Four scraps on one sheet: blank paper, old newsprint, card, a torn corner.
  mats.litter = decal(canvasTex(512, 512, (g) => { const R = new Rng(417); for (let c = 0; c < 4; c++) {
    const X = (c % 2) * 256, Y = 256 - (c >> 1) * 256, base = [[126, 119, 98], [104, 101, 90], [98, 74, 47], [118, 108, 84]][c], e = []; g.save(); g.beginPath(); g.rect(X, Y, 256, 256); g.clip(); let q = 0;
    const jag = (k) => (q = q * 0.6 + R.range(-1, 1) * k), P = c === 3 ? [[14, 20], [238, 34], [150, 128], [60, 240]] : [[14, 12], [242, 14], [240, 242], [16, 240]];
    P.forEach((p, i) => { const o = P[(i + 1) % 4], n = 22, torn = c === 3 ? 7 : R.chance(0.45) ? 6 : 1.2, L = Math.hypot(o[0] - p[0], o[1] - p[1]); for (let k = 0; k < n; k++) { const t = k / n, d = jag(torn); e.push([p[0] + (o[0] - p[0]) * t - ((o[1] - p[1]) / L) * d, p[1] + (o[1] - p[1]) * t + ((o[0] - p[0]) / L) * d]); } });
    g.beginPath(); e.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](X + x, Y + y)); g.closePath(); g.fillStyle = `rgb(${base})`; g.fill(); g.clip();
    if (c === 1) { g.fillStyle = 'rgba(28,26,24,.72)'; g.fillRect(X + 34, Y + 30, 186, 20); for (let k = 0; k < 3; k++) for (let y = 62; y < 230; y += 6) if (!(k === 1 && y > 90 && y < 160)) g.fillRect(X + 34 + k * 64, Y + y, 56 * (R.chance(0.15) ? R.range(0.3, 0.8) : 1), 2.2); g.fillStyle = 'rgba(40,38,34,.6)'; g.fillRect(X + 98, Y + 92, 56, 64); }
    if (c === 2) for (let x = 0; x < 256; x += 9) { g.fillStyle = 'rgba(48,32,16,.2)'; g.fillRect(X + x, Y, 3, 256); }
    for (let k = 0; k < 13; k++) { const x = X + R.range(0, 256), y = Y + R.range(0, 256), r = R.range(20, 100), h = g.createRadialGradient(x, y, 0, x, y, r); h.addColorStop(0, `rgba(${R.pick(['52,36,18', '34,28,20', '70,48,22'])},${R.range(0.18, 0.5)})`); h.addColorStop(1, 'rgba(50,36,20,0)'); g.fillStyle = h; g.fillRect(X, Y, 256, 256); }
    for (let k = 0; k < 9; k++) { const x = X + R.range(0, 256), y = Y + R.range(0, 256), t = R.range(0, 6.28), l = R.range(60, 200); for (const [d, s] of [[0, 'rgba(24,17,8,.42)'], [1.6, 'rgba(214,200,164,.2)']]) { g.strokeStyle = s; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x + d, y + d); g.lineTo(x + d + Math.cos(t) * l, y + d + Math.sin(t) * l); g.stroke(); } }
    g.restore(); } }), { roughness: 0.95 }); mats.litter.userData.order = 0.6;
  mats.words = ['DEATH', 'DEATH', 'IT SEES YOU', 'LISTEN', 'NO WAY OUT', 'STILL HERE'].map((t, i) => decal(bloodText(t, 5 + i * 31), { roughness: 0.4 }));
  const webMap = canvasTex(1024, 512, (g) => {
    g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.save();
    const spokes = Array.from({ length: 17 }, (_, i) => (i / 17) * 6.283 + rng.range(-0.13, 0.13));
    for (const a of spokes) { g.globalAlpha = rng.range(0.5, 1); g.beginPath(); g.moveTo(256, 256); g.lineTo(256 + Math.cos(a) * 252, 256 + Math.sin(a) * 252); g.stroke(); }
    for (let q = 14; q < 245; q += rng.range(9, 17)) for (let i = 0; i < 17; i++) { if (rng.chance(0.09)) continue; const a = spokes[i], b = spokes[(i + 1) % 17] + (i === 16 ? 6.283 : 0), m = (a + b) / 2; g.globalAlpha = rng.range(0.25, 0.8); g.beginPath(); g.moveTo(256 + Math.cos(a) * q, 256 + Math.sin(a) * q); g.quadraticCurveTo(256 + Math.cos(m) * q * 0.86, 256 + Math.sin(m) * q * 0.86, 256 + Math.cos(b) * q, 256 + Math.sin(b) * q); g.stroke(); }
    g.restore(); // right half: an old tangle of threads, dense at the top edge
    for (let i = 0; i < 260; i++) { const x = rng.range(520, 1016), y = rng.f() ** 2 * 420, x2 = clamp(x + rng.range(-190, 190), 516, 1020), y2 = Math.min(500, y + rng.range(20, 210)); g.globalAlpha = rng.range(0.12, 0.7); g.lineWidth = rng.range(0.6, 1.7); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + x2) / 2 + rng.range(-20, 20), (y + y2) / 2 + rng.range(10, 60), x2, y2); g.stroke(); }
    for (let i = 0; i < 40; i++) { g.globalAlpha = rng.range(0.2, 0.6); splat(g, rng.range(530, 1010), rng.f() ** 2 * 400, rng.range(1, 3.5), rng, '#fff'); }
  }); tex.web = webMap;
  // Silk: almost nothing until light catches it at the right angle.
  const silk = (map, base) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { map: { value: map }, uBase: { value: base }, uTime: U.uTime, uDyn: U.uDyn, uPower: U.uPower, uAmb: U.uAmb, ...torchU },
    vertexShader: 'varying vec2 vUv; varying vec3 vP, vN; uniform float uTime; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); w.xyz += vN * 0.006 * sin(uTime * 0.9 + w.x * 3.0 + w.y * 4.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D map; uniform float uBase, uPower, fInt; uniform vec3 uDyn, uAmb, fPos, fDir; varying vec2 vUv; varying vec3 vP, vN;
      void main() { float a = texture2D(map, vUv).a; if (a < 0.02) discard; vec3 v = cameraPosition - vP; float d = length(v); v /= d; vec3 n = normalize(vN), l = vP - fPos; float ld = length(l); l /= max(ld, 0.001);
        float t = fInt * smoothstep(0.84, 0.985, dot(l, fDir)) / (1.0 + ld * ld * 0.07), graze = 1.0 - abs(dot(n, v));
        float gl = pow(0.5 + 0.5 * sin(dot(v, vec3(23.0, 17.0, 29.0)) + vP.x * 5.0 + vP.y * 7.0 + vP.z * 6.0), 5.0); float k = 0.16 + 1.7 * gl + 0.7 * graze * graze;
        vec3 c = vec3(0.8, 0.82, 0.78) * (t * 1.25 + dot(uDyn, vec3(0.33)) * uPower * 0.8 + 0.018 + uBase * 0.12); gl_FragColor = vec4(c, a * clamp(uBase + k * (0.12 + t * 0.55), 0.0, 0.85) * smoothstep(0.06, 0.35, d) * exp(-d * 0.07)); }` });
  mats.web = silk(webMap, 0.05); mats.webB = silk(webMap, 0.34); mats.wireThin = new THREE.MeshStandardMaterial({ color: 0x1c1916, metalness: 0.7, roughness: 0.55, transparent: true, opacity: 0.62 }); mats.wire = silk(canvasTex(4, 4, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 4); }), 0.1);
  mats.egg = std('cloth', { dust: 0 }, { color: 0xbfb59a }); mats.egg.metalness = 0;
  // Mould, moss and stains.
  const mould = (cols, dense) => decal(canvasTex(256, 256, (g) => { for (let i = 0; i < 26; i++) { const a = rng.range(0, 6.28), q = rng.f() * 74, x = 128 + Math.cos(a) * q, y = 128 + Math.sin(a) * q, R = rng.range(10, 34), k = g.createRadialGradient(x, y, 0, x, y, R); k.addColorStop(0, `rgba(${cols[0]},${dense})`); k.addColorStop(0.7, `rgba(${cols[0]},${dense * 0.6})`); k.addColorStop(1, `rgba(${cols[0]},0)`); g.fillStyle = k; g.fillRect(x - R, y - R, R * 2, R * 2); } for (let i = 0; i < 520; i++) { const a = rng.range(0, 6.28), q = Math.sqrt(rng.f()) * 118; g.globalAlpha = (1 - q / 126) * rng.range(0.4, 1); splat(g, 128 + Math.cos(a) * q, 128 + Math.sin(a) * q, rng.f() ** 2 * 5 + 0.7, rng, `rgb(${cols[rng.int(0, cols.length - 1)]})`); } }), { roughness: 0.95 });
  mats.mouldB = mould(['14,15,12', '26,27,20', '8,9,8'], 0.5); mats.mouldW = mould(['150,152,140', '176,176,160', '120,126,112'], 0.42); mats.mouldG = mould(['46,64,30', '70,88,40', '30,46,24'], 0.55); mats.moss = mould(['38,58,18', '58,80,26', '78,96,36', '24,40,14'], 0.9);
  mats.oil = decal(canvasTex(256, 256, (g) => blob(g, rng, 'rgba(5,4,6,.96)')), { roughness: 0.06, metalness: 0.5 });
  mats.waste = decal(canvasTex(256, 256, (g) => { blob(g, rng, 'rgba(60,150,20,.95)'); for (let i = 0; i < 50; i++) { g.fillStyle = 'rgba(150,240,70,.4)'; g.beginPath(); g.arc(rng.range(60, 196), rng.range(60, 196), rng.range(1, 9), 0, 7); g.fill(); } }), { roughness: 0.12, emissive: 0x2f9a10, emissiveIntensity: 0.75 }); mats.waste.emissiveMap = mats.waste.map;
  mats.crack = decal(canvasTex(256, 256, (g) => { const k = g.createRadialGradient(128, 128, 4, 128, 128, 110); k.addColorStop(0, 'rgba(40,32,20,.75)'); k.addColorStop(0.75, 'rgba(70,54,30,.45)'); k.addColorStop(0.82, 'rgba(60,44,22,.6)'); k.addColorStop(1, 'rgba(60,44,22,0)'); g.fillStyle = k; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#050403'; g.lineCap = 'round'; for (let i = 0; i < 7; i++) { let x = 128, y = 128, a = rng.range(0, 6.28); for (let j = 0; j < 9; j++) { g.lineWidth = (9 - j) * 0.75; g.beginPath(); g.moveTo(x, y); a += rng.range(-0.7, 0.7); x += Math.cos(a) * 13; y += Math.sin(a) * 13; g.lineTo(x, y); g.stroke(); } } }));
  mats.drops = decal(canvasTex(128, 128, (g) => { splat(g, 64, 64, 34, rng, BLOOD[0]); for (let i = 0; i < 14; i++) { const a = rng.range(0, 6.28), q = rng.range(34, 58); splat(g, 64 + Math.cos(a) * q, 64 + Math.sin(a) * q, rng.range(1, 6), rng, BLOOD[i % 3]); } }), { roughness: 0.2 }, { dyn: 1 });
  mats.pee = decal(canvasTex(256, 256, (g) => blob(g, rng, 'rgba(86,70,18,.4)')), { roughness: 0.05, metalness: 0.2 }, { dyn: 1 }); mats.turd = flat(0x140a03, { roughness: 0.6 });
  mats.runny = decal(canvasTex(256, 256, (g) => { blob(g, rng, 'rgba(48,27,9,.9)'); for (let i = 0; i < 110; i++) { const a = rng.range(0, 6.28), q = rng.f() * 100; splat(g, 128 + Math.cos(a) * q, 128 + Math.sin(a) * q, rng.range(1, 7), rng, rng.pick(['#231204', '#38200a', '#4a2c10', '#1a0d03'])); } }), { roughness: 0.16 }, { dyn: 1 });
  mats.vomit = decal(canvasTex(256, 256, (g) => { blob(g, rng, 'rgba(62,52,24,.88)'); for (let i = 0; i < 90; i++) { const a = rng.range(0, 6.28), q = rng.f() * 96; splat(g, 128 + Math.cos(a) * q, 128 + Math.sin(a) * q, rng.range(1, 7), rng, rng.pick(['rgba(88,72,38,.9)', 'rgba(74,44,22,.9)', 'rgba(48,50,24,.9)'])); } }), { roughness: 0.2 }, { dyn: 1 });
  // Leaves: four quarters - ivy, fern, grass, poison ivy (threes, reddish).
  const leaf = (g, x, y, l, a, wd, col) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.25, -wd, l * 0.7, -wd * 0.8, l, 0); g.bezierCurveTo(l * 0.7, wd * 0.8, l * 0.25, wd, 0, 0); g.fill(); g.strokeStyle = wd < 7 ? 'rgba(150,170,80,.35)' : 'rgba(20,28,8,.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.92, 0); g.stroke(); g.restore(); };
  const green = () => `rgb(${rng.int(34, 78)},${rng.int(58, 100)},${rng.int(18, 36)})`;
  mats.leaf = patch(new THREE.MeshStandardMaterial({ map: canvasTex(512, 512, (g) => {
    for (let i = 0; i < 46; i++) leaf(g, rng.range(30, 226), rng.range(30, 226), rng.range(24, 44), rng.range(0, 6.28), rng.range(9, 15), green());
    for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k - 3) * 0.3; for (let j = 2; j < 18; j++) { const x = 384 + Math.cos(a) * j * 13, y = 250 + Math.sin(a) * j * 13 + j * j * 0.28, l = 26 * Math.sin((j / 18) * 2.9 + 0.2); for (const q of [-1, 1]) leaf(g, x, y, l * 1.12, a + q * 1.15, 6.2, green()); } }
    for (let i = 0; i < 70; i++) leaf(g, rng.range(70, 186), 508, rng.range(90, 230), -Math.PI / 2 + rng.range(-0.5, 0.5), rng.range(3, 6), rng.chance(0.2) ? `rgb(${rng.int(96, 126)},${rng.int(84, 104)},40)` : green());
    for (let i = 0; i < 15; i++) { const x = rng.range(300, 468), y = rng.range(300, 468), a = rng.range(0, 6.28), c = rng.chance(0.45) ? `rgb(${rng.int(98, 136)},${rng.int(38, 58)},24)` : `rgb(${rng.int(60, 84)},${rng.int(84, 104)},30)`; for (const q of [-1.25, 0, 1.25]) leaf(g, x, y, 34, a + q, 13, c); }
  }), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75 }), { dust: 0 });
  mats.stem = patch(new THREE.MeshStandardMaterial({ color: 0x2c2f16, roughness: 0.9 }), { dust: 0 }); mats.thorn = patch(new THREE.MeshStandardMaterial({ color: 0x4a3a22, roughness: 0.8 }), { dust: 0 });
  tex.puddle = canvasTex(256, 256, (g) => blob(g, rng, 'rgba(26,28,26,.72)')); mats.puddle = decal(tex.puddle, { roughness: 0.04, metalness: 0.35 });
  mats.acid = decal(canvasTex(256, 256, (g) => { blob(g, rng, 'rgba(74,88,26,.72)'); for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(138,150,80,.3)'; g.beginPath(); g.arc(rng.range(60, 196), rng.range(60, 196), rng.range(1, 6), 0, 7); g.fill(); } }), { roughness: 0.1 });
  mats.sewage = decal(canvasTex(256, 256, (g) => { blob(g, rng, 'rgba(46,32,14,.95)'); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${rng.int(60, 90)},${rng.int(40, 60)},20,.5)`; g.beginPath(); g.arc(rng.range(50, 206), rng.range(50, 206), rng.range(1, 9), 0, 7); g.fill(); } }), { roughness: 0.25 });
  mats.scorch = decal(canvasTex(256, 256, (g) => { const q = g.createRadialGradient(128, 128, 5, 128, 128, 126); q.addColorStop(0, 'rgba(5,4,3,.95)'); q.addColorStop(1, 'rgba(5,4,3,0)'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); }));
  mats.net = patch(new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (g) => { g.strokeStyle = 'rgb(86,78,52)'; g.lineWidth = 5; for (let i = -256; i < 512; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 256, 256); g.moveTo(i + 256, 0); g.lineTo(i, 256); g.stroke(); } }), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 }), { dust: 0 });
  const sign = (bg, fg, draw) => patch(new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, 256, 256); g.fillStyle = g.strokeStyle = fg; draw(g);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rng.int(50, 110)},${rng.int(26, 50)},18,${rng.range(0.15, 0.8)})`; const s = rng.range(1, 13); g.fillRect(rng.range(0, 256), rng.range(0, 256), s, s * rng.range(0.4, 1.8)); }
  }), roughness: 0.75 }), { dust: 0 });
  const word = (g, t, y, s) => { g.font = `bold ${s}px Arial,sans-serif`; g.textAlign = 'center'; g.fillText(t, 128, y); };
  mats.signRad = sign('#b08d1c', '#15120c', (g) => {
    for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(128, 100); g.arc(128, 100, 76, i * 2.094 + 0.52, i * 2.094 + 1.57); g.fill(); }
    g.fillStyle = '#b08d1c'; g.beginPath(); g.arc(128, 100, 22, 0, 7); g.fill(); g.fillStyle = '#15120c'; g.beginPath(); g.arc(128, 100, 13, 0, 7); g.fill(); word(g, 'RADIATION', 226, 38);
  });
  mats.signTox = sign('#a8a291', '#1a1512', (g) => {
    g.beginPath(); g.arc(128, 84, 50, 0, 7); g.fill(); g.fillRect(100, 118, 56, 32); g.lineWidth = 13; g.beginPath(); g.moveTo(52, 128); g.lineTo(204, 188); g.moveTo(204, 128); g.lineTo(52, 188); g.stroke();
    g.fillStyle = '#a8a291'; for (const x of [108, 148]) { g.beginPath(); g.arc(x, 88, 14, 0, 7); g.fill(); } g.fillStyle = '#1a1512'; word(g, 'POISON', 236, 42);
  });
  mats.signVolt = sign('#b08d1c', '#15120c', (g) => { g.beginPath(); g.moveTo(146, 20); g.lineTo(82, 112); g.lineTo(122, 112); g.lineTo(100, 184); g.lineTo(176, 88); g.lineTo(134, 88); g.fill(); word(g, 'HIGH VOLTAGE', 230, 32); });
  mats.signWater = sign('#24476a', '#c9c7b8', (g) => { word(g, 'NO', 78, 66); word(g, 'SWIMMING', 138, 44); word(g, 'DEPTH UNKNOWN', 200, 27); });
  mats.signOil = sign('#c9bfa2', '#1c1a17', (g) => { g.beginPath(); g.moveTo(128, 20); g.bezierCurveTo(150, 70, 176, 96, 176, 126); g.arc(128, 126, 48, 0, Math.PI); g.bezierCurveTo(80, 96, 106, 70, 128, 20); g.fill(); word(g, 'OIL', 232, 54); });
  mats.signFire = sign('#a02a18', '#e6dcc4', (g) => { g.beginPath(); g.moveTo(128, 14); g.bezierCurveTo(196, 80, 206, 150, 128, 172); g.bezierCurveTo(50, 150, 74, 96, 104, 84); g.bezierCurveTo(100, 60, 110, 34, 128, 14); g.fill(); word(g, 'EXPLOSIVE', 226, 40); });
  mats.signAsb = sign('#8d2018', '#d8d2c0', (g) => { word(g, 'DANGER', 70, 52); word(g, 'ASBESTOS', 136, 44); word(g, 'DO NOT DISTURB', 196, 26); });
  mats.paper = patch(new THREE.MeshStandardMaterial({ map: canvasTex(192, 248, (g, w, h) => { drawPaper(g, w, h, rng); g.strokeStyle = 'rgba(30,24,20,.6)'; g.lineWidth = 2; for (let y = 34; y < h - 40; y += 15) { g.beginPath(); g.moveTo(24, y); for (let x = 24, e = rng.range(90, 162); x < e; x += 5) g.lineTo(x, y + rng.range(-3, 3)); g.stroke(); } }), roughness: 0.95, alphaTest: 0.5, side: THREE.DoubleSide }), { dyn: 1, dust: 0, gain: 1.3 });
  mats.gauge = patch(new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (g) => { g.fillStyle = '#b9b29a'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#221c16'; g.lineWidth = 3; for (let i = 0; i <= 10; i++) { const a = 2.4 + i * 0.45; g.beginPath(); g.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44); g.lineTo(64 + Math.cos(a) * 55, 64 + Math.sin(a) * 55); g.stroke(); } g.strokeStyle = '#7d1712'; g.lineWidth = 5; g.beginPath(); g.moveTo(64, 64); g.lineTo(96, 36); g.stroke(); }), roughness: 0.4 }), { dust: 0 });

  mats.gaugeB = patch(new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (g) => { g.fillStyle = '#b9b29a'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#221c16'; g.lineWidth = 3; for (let i = 0; i <= 10; i++) { const a = 2.4 + i * 0.45; g.beginPath(); g.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44); g.lineTo(64 + Math.cos(a) * 55, 64 + Math.sin(a) * 55); g.stroke(); } g.strokeStyle = 'rgba(120,20,14,.8)'; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 49, 5.9, 6.95); g.stroke(); for (let i = 0; i < 40; i++) splat(g, rng.range(0, 128), rng.range(0, 128), rng.range(1, 6), rng, 'rgba(80,46,20,.35)'); }), roughness: 0.4 }), { dyn: 1, dust: 0 });
  // Standing water over a whole floor.
  mats.flood = patch(new THREE.MeshStandardMaterial({ color: 0x1c1f18, transparent: true, opacity: 0.8, depthWrite: false, roughness: 0.3, metalness: 0.1 }), { dust: 0, ripple: 1 });
  // Live things in water: threads that swim, and blobs that crawl.
  const wet = { uT: U.uTime, uDyn: U.uDyn, uPower: U.uPower, ...torchU }, glow = 'float lit(vec3 p) { vec3 d = p - fPos; float l = length(d); return fInt * smoothstep(0.84, 0.985, dot(d / max(l, 0.001), fDir)) / (1.0 + l * l * 0.12) + dot(uDyn, vec3(0.3)) * uPower * 0.5 + 0.02; }';
  mats.worm = new THREE.ShaderMaterial({ uniforms: { ...wet }, side: THREE.DoubleSide, transparent: true, vertexShader: `attribute vec3 base; attribute vec4 ph; varying float vL; varying float vS; uniform float uT, uPower, fInt; uniform vec3 uDyn, fPos, fDir; ${glow}
      void main() { float t = position.x, w = sin(t * 7.0 - uT * ph.x * 3.0 + ph.y) * ph.z * 0.16 * (0.4 + t); float a = ph.w + 0.5 * sin(uT * 0.21 * ph.x + ph.y); vec2 f = vec2(cos(a), sin(a)); vec3 p = base + vec3(sin(uT * 0.11 * ph.x + ph.y), 0.0, cos(uT * 0.13 * ph.x + ph.y * 2.0)) * 0.18; p.xz += f * (t - 0.5) * ph.z + vec2(-f.y, f.x) * (w + position.y * ph.z * 0.045 * sin(3.14 * clamp(t + 0.08, 0.0, 1.0))); vS = position.y; vL = lit(p); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: 'varying float vL; varying float vS; void main() { gl_FragColor = vec4(vec3(0.62, 0.5, 0.42) * vL * (1.0 - 0.5 * abs(vS)), 0.9); }' });
  mats.cell = new THREE.ShaderMaterial({ uniforms: { ...wet, uH: { value: 600 } }, transparent: true, depthWrite: false, vertexShader: `attribute vec4 ph; varying float vL, vP, vK; uniform float uT, uPower, fInt, uH; uniform vec3 uDyn, fPos, fDir; ${glow}
      void main() { vec3 p = position + vec3(sin(uT * 0.17 + ph.x), -abs(sin(uT * 0.13 + ph.y)) * 0.35, cos(uT * 0.15 + ph.x * 2.0)) * ph.z; vL = lit(p); vP = ph.x; vK = ph.w; vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(ph.w * uH / max(-mv.z, 0.1), 1.0, 160.0); }`,
    fragmentShader: `varying float vL, vP, vK; uniform float uT; void main() { vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0;
      if (vK < 0.012) { gl_FragColor = vec4(vec3(0.42, 0.36, 0.22) * vL * 1.4, smoothstep(1.0, 0.3, r) * 0.7); return; } // silt
      float a = atan(q.y, q.x), R = 0.62 + 0.16 * sin(a * 3.0 + vP + uT * 0.5) + 0.12 * sin(a * 5.0 - uT * 0.7 + vP * 3.0); if (r > R) discard; float rim = smoothstep(R - 0.16, R, r), nuc = smoothstep(0.24, 0.16, length(q * 2.0 - vec2(0.12 * sin(vP), 0.1))), gr = fract(sin(dot(floor(q * 34.0), vec2(12.9, 78.2)) + vP) * 43758.5);
      gl_FragColor = vec4(mix(vec3(0.5, 0.6, 0.34), vec3(0.3, 0.2, 0.1), nuc) * vL * (0.8 + 0.5 * rim), 0.22 + 0.4 * rim + 0.55 * nuc + 0.2 * step(0.8, gr)); }` });
  { const liq = (c, o, r = 0.3, p = {}) => patch(new THREE.MeshStandardMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, roughness: r, metalness: 0.1, ...p }), { dyn: 1, dust: 0, ripple: 1 }); mats.floodC = liq(0x2b332f, 0.34, 0.12); mats.floodD = liq(0x14150e, 0.93, 0.35); mats.floodO = liq(0x040304, 0.96, 0.07, { metalness: 0.45 }); mats.floodS = liq(0x241706, 0.96, 0.4); mats.floodW = liq(0x3c6a12, 0.86, 0.25, { emissive: 0x2f7a08, emissiveIntensity: 0.5 }); mats.floodA = liq(0x2b330a, 0.72, 0.08);
    const cl = (g, col, n, R, a) => { for (let i = 0; i < n; i++) { const t = rng.range(0, 6.28), d = Math.sqrt(rng.f()) * R, x = 128 + Math.cos(t) * d, y = 128 + Math.sin(t) * d, r = rng.range(3, 26) * (1.15 - d / 128), k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, `rgba(${col},${a})`); k.addColorStop(0.6, `rgba(${col},${a * 0.7})`); k.addColorStop(1, `rgba(${col},0)`); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); } }, spots = (g, col, n) => { for (let i = 0; i < n; i++) { const t = rng.range(0, 6.28), d = Math.pow(rng.f(), 0.6) * 122; g.fillStyle = `rgba(${col},${rng.range(0.5, 1)})`; g.beginPath(); g.arc(128 + Math.cos(t) * d, 128 + Math.sin(t) * d, rng.range(0.7, 4.6), 0, 7); g.fill(); } };
    mats.rotB = decal(canvasTex(256, 256, (g) => { cl(g, '7,8,6', 130, 100, 0.72); cl(g, '40,44,28', 30, 80, 0.45); spots(g, '6,7,5', 420); spots(g, '58,62,44', 60); }), { roughness: 1 }); mats.rotG = decal(canvasTex(256, 256, (g) => { cl(g, '52,72,26', 130, 100, 0.6); cl(g, '14,22,8', 40, 66, 0.6); spots(g, '78,98,44', 260); spots(g, '14,20,8', 200); }), { roughness: 1 }); mats.rotW = decal(canvasTex(256, 256, (g) => { cl(g, '30,32,24', 60, 84, 0.45); cl(g, '128,130,112', 60, 80, 0.42); spots(g, '150,152,134', 260); }), { roughness: 1 });
    mats.soot = decal(canvasTex(256, 256, (g) => cl(g, '4,4,4', 100, 92, 0.42)), { roughness: 1 }); mats.frost = decal(canvasTex(256, 256, (g) => { cl(g, '168,190,204', 60, 88, 0.2); for (let i = 0; i < 520; i++) { const t = rng.range(0, 6.28), d = Math.sqrt(rng.f()) * 108, x = 128 + Math.cos(t) * d, y = 128 + Math.sin(t) * d, a = rng.range(0, 6.28); g.strokeStyle = `rgba(200,218,228,${rng.range(0.1, 0.5) * (1.1 - d / 118)})`; g.lineWidth = 0.7; for (let k = 0; k < 3; k++) { const e = a + k * 1.047, l = rng.range(2, 9); g.beginPath(); g.moveTo(x - Math.cos(e) * l, y - Math.sin(e) * l); g.lineTo(x + Math.cos(e) * l, y + Math.sin(e) * l); g.stroke(); } } }), { roughness: 0.4 });
    const iceT = canvasTex(512, 512, (g) => { g.fillStyle = '#5c6e77'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 160; i++) { const x = rng.range(0, 512), y = rng.range(0, 512), r = rng.range(14, 80), k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, rng.chance(0.5) ? 'rgba(150,176,188,.16)' : 'rgba(34,48,56,.2)'); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); } for (let i = 0; i < 26; i++) { let x = rng.range(0, 512), y = rng.range(0, 512), a = rng.range(0, 6.28); for (let j = 0; j < 14; j++) { g.strokeStyle = `rgba(196,216,224,${0.42 - j * 0.025})`; g.lineWidth = 1.3 - j * 0.07; g.beginPath(); g.moveTo(x, y); a += rng.range(-0.5, 0.5); x += Math.cos(a) * 14; y += Math.sin(a) * 14; g.lineTo(x, y); g.stroke(); } } }); mats.iceFloor = patch(new THREE.MeshStandardMaterial({ map: iceT, transparent: true, opacity: 0.86, roughness: 0.07, metalness: 0.1 }), { dust: 0 }); mats.ice = patch(new THREE.MeshStandardMaterial({ color: 0x8fb0be, transparent: true, opacity: 0.6, roughness: 0.06 }), { dust: 0 });
    mats.soil = flat(0x1d140c, { roughness: 1 }); mats.char = patch(new THREE.MeshStandardMaterial({ color: 0x0a0908, roughness: 0.95 }), { dust: 0 }); mats.china = patch(new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (g) => { g.fillStyle = '#5f5d54'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 110; i++) { const x = rng.range(0, 256), y = rng.range(0, 256), w = rng.range(2, 15), h = rng.range(20, 150), k = g.createLinearGradient(0, y, 0, y + h); k.addColorStop(0, `rgba(${rng.pick(['84,60,28', '58,48,30', '104,84,44'])},${rng.range(0.1, 0.42)})`); k.addColorStop(1, 'rgba(80,60,30,0)'); g.fillStyle = k; g.fillRect(x, y, w, h); } }), roughness: 0.25, side: THREE.DoubleSide }), { dyn: 1, dust: 0 }); mats.murk = flat(0x1c1405, { roughness: 0.1 }); mats.blade = flat(0x6e6862, { roughness: 0.32, metalness: 0.85, side: THREE.DoubleSide }); mats.slimeG = flat(0x33420f, { roughness: 0.08, metalness: 0.15 }); mats.slimeB = flat(0x1c150b, { roughness: 0.07, metalness: 0.15 }); mats.slimeP = flat(0x4d2a24, { roughness: 0.1, metalness: 0.1 });
    const cloth = (base, stripe, n) => canvasTex(512, 512, (g) => { g.fillStyle = base; g.fillRect(0, 0, 512, 512); if (stripe) for (let i = 0; i < 32; i++) { g.fillStyle = stripe; g.fillRect(i * 16, 0, 3, 512); } for (let i = 0; i < 26000; i++) { g.fillStyle = rng.chance(0.5) ? 'rgba(0,0,0,.13)' : 'rgba(170,150,120,.06)'; g.fillRect(rng.range(0, 512), rng.range(0, 512), 1.4, 2.6); } for (let i = 0; i < n; i++) { const x = rng.range(0, 512), y = rng.range(0, 512), r = rng.range(20, 120), k = g.createRadialGradient(x, y, r * 0.3, x, y, r), c = rng.pick(['28,18,8', '40,28,10', '12,12,8', '46,14,8']); k.addColorStop(0, `rgba(${c},.34)`); k.addColorStop(0.86, `rgba(${c},.46)`); k.addColorStop(1, `rgba(${c},0)`); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); } }); mats.carpet = patch(new THREE.MeshStandardMaterial({ map: cloth('#3d1f1a', '', 22), roughness: 0.75 }), { dyn: 1, dust: 0 }); mats.ticking = patch(new THREE.MeshStandardMaterial({ map: cloth('#7d7663', 'rgba(44,52,70,.6)', 26), roughness: 0.95 }), { dyn: 1, dust: 0 });
    mats.water = decal(canvasTex(256, 256, (g) => blob(g, rng, 'rgba(24,27,25,.6)')), { roughness: 0.05, metalness: 0.3 }, { dyn: 1 });
    mats.static = new THREE.ShaderMaterial({ uniforms: { uT: U.uTime }, vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vU; uniform float uT; float h(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); } void main() { vec2 q = floor(vU * vec2(90.0, 70.0)); float n = h(q + floor(uT * 24.0) * 1.7), b = 0.75 + 0.25 * sin(vU.y * 9.0 - uT * 5.0); vec2 e = smoothstep(vec2(0.0), vec2(0.1), vU) * smoothstep(vec2(0.0), vec2(0.1), 1.0 - vU); gl_FragColor = vec4(vec3(0.34, 0.4, 0.5) * n * b * e.x * e.y, 1.0); }' }); }
  mats.ring = new THREE.ShaderMaterial({ uniforms: { ...wet }, transparent: true, depthWrite: false, vertexShader: `attribute vec2 rt; varying vec2 vU; varying float vA, vL; uniform float uT, uPower, fInt; uniform vec3 uDyn, fPos, fDir; ${glow}
      void main() { vU = uv * 2.0 - 1.0; vA = (uT - rt.x) / 1.9; vec4 p = instanceMatrix * vec4(position, 1.0); vL = lit(p.xyz); gl_Position = projectionMatrix * viewMatrix * p; }`, fragmentShader: 'varying vec2 vU; varying float vA, vL; void main() { if (vA > 1.0 || vA < 0.0) discard; float r = length(vU), a = 0.0; for (int i = 0; i < 3; i++) { float k = vA * 1.05 - float(i) * 0.17; if (k > 0.0) { float d = (r - k) / 0.045; a += exp(-d * d) * (1.0 - float(i) * 0.28); } } a *= (1.0 - vA) * (1.0 - vA) * 0.5; if (a < 0.008) discard; gl_FragColor = vec4(vec3(0.42, 0.47, 0.46) * (vL + 0.02), a); }' });
  mats.flow = new THREE.ShaderMaterial({ uniforms: { ...wet }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `attribute vec2 fs; varying vec2 vS; varying float vL; uniform float uT, uPower, fInt; uniform vec3 uDyn, fPos, fDir; ${glow}
      void main() { vS = fs; vL = lit(position); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`, fragmentShader: `varying vec2 vS; varying float vL; uniform float uT; float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() { float e = abs(vS.y) + (n(vS * vec2(3.0, 1.0)) - 0.5) * 0.3, s = n(vec2(vS.x * 2.2 - uT * 2.6, vS.y * 5.0)) * 0.6 + n(vec2(vS.x * 6.0 - uT * 4.4, vS.y * 13.0)) * 0.4, w = smoothstep(0.6, 0.82, s); float a = smoothstep(1.0, 0.8, e) * (0.5 + 0.35 * w); if (a < 0.01) discard; gl_FragColor = vec4(mix(vec3(0.05, 0.056, 0.05), vec3(0.3, 0.34, 0.33), w) * (vL * 1.1 + 0.01), a); }` });
  mats.stream = new THREE.ShaderMaterial({ uniforms: { ...wet, uF: { value: 1 }, uC: { value: new THREE.Color(0.24, 0.28, 0.28) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `attribute vec4 st; varying vec4 vS; varying float vL; uniform float uT, uPower, fInt; uniform vec3 uDyn, fPos, fDir; ${glow}
      void main() { vS = st; vL = lit(position); vec3 p = position; float k = st.z * st.z * (1.0 - st.w * 0.6); p.x += sin(st.x * 5.0 - uT * 9.0) * 0.022 * k; p.z += cos(st.x * 4.3 - uT * 7.7) * 0.022 * k; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying vec4 vS; varying float vL; uniform float uT, uF; uniform vec3 uC; float h(float p) { return fract(sin(p * 91.7) * 4375.5); } float n(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h(i), h(i + 1.0), f); }
      void main() { float x = vS.x * 6.0 - uT * 18.0, a = 0.35 + 0.65 * n(x + vS.y * 1.3) * (0.5 + 0.5 * n(x * 3.1 + vS.y * 5.0)); a *= smoothstep(1.0, 0.35, abs(vS.y)) * smoothstep(1.02, 0.7, vS.z * (vS.w > 0.5 ? 1.0 : 0.72)) * mix(0.7, 0.34, vS.w); a *= clamp(uF * 1.2, 0.0, 1.3); if (a < 0.01) discard; gl_FragColor = vec4(uC * (vL * 1.1 + 0.01), a); }` });
  mats.flame = new THREE.ShaderMaterial({ uniforms: { uT: U.uTime, uK: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 fl; varying vec2 vP; varying float vS; uniform float uK; void main() { vec3 c = (modelMatrix * vec4(fl.xyz, 1.0)).xyz; vec3 r = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])); vP = position.xy; vS = fract(fl.w * 7.31) * 40.0; float s = fl.w * (0.35 + 0.65 * uK); vec3 w = c + r * position.x * s * 0.62 + vec3(0.0, position.y * s * 1.5, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `varying vec2 vP; varying float vS; uniform float uT, uK; float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() { float y = vP.y, t = uT * 2.6 + vS; float w = (n(vec2(vP.x * 2.0 + vS, y * 2.2 - t)) - 0.5) * 0.9 * y; vec2 q = vec2(vP.x + w, y); float f = n(q * vec2(3.4, 2.2) + vec2(vS, -t * 1.25)) * 0.62 + n(q * vec2(7.5, 5.0) + vec2(vS, -t * 2.1)) * 0.38; float shape = 1.0 - abs(q.x) / max(0.02, 0.86 * sqrt(max(0.0, y + 0.03)) * pow(max(0.0, 1.0 - y), 0.62) * 1.25); float v = shape * 0.95 + f * 0.95 - 0.55 - y * 0.42; float a = smoothstep(0.0, 0.34, v); if (a < 0.01) discard; vec3 c = mix(vec3(0.75, 0.09, 0.01), vec3(1.0, 0.36, 0.05), smoothstep(0.05, 0.4, v)); c = mix(c, vec3(1.0, 0.78, 0.34), smoothstep(0.4, 0.85, v)); gl_FragColor = vec4(c * a * 0.85 * smoothstep(0.0, 0.07, y) * min(1.0, uK * 1.6), 1.0); }` });
  mats.bug = new THREE.ShaderMaterial({ uniforms: { ...wet, uH: { value: 600 } }, transparent: true, depthWrite: false, vertexShader: `varying float vL; uniform float uT, uPower, fInt, uH; uniform vec3 uDyn, fPos, fDir; ${glow}
      void main() { vL = lit(position); vec4 mv = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(0.044 * uH / max(-mv.z, 0.1), 2.0, 60.0); }`,
    fragmentShader: `varying float vL; uniform float uT; void main() { vec2 q = (gl_PointCoord - 0.5) * 2.0; float body = smoothstep(1.0, 0.7, length(q * vec2(4.2, 1.9))), wing = smoothstep(1.0, 0.6, length((vec2(abs(q.x), q.y) - vec2(0.45, -0.12)) * vec2(2.2, 4.4))) * (0.5 + 0.5 * sin(uT * 190.0)); float a = max(body * 0.95, wing * 0.4); if (a < 0.03) discard; gl_FragColor = vec4(mix(vec3(0.6) * vL, vec3(0.03, 0.028, 0.025) + 0.12 * vL, body), a); }` });

  tex.puff = canvasTex(128, 128, (g) => {
    for (let i = 0; i < 26; i++) { const x = 64 + rng.range(-26, 26), y = 64 + rng.range(-26, 26), r = rng.range(14, 36); const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,.12)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }
  });
  tex.cookie = canvasTex(256, 256, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
    const q = g.createRadialGradient(128, 128, 0, 128, 128, 127);
    q.addColorStop(0, '#fff'); q.addColorStop(0.22, '#f4f0e4'); q.addColorStop(0.4, '#8f8b80'); q.addColorStop(0.5, '#a39e90'); q.addColorStop(0.75, '#4a4740'); q.addColorStop(1, '#000');
    g.fillStyle = q; g.fillRect(0, 0, 256, 256);
    g.globalAlpha = 0.12; g.strokeStyle = '#000'; g.lineWidth = 5; for (const r of [34, 66, 90]) { g.beginPath(); g.arc(128, 128, r, 0, 7); g.stroke(); }
  });
  for (const k in mats) { const m = mats[k]; if (m.isMaterial) m.name = k; }
}
function blob(g, rng, col) {
  g.fillStyle = col; g.filter = 'blur(2px)';
  g.beginPath();
  const n = 40, ph = [rng.f() * 6, rng.f() * 6, rng.f() * 6];
  for (let i = 0; i <= n; i++) { const a = (i / n) * 6.2832, r = 88 + 14 * Math.sin(a * 2 + ph[0]) + 11 * Math.sin(a * 3 + ph[1]) + 7 * Math.sin(a * 5 + ph[2]); g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); }
  g.fill(); g.filter = 'none';
}

// A page that has been wet, folded, trodden on and torn. Transparent outside its ragged edge.
// A page that has been lying on a wet factory floor: nearly square edges, tide marks, ground-in dirt, folds that have gone grey.
export function drawPaper(g, w, h, rng) {
  const G = 96, no = Array.from({ length: G * G }, () => rng.f()), sm = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, k = y - j, u = f * f * (3 - 2 * f), v = k * k * (3 - 2 * k), at = (a, b) => no[(((b % G) + G) % G) * G + (((a % G) + G) % G)]; return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; }, fb = (x, y) => sm(x, y) * 0.5 + sm(x * 2.1 + 7, y * 2.1 + 3) * 0.27 + sm(x * 4.3 + 1, y * 4.3 + 9) * 0.15 + sm(x * 9.1, y * 9.1) * 0.08;
  const im = g.createImageData(w, h), D = im.data, S = 7 / w, fx = w * rng.range(0.47, 0.53), fy = h * rng.range(0.46, 0.54), ear = rng.range(0.03, 0.08) * w, st = Array.from({ length: 3 }, () => [rng.range(0, w), rng.range(0, h), rng.range(0.16, 0.42) * w, rng.range(0, 40)]), grease = [rng.range(0.2, 0.8) * w, rng.range(0.2, 0.8) * h, rng.range(0.05, 0.1) * w], low = rng.range(0.12, 0.3), line = h / 21;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = fb(x * S, y * S), fine = no[((y * 7) % G) * G + ((x * 5) % G)], fib = sm(x * 0.35, y * 0.05); let k = 0.8 + (n - 0.5) * 0.34 + (fine - 0.5) * 0.045 + (fib - 0.5) * 0.05, r = 186, q = 176, b = 152;
    if (y > h * 0.1 && y % line < 1) { r -= 26; q -= 16; b += 2; } if (Math.abs(x - w * 0.13) < 0.8) r += 12, q -= 22, b -= 20;
    for (const [sx, sy, R, o] of st) { const d = Math.hypot(x - sx, (y - sy) * 1.15) / R + (fb(x * S * 1.4 + o, y * S * 1.4) - 0.5) * 0.75; if (d < 1) { const e = clamp((d - 0.86) / 0.14), i = 0.07 + 0.3 * e * e; r *= 1 - i * 0.62; q *= 1 - i * 0.8; b *= 1 - i; } }
    const dirt = clamp((fb(x * S * 2.3 + 20, y * S * 2.3 + 11) - 0.5) * 3.4) * 0.5 + clamp((n - 0.62) * 4) * 0.35 + clamp((y / h - 1 + low) / low) * 0.42 * fb(x * S * 3, y * S * 3) * 1.6, edge = Math.min(x, y, w - 1 - x, h - 1 - y), rim = clamp(1 - edge / (w * 0.05)) * (0.3 + 0.5 * fb(x * S * 3 + 5, y * S * 3));
    const m = clamp(dirt + rim, 0, 0.86); r += (52 - r) * m; q += (43 - q) * m; b += (31 - b) * m; if (Math.hypot(x - grease[0], y - grease[1]) < grease[2] * (0.7 + n * 0.6)) { r *= 0.8; q *= 0.76; b *= 0.66; }
    const cx = x - fx - Math.sin(y * 0.02) * 1.5, cy = y - fy - Math.sin(x * 0.017) * 1.5; for (const c of [cx, cy]) { const a = Math.abs(c); if (a < 7) { k -= 0.13 * Math.exp(-a * 0.55) * (0.5 + fine); if (c > 0) k += 0.05 * Math.exp(-a * 0.35); else k -= 0.03 * Math.exp(-a * 0.2); } }
    const c1 = fb(x * S * 1.1 + 40, y * S * 1.1 + 40), ck = Math.abs(c1 - 0.5); if (ck < 0.007) k -= 0.07 * (1 - ck / 0.007); const j = (sm(x * 0.09 + 3, y * 0.09) - 0.5) * 3.4 + (fine - 0.5) * 1.1, inn = Math.min(x - 2.5, w - 3.5 - x, y - 2.5, h - 3.5 - y) + j - (sm(x * 0.013, y * 0.013 + 50) > 0.72 ? 5 : 0), cut = x + (h - y) < ear * 1.0 + 6 ? -1 : 1, i = (y * w + x) * 4; D[i] = r * k; D[i + 1] = q * k; D[i + 2] = b * k; D[i + 3] = cut < 0 ? 0 : clamp(inn + 0.5) * 255;
  }
  const t = document.createElement('canvas'); t.width = w; t.height = h; const c = t.getContext('2d'); c.putImageData(im, 0, 0); c.globalCompositeOperation = 'source-atop';
  const px = rng.range(0.55, 0.9) * w, py = rng.range(0.65, 0.92) * h; for (let i = 0; i < 9; i++) { c.strokeStyle = `rgba(40,28,18,${0.1 + rng.f() * 0.1})`; c.lineWidth = 0.9; c.beginPath(); c.ellipse(px, py, (i + 1) * w * 0.0045, (i + 1) * w * 0.0062, 0.4, rng.range(0, 1.4), rng.range(3.6, 6)); c.stroke(); } // a thumb print
  if (rng.chance(0.55)) { const bx = rng.range(0.1, 0.9) * w, by = rng.range(0.1, 0.9) * h; for (let i = 0; i < 15; i++) { const a = rng.f() ** 2 * w * 0.12, q = rng.range(0, 6.28), r = (0.2 + rng.f() ** 3) * w * 0.016, k = c.createRadialGradient(bx + Math.cos(q) * a, by + Math.sin(q) * a, r * 0.3, bx + Math.cos(q) * a, by + Math.sin(q) * a, r); k.addColorStop(0, 'rgba(58,12,7,.72)'); k.addColorStop(0.8, 'rgba(46,9,5,.8)'); k.addColorStop(1, 'rgba(46,9,5,0)'); c.fillStyle = k; c.fillRect(0, 0, w, h); } }
  g.drawImage(t, 0, 0);
}
