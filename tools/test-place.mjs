// Builds many levels without playing them and looks for things put where they cannot be:
// inside a wall, inside a pipe or another machine, or hanging on nothing.
// node tools/test-place.mjs [first seed] [how many] [v = list each one]
import { createRequire } from 'node:module'; import { build } from 'esbuild';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [first = 1, count = 40, list] = process.argv.slice(2);
const entry = `import * as THREE from 'three'; import { generate, CEIL, TOP } from './src/layout.js'; import { World } from './src/world.js'; import { Builder } from './src/builder.js'; import { buildMaterials } from './src/textures.js';
const WT = 0.125; let prims = [], owner = null, id = 0;
const wrap = (o, k, fn) => { const f = o[k]; o[k] = function (...a) { return fn.call(this, f, a); }; };
let depth = 0; for (const k of ['box', 'boxAt', 'tube', 'torus', 'geom']) wrap(Builder.prototype, k, function (f, a) {
  if (depth) return f.apply(this, a); const mat = this.clean.has(this.zone) ? null : a[0], before = new Map([...this.buckets].map(([n, b]) => [b, b.pos.length])); depth++; const r = f.apply(this, a); depth--;
  const e = { mat: a[0], k, owner, x0: 1e9, y0: 1e9, z0: 1e9, x1: -1e9, y1: -1e9, z1: -1e9 }; for (const b of this.buckets.values()) for (let i = before.get(b) || 0; i < b.pos.length; i += 3) { const [x, y, z] = [b.pos[i], b.pos[i + 1], b.pos[i + 2]]; e.x0 = Math.min(e.x0, x); e.x1 = Math.max(e.x1, x); e.y0 = Math.min(e.y0, y); e.y1 = Math.max(e.y1, y); e.z0 = Math.min(e.z0, z); e.z1 = Math.max(e.z1, z); } prims.push(e); return r; });
const props = ['vent', 'bigPipe', ...Object.getOwnPropertyNames(World.prototype).filter((n) => n.startsWith('p_'))];
for (const k of props) wrap(World.prototype, k, function (f, a) { const old = owner; owner = { k, id: ++id, area: a[0] }; const r = f.apply(this, a); owner = old; return r; });
wrap(World.prototype, 'lighting', function (f, a) { owner = { k: 'lamp', id: 0 }; const r = f.apply(this, a); owner = null; return r; });
window.audit = (seed) => {
  prims = []; const L = generate(seed), w = new World(new THREE.Scene(), L), bad = [], say = (what, e, o) => bad.push([what, e.x0, e.y0, e.z0, o].map((v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
  const hit = (a, b, m) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > m && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > m && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > m;
  const own = new Map(); for (const e of prims) if (e.owner && e.owner.id) (own.get(e.owner.id) || own.set(e.owner.id, []).get(e.owner.id)).push(e);
  // (a loose pipe lying askew on the floor fills only a sliver of its box, so those are left out; debris() keeps them off furniture)
  const askew = (e) => !e.owner && e.k === 'tube' && e.y1 - e.y0 < 0.12 && Math.min(e.x1 - e.x0, e.z1 - e.z0) > 0.25;
  const pipes = prims.filter((e) => e.x1 - e.x0 < 40 && !askew(e) && ((e.owner?.k === 'bigPipe' && e.k === 'tube') || (!e.owner && ['tube', 'box'].includes(e.k) && Math.max(e.x1 - e.x0, e.z1 - e.z0, e.y1 - e.y0) > 1 && ['pipe', 'rust', 'paint', 'paintRed'].includes(e.mat))));
  const seen = new Set(), once = (k) => !seen.has(k) && seen.add(k);
  for (const [n, es] of own) { const o = es[0].owner; if (o.k === 'bigPipe') continue; const r = o.area.room, y = o.area.y, top = o.area.level || (r.dbl && r.kind !== 'atrium') ? TOP : CEIL;
    const u = es.reduce((q, e) => ({ x0: Math.min(q.x0, e.x0), y0: Math.min(q.y0, e.y0), z0: Math.min(q.z0, e.z0), x1: Math.max(q.x1, e.x1), y1: Math.max(q.y1, e.y1), z1: Math.max(q.z1, e.z1) }));
    if (u.x0 < r.x0 + WT - 0.02 || u.x1 > r.x1 - WT + 0.02 || u.z0 < r.z0 + WT - 0.02 || u.z1 > r.z1 - WT + 0.02) say(o.k + ' in the wall', u);
    const wall = Math.min(u.x0 - r.x0, r.x1 - u.x1, u.z0 - r.z0, r.z1 - u.z1) < WT + 0.02; if (u.y0 > y + 0.03 && u.y1 < top - 0.03 && !(wall && u.y0 > y + 2)) // brackets on a wall will do say(o.k + ' stands and hangs on nothing', u, r.kind);
    if (u.y1 > top + 0.05) say(o.k + ' through the ceiling', u);
    // tubes that stop in mid air: an upright end or a sideways end that meets nothing
    for (const e of es) { if (Math.min(e.x1 - e.x0, 9) < 0.03 && e.y1 - e.y0 < 0.1) continue;
      for (const p of pipes) if (p.owner?.id !== n && hit(e, p, 0.05) && once(n + o.k + (p.owner?.k || 'pipes'))) say(o.k + ' inside ' + (p.owner?.k || 'wall pipes or duct'), e, p.mat + ' ' + p.y0.toFixed(2)); }
    for (const [m, fs] of own) if (m > n && fs[0].owner.k !== 'bigPipe') for (const e of es) for (const q of fs) if (hit(e, q, 0.04) && once(n + '/' + m)) say(o.k + ' inside ' + fs[0].owner.k, e); }
  for (const e of prims) if (e.owner?.k === 'lamp' && /^lampO|^lampR/.test(e.mat)) { const x = (e.x0 + e.x1) / 2, z = (e.z0 + e.z1) / 2; for (const p of prims) if (p.owner?.k !== 'lamp' && p.k !== 'torus' && p.mat !== 'dark' && hit(e, p, 0.02) && once('l' + x + z)) say('lamp inside ' + (p.owner?.k || p.k + ' ' + p.mat), e); for (const h of [...w.floorHoles.values(), ...w.ceilHoles.values()]) { const lv = w.ceilHoles.get([...w.ceilHoles].find(([, v]) => v === h)?.[0]) === h ? (h.area.level ? TOP : CEIL) : CEIL; if (Math.abs(e.y1 + 0.1 - lv) < 0.3 && x > h.x0 - 0.1 && x < h.x1 + 0.1 && z > h.z0 - 0.1 && z < h.z1 + 0.1) say('lamp hangs from a hole', e); } }
  const n = {}; for (const [, es] of own) n[es[0].owner.k] = (n[es[0].owner.k] || 0) + 1; return { bad, n };
};
buildMaterials(1); window.ready = true;`;
const js = (await build({ stdin: { contents: entry, resolveDir: process.cwd() }, bundle: true, write: false, format: 'iife', logLevel: 'error' })).outputFiles[0].text;
const b = await pw.chromium.launch(), p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.setContent('<body></body>'); await p.addScriptTag({ content: js }); await p.waitForFunction(() => window.ready);
const T = {}, N = {}, ex = {}; for (let s = +first; s < +first + +count; s++) { const r = await p.evaluate((s) => audit(s), s); for (const k in r.n) N[k] = (N[k] || 0) + r.n[k]; for (const q of r.bad) { T[q[0]] = (T[q[0]] || 0) + 1; (ex[q[0]] ||= []).push(s + ':' + q.slice(1).join(',')); } }
await b.close(); for (const [k, v] of Object.entries(T).sort((a, b) => b[1] - a[1])) console.log(String(v).padStart(5), k, list ? '  ' + ex[k].slice(0, 4).join(' | ') : ''); console.log('checked', JSON.stringify(N)); if (!Object.keys(T).length) console.log('placement ok'); else process.exitCode = 1;
