// No voltage box, breaker panel, valve or gauge may stand inside anything else. node tools/test-inside.mjs [file] [first seed] [how many]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright'); }
const [file = 'index.html', first = 1, count = 10] = process.argv.slice(2), b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage(); let bad = 0; const T = {}, N = {}; p.on('pageerror', (e) => { bad++; console.log('ERR', e.message); });
await p.goto('file://' + (file[0] === '/' ? file : process.cwd() + '/' + file) + '?lowres=1');
for (let s = +first; s < +first + +count; s++) {
  const r = await p.evaluate(async (s) => {
    window.__manual = true; await __dbg.begin(s); const w = __dbg.g.w, out = [], n = {}, box = (k, x0, y0, z0, x1, y1, z1, o) => ({ k, x0: Math.min(x0, x1), y0, z0: Math.min(z0, z1), x1: Math.max(x0, x1), y1, z1: Math.max(z0, z1), o });
    const face = (k, p, out, half, up, dn, back, fwd, o) => { const tx = out.z, tz = -out.x; return box(k, p.x - Math.abs(tx) * half + Math.min(out.x * fwd, -out.x * back), p.y - dn, p.z - Math.abs(tz) * half + Math.min(out.z * fwd, -out.z * back), p.x + Math.abs(tx) * half + Math.max(out.x * fwd, -out.x * back), p.y + up, p.z + Math.abs(tz) * half + Math.max(out.z * fwd, -out.z * back), o); };
    const V = w.valves.map((v) => { const R = v.m.geometry.parameters?.radius || (v.m.geometry.computeBoundingBox(), v.m.geometry.boundingBox.max.x); return face('valve', v.p, v.out, R, R, R, 0.02, 0.03, v); }), G = w.gauges.map((v) => face('gauge', v.p, v.out, 0.09, 0.09, 0.09, 0.04, 0.01, v)), B = w.cols.filter((c) => c.volt).map((c) => box('box', c.x0, c.y0, c.z0, c.x1, c.y1, c.z1, c));
    const P = w.panel ? (() => { const q = w.panel, d = { x: (q.x - q.p.x) / 0.28, z: (q.z - q.p.z) / 0.28 }; return [face('panel', q.p, d, 0.52, 0.65, 0.65, 0.12, 0.1, q), face('panel door', { x: q.p.x + d.z * 0.76, y: q.p.y, z: q.p.z - d.x * 0.76 }, d, 0.36, 0.6, 0.6, 0, 0.42, q)]; })() : [];
    const things = [...V, ...G, ...B, ...P]; for (const t of things) n[t.k] = (n[t.k] || 0) + 1; const hit = (a, b, m) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > m && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > m && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > m;
    const others = w.cols.filter((c) => !c.wall && c.mat !== 'concrete' && !c.volt && !c.door && !c.dead), own = (t, c) => t.k !== 'box' && t.k !== 'panel' && c.r && Math.hypot((c.x0 + c.x1) / 2 - t.o.p.x, (c.z0 + c.z1) / 2 - t.o.p.z) < 0.17; // the pipe it sits on
    for (const [i, t] of things.entries()) { for (const q of things.slice(i + 1)) if (t.o !== q.o && hit(t, q, 0.01)) out.push(`${t.k} in ${q.k}`);
      for (const c of others) if (!own(t, c) && hit(t, c, 0.012)) { if (c.pipe) { // a round pipe: how near is its middle line to the nearest point of the thing
          const q = c.pipe, al = Math.abs(q.d.x) > 0.5, u = al ? 'z' : 'x', dx = Math.max(t[u + '0'] - q.p[u], 0, q.p[u] - t[u + '1']), dy = Math.max(t.y0 - q.p.y, 0, q.p.y - t.y1); if (Math.hypot(dx, dy) > q.r - 0.01) continue; }
        out.push(`${t.k} in ${c.pipe ? 'big pipe' : c.kind || c.mat}${c.r ? ' post' : ''}`); }
      if (t.k !== 'box') for (const c of w.runs) if (c.own !== t.o && !c.valve && Math.min(c.x1 - c.x0, c.z1 - c.z0) < 0.5 && hit(t, c, 0.012)) out.push(`${t.k} in small pipes`); }
    return { out, n };
  }, s); for (const q of r.out) { T[q] = (T[q] || 0) + 1; bad++; } for (const k in r.n) N[k] = (N[k] || 0) + r.n[k];
}
await b.close(); console.log(bad ? 'FAIL ' + JSON.stringify(T) : 'inside ok', 'looked at', JSON.stringify(N)); process.exit(bad ? 1 : 0);
