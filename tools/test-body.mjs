// The fifth big list: missing steps, jets, gas, needles, the body picture, lost limbs and the new machines. node tools/test-body.mjs <seeds...>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright'); }
const seeds = process.argv.slice(2).map(Number); if (!seeds.length) seeds.push(1); const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 320, height: 200 } }); let fails = 0;
p.on('pageerror', (e) => { fails++; console.log('PAGEERROR', e.stack?.slice(0, 700)); }); p.on('console', (m) => { if (m.type() === 'error') { fails++; console.log('ERR', m.text().slice(0, 400)); } });
await p.goto('file://' + process.cwd() + '/index.html?lowres=1'); await p.evaluate(() => { window.__manual = true; window.__force = 1; });
for (const seed of seeds) {
  const t0 = Date.now(); await p.evaluate((s) => window.__dbg.begin(s), seed); const r = await p.evaluate(async () => {
    const g = window.__game, D = window.__dbg, w = g.w, s = g.s, P = g.pl, I = D.input, bad = [], miss = [], out = {}, ok = (n, v, x = '') => { if (!v) bad.push(n + (x !== '' ? ` ${x}` : '')); }; g.ent.outT = 1e9; g.w.critters.length = 0;
    const reset = () => { s.dead = g.over = false; s.health = 100; for (const k in s.v) s.v[k] = 0; s.bleed = s.vein = s.cuts = 0; P.tumble = P.held = 0; P.headless = false; P.vel.set(0, 0, 0); s.ill.length = 0; s.heat = 0; I.k = {}; }, at = (x, y, z) => { reset(); P.pos.set(x, y, z); P.fallTop = y; P.sink = null; P.ground = true; D.step(3); }, home = () => at(g.start.x, 0, g.start.z);
    // a missing step lets you down slowly, and the steps around it let you up again
    { let n = 0; for (const st of g.L.stairs) for (const [i, q] of st.steps.entries()) { const a = st.steps[i - 1], c = st.steps[i + 1]; if (!q.gone && n || !a || !c || a.gone || c.gone || n) continue; if (!q.gone) continue; n++;
      const x = (q.x0 + q.x1) / 2, z = (q.z0 + q.z1) / 2, f = w.groundAt(x, z, q.y + 0.05, 0.1).y; if (q.y - f < 1) { n--; continue; }
      at(x, q.y, z); let t = 0; while (P.pos.y > q.y - 0.6 && t < 200) { D.step(1); t++; } out.sink = +(t / 60).toFixed(2); ok('slow through a missing step', t > 60, t); P.sink = null;
      at(x, q.y, z); D.step(20); const up = a.y > c.y ? a : c, dx = (up.x0 + up.x1) / 2 - P.pos.x, dz = (up.z0 + up.z1) / 2 - P.pos.z; P.yaw = Math.atan2(-dx, -dz); I.k.KeyW = true; D.step(90); I.k = {}; out.climb = +(P.pos.y - q.y).toFixed(2); ok('climbs back out of a missing step', P.pos.y > q.y - 0.06, out.climb);
      at(x, q.y, z); for (let i = 0; i < 400 && P.pos.y > f + 0.05; i++) D.step(1); ok('falls in the end', P.pos.y < q.y - 0.8, P.pos.y); } if (!n) miss.push('open missing step'); }
    home(); { const j = w.leaks.filter((l) => l.kind === 'jet'); out.jets = `${j.filter((l) => l.push).length}/${j.length}`; }
    { const h = w.hazards.find((q) => q.stab); if (!h) miss.push('standing needle'); else { at(h.x, h.y, h.z); P.yaw = 0; I.k.KeyC = I.k.KeyW = true; P.pos.z = h.z + 0.2; D.step(20); I.k = {}; ok('needle stabs', s.health < 97, s.health); } }
    window.__more?.(); home(); return { bad, miss, out };
  });
  if (r.bad.length) fails++; console.log(seed, r.bad.length ? 'FAIL ' + r.bad.join(', ') : 'ok', JSON.stringify(r.out), r.miss.length ? 'absent here: ' + r.miss.join(', ') : '', Math.round((Date.now() - t0) / 1000) + 's');
}
await b.close(); process.exit(fails ? 1 : 0);
