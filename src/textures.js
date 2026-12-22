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
  uWaterY: { value: -0.35 },
  uTime: { value: 0 },
};

export function patch(mat, opts = {}) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 bake; ${opts.cut ? 'attribute float cut; varying float vCut;' : ''} varying vec4 vBake; varying vec3 vWP2; varying vec3 vWN2; uniform float uTime;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${opts.vert || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vBake = bake; ${opts.cut ? 'vCut = cut;' : ''}
        vWP2 = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWN2 = normalize(mat3(modelMatrix) * objectNormal);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vBake; varying vec3 vWP2; varying vec3 vWN2; ${opts.cut ? 'varying float vCut;' : ''}
        uniform float uPower; uniform vec3 uAmb; uniform vec3 uDyn; uniform vec4 uPool; uniform float uWaterY; uniform float uTime;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        ${opts.cut ? `float cv = vCut + 0.11 * sin(vWP2.x * 61.0 + vWP2.y * 47.0) * sin(vWP2.z * 57.0 - vWP2.y * 39.0) + 0.06 * sin(vWP2.x * 131.0 + vWP2.z * 117.0 + vWP2.y * 143.0); if (cv < 0.0) discard; diffuseColor.rgb *= 0.35 + 0.65 * smoothstep(0.0, 0.5, cv); diffuseColor.rgb = mix(vec3(0.32, 0.15, 0.06), diffuseColor.rgb, smoothstep(0.0, 0.12, cv));` : ''}
        ${opts.dust === 0 ? '' : `{ float up = smoothstep(0.6, 0.95, vWN2.y) * step(uWaterY, vWP2.y);
          float n = 0.5 + 0.25 * sin(vWP2.x * 3.1 + sin(vWP2.z * 2.3)) + 0.25 * sin(vWP2.z * 4.7 + sin(vWP2.x * 1.9));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.135, 0.118, 0.092), up * n * ${(opts.dust ?? 0.5).toFixed(2)}); }`}
        diffuseColor.rgb *= mix(1.0, vBake.a, 0.55);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 upV = normalize((viewMatrix * vec4(0.25, 1.0, 0.15, 0.0)).xyz);
          float rel = clamp(1.0 + dot(normal - normalize(vNormal), upV) * 1.1, 0.35, 1.8);
          vec3 base = ${opts.dyn ? 'uDyn' : 'vBake.rgb'} * uPower;
          totalEmissiveRadiance += diffuseColor.rgb * (base + uAmb * vBake.a) * rel * ${(opts.gain ?? 1).toFixed(2)}; }`)
      .replace('#include <fog_fragment>', `
        float fogK = 1.0;
        if (vWP2.y < uWaterY && vWP2.x > uPool.x - 0.3 && vWP2.x < uPool.z + 0.3 && vWP2.z > uPool.y - 0.3 && vWP2.z < uPool.w + 0.3) {
          vec3 ray = vWP2 - cameraPosition;
          float f = cameraPosition.y > uWaterY ? (uWaterY - vWP2.y) / max(cameraPosition.y - vWP2.y, 0.001) : 1.0;
          float d = length(ray) * f;
          fogK = 1.0 - f + step(cameraPosition.y, uWaterY);
          vec3 T = exp(-d * vec3(0.34, 0.105, 0.135));
          gl_FragColor.rgb = gl_FragColor.rgb * T + vec3(0.0016, 0.0062, 0.0056) * (1.0 - T);
        }
        #ifdef USE_FOG
        { float fd = vFogDepth * fogK; gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 1.0 - exp(-fogDensity * fogDensity * fd * fd)); }
        #endif`);
  };
  mat.customProgramCacheKey = () => JSON.stringify(opts);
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
function bloodText(text) {
  return canvasTex(1024, 512, (g, w, h) => {
    const rng = new Rng(text.length * 77 + 5);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const size = Math.min(250, 1500 / text.length);
    g.font = `900 ${size}px "Comic Sans MS","Segoe Print","Bradley Hand",cursive,sans-serif`;
    const step = Math.min(w * 0.9 / text.length, size * 0.72);
    let x = w / 2 - (step * (text.length - 1)) / 2;
    for (const ch of text) {
      for (let k = 0; k < 5; k++) {
        g.save(); g.translate(x + rng.range(-7, 7), h * 0.4 + rng.range(-9, 9)); g.rotate(rng.range(-0.12, 0.12));
        g.fillStyle = BLOOD[k % 3]; g.fillText(ch, 0, 0); g.restore();
      }
      if (ch !== ' ') for (let k = 0; k < 4; k++) { // runs
        const dx = x + rng.range(-step * 0.35, step * 0.35), y0 = h * 0.4 + rng.range(0, size * 0.25), l = rng.range(40, 210), t = rng.range(3, 8);
        g.strokeStyle = BLOOD[k % 3]; g.lineWidth = t; g.lineCap = 'round';
        g.beginPath(); g.moveTo(dx, y0); g.lineTo(dx + rng.range(-3, 3), y0 + l); g.stroke();
        g.fillStyle = BLOOD[0]; g.beginPath(); g.arc(dx, y0 + l, t * 0.8, 0, 7); g.fill();
      }
      x += step;
    }
    for (let i = 0; i < 70; i++) splat(g, rng.range(0, w), rng.range(0, h * 0.85), rng.range(1, 8), rng, rng.pick(BLOOD));
  });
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
  for (const n of ['rust', 'pipe', 'paint', 'paintRed', 'paintYellow', 'concrete', 'plaster', 'plasterBlue', 'dado', 'brick', 'tile', 'plate', 'wood']) mats[n] = std(n);
  mats.grate = std('grate', {}, { alphaTest: 0.5, side: THREE.DoubleSide });
  mats.shell = std('rust', { dust: 0.3, cut: 1 }, { side: THREE.DoubleSide });
  mats.dark = patch(new THREE.MeshStandardMaterial({ color: 0x0b0908, roughness: 1, side: THREE.DoubleSide }), { dust: 0, cut: 1 });

  // Moving things are lit by the light sampled where the player is.
  const dyn = (n, p = {}, o = {}) => std(n, { dyn: 1, dust: 0, ...o }, p);
  mats.dRust = dyn('rust'); mats.dPipe = dyn('pipe'); mats.dWood = dyn('wood'); mats.dPaint = dyn('paint'); mats.dPlate = dyn('plate');
  mats.dRustD = dyn('rust', { side: THREE.DoubleSide });
  mats.dGrate = dyn('grate', { alphaTest: 0.5, side: THREE.DoubleSide });
  const cloth = (c, r = 0.95) => { const m = dyn('cloth', { color: c }); m.metalness = 0; m.roughness = r; return m; };
  mats.shirt = cloth(0x3f4a52); mats.jeans = cloth(0x2c3a55); mats.glove = cloth(0x7a5a34, 0.8); mats.shoe = cloth(0x2a2522, 0.7);
  mats.shoeSole = cloth(0x8f897c); mats.fur = cloth(0x4a4038); mats.trash = cloth(0x20231f, 0.35); mats.bandage = cloth(0xb9ad96);
  const flat = (c, p = {}, o = {}) => patch(new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0, ...p }), { dyn: 1, dust: 0, ...o });
  mats.skin = flat(0x9a6a5a); mats.steel = flat(0x8d9299, { roughness: 0.28, metalness: 0.85 });
  mats.black = flat(0x0d0d0e, { roughness: 0.45 }); mats.rubber = flat(0x191817, { roughness: 0.8 });
  mats.spider = flat(0x120d0a, { roughness: 0.4 }); mats.spiderBig = flat(0x1a0c08, { roughness: 0.35 });
  mats.red = flat(0x7d1712); mats.green = flat(0x33502f); mats.white = flat(0xb8b3a4); mats.brass = flat(0x8a6a2c, { metalness: 0.8, roughness: 0.4 });
  mats.orange = flat(0xa34d12); mats.poop = flat(0x2c1a0c, { roughness: 0.5 }); mats.blue = flat(0x274b6e);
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
  mats.words = ['DEATH', 'DEATH', 'IT SEES YOU', 'LISTEN', 'DONT LOOK IN', 'STILL HERE'].map((t) => decal(bloodText(t), { roughness: 0.4 }));
  mats.web = patch(new THREE.MeshStandardMaterial({
    map: canvasTex(512, 512, (g) => {
      g.strokeStyle = 'rgba(150,150,142,.5)'; g.lineWidth = 1.1;
      const spokes = Array.from({ length: 15 }, (_, i) => (i / 15) * 6.283 + rng.range(-0.12, 0.12));
      for (const a of spokes) { g.beginPath(); g.moveTo(256, 256); g.lineTo(256 + Math.cos(a) * 252, 256 + Math.sin(a) * 252); g.stroke(); }
      for (let r = 14; r < 245; r += rng.range(11, 19)) { g.globalAlpha = rng.range(0.4, 0.95); g.beginPath(); for (let i = 0; i <= 15; i++) { const a = spokes[i % 15], a0 = spokes[(i + 14) % 15]; const x = 256 + Math.cos(a) * r, y = 256 + Math.sin(a) * r; if (i === 0) g.moveTo(x, y); else { const m = i === 15 ? a + 0 : (a + a0) / 2; g.quadraticCurveTo(256 + Math.cos(m) * r * 0.88, 256 + Math.sin(m) * r * 0.88, x, y); } } g.stroke(); }
    }), transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.9,
  }), { dust: 0 });
  mats.puddle = decal(canvasTex(256, 256, (g) => blob(g, rng, 'rgba(26,28,26,.72)')), { roughness: 0.04, metalness: 0.35 });
  mats.acid = decal(canvasTex(256, 256, (g) => { blob(g, rng, 'rgba(120,170,20,.85)'); for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(220,250,120,.35)'; g.beginPath(); g.arc(rng.range(60, 196), rng.range(60, 196), rng.range(1, 6), 0, 7); g.fill(); } }), { roughness: 0.08, emissive: 0x2c3a04, emissiveIntensity: 0.5 });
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
  mats.signAsb = sign('#8d2018', '#d8d2c0', (g) => { word(g, 'DANGER', 70, 52); word(g, 'ASBESTOS', 136, 44); word(g, 'DO NOT DISTURB', 196, 26); });
  mats.paper = patch(new THREE.MeshStandardMaterial({ map: canvasTex(128, 160, (g) => { g.fillStyle = '#b5a888'; g.fillRect(0, 0, 128, 160); g.strokeStyle = 'rgba(30,24,20,.75)'; g.lineWidth = 2; for (let y = 18; y < 145; y += 11) { g.beginPath(); g.moveTo(12, y); for (let x = 12; x < rng.range(70, 116); x += 5) g.lineTo(x, y + rng.range(-2.5, 2.5)); g.stroke(); } g.fillStyle = 'rgba(80,30,10,.35)'; g.beginPath(); g.arc(100, 130, 26, 0, 7); g.fill(); }), roughness: 0.95, side: THREE.DoubleSide }), { dyn: 1, dust: 0, gain: 1.5 });
  mats.gauge = patch(new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (g) => { g.fillStyle = '#b9b29a'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#221c16'; g.lineWidth = 3; for (let i = 0; i <= 10; i++) { const a = 2.4 + i * 0.45; g.beginPath(); g.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44); g.lineTo(64 + Math.cos(a) * 55, 64 + Math.sin(a) * 55); g.stroke(); } g.strokeStyle = '#7d1712'; g.lineWidth = 5; g.beginPath(); g.moveTo(64, 64); g.lineTo(96, 36); g.stroke(); }), roughness: 0.4 }), { dust: 0 });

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
