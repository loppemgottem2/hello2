// The chase pounding stops when the chase does, however bad your mental state is.
import { createRequire } from 'node:module'; const pw = createRequire(import.meta.url)('playwright');
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 200, height: 120 } }), bad = []; p.on('pageerror', (e) => bad.push(e.message)); await p.goto('file://' + new URL('../index.html', import.meta.url).pathname + '?lowres=1');
const r = await p.evaluate(async () => {
  window.__manual = true; const out = [];
  for (const [seed, mental] of [[1, 0], [1, 95], [4, 95]]) {
    await __dbg.begin(seed); const D = __dbg, g = D.g, E = g.ent, s = g.s, P = g.pl; let tv = 0; g.a.setTension = (v) => (tv = v); const sec = (k) => { for (let i = 0; i < k * 2; i++) { s.health = 100; s.v.mental = Math.max(mental, s.v.mental); E.outT = 1e9; D.step(30); } };
    sec(2); const calm = tv; E.state = 'hunt'; E.t = 0; E.next = 0; E.final = false; E.feet.p = null; E.pos.set(P.pos.x + 3, P.pos.y, P.pos.z); let top = 0, n = 0; while (E.state === 'hunt' && n++ < 60) { sec(0.5); if (E.state === 'hunt') top = Math.max(top, tv); } sec(3); const after = tv, st = E.state; sec(8); out.push({ calm, top, after, later: tv, st, strikes: g.strikes }); g.left = 100; sec(1); out.at(-1).end = tv;
  } return out; });
for (const q of r) { if (q.calm > 0.004) bad.push('pounds before it comes'); if (q.top < 0.4) bad.push('no pounding in the chase'); if (q.after > 0.01 || q.later > 0.01) bad.push('still pounding after'); if (Math.abs(q.end - 0.12) > 0.01) bad.push('last two minutes changed'); }
await b.close(); console.log(bad.length ? 'FAIL ' + bad.join('; ') : 'pound ok', JSON.stringify(r)); process.exit(bad.length ? 1 : 0);
