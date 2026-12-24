// Every meter says how much it rose, whatever made it rise, and the numbers add up to the real growth. node tools/test-gain.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright'); }
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1366, height: 768 } }); let fails = 0; p.on('pageerror', (e) => { fails++; console.log('ERR', e.message); });
await p.goto('file://' + process.cwd() + '/index.html?lowres=1'); const r = await p.evaluate(async () => {
  window.__manual = true; await __dbg.begin(1); const D = __dbg, g = D.g, s = g.s, H = g.hud, I = D.input, P = g.pl, out = {}, bad = []; g.ent.outT = 1e9; g.w.critters.length = 0; g.w.hazards.length = 0;
  const got = {}; for (const k in H.el) new MutationObserver(() => {}).observe(H.el[k].g, { childList: true }); const last = {}; const watch = () => { for (const k in H.el) { const e = H.el[k]; if (e.gt > (last[k] ?? 0) && e.g.textContent) got[k] = (got[k] || 0) + parseInt(e.g.textContent.slice(1), 10); last[k] = e.gt; } }, run = (n) => { for (let i = 0; i < n; i++) { D.step(1); watch(); s.dead = g.over = false; s.health = 100; } };
  // each meter pushed up with no cause given at all, the case that used to stay silent
  for (const k in H.el) { if (k === 'disease' || k === 'temperature') continue; for (const q in s.v) s.v[q] = 0; s.ill.length = 0; run(90); got[k] = 0; const a = s.v[k]; for (let i = 0; i < 100; i++) { s.raw(k, 0.2); run(1); } const up = s.v[k] - a; run(5); out[k] = `${got[k]} of ${up.toFixed(1)}`; if (up > 3 && (got[k] < 3 || got[k] > 21)) bad.push(`${k} ${out[k]}`); }
  for (const q in s.v) s.v[q] = 0; run(70); got.temperature = 0; for (let i = 0; i < 100; i++) { s.warm(0.3); run(1); } if (got.temperature < 5) bad.push('temperature ' + got.temperature);
  for (const q in s.v) s.v[q] = 0; run(70); got.disease = 0; s.catch('gut'); s.ill[0].t = 0; run(120); if (got.disease < 3) bad.push('disease ' + got.disease); s.ill.length = 0;
  // running, and simply being there for a while
  for (const q in s.v) s.v[q] = 0; run(70); got.energy = 0; let peak = 0; for (let i = 0; i < 240; i++) { I.k = { KeyW: true, ShiftLeft: true }; if (i % 40 === 0) P.pos.set(g.start.x, 0, g.start.z), (P.yaw += 2); run(1); peak = Math.max(peak, s.v.energy); } I.k = {}; out.running = `${got.energy} of ${peak.toFixed(1)}`; if (got.energy < peak * 0.7 || got.energy > peak * 1.3 + 2) bad.push('running ' + out.running);
  for (const q in s.v) s.v[q] = 0; run(5); got.hunger = got.thirst = 0; for (let i = 0; i < 1500; i++) { D.step(1, 1 / 20); watch(); s.dead = g.over = false; s.health = 100; } out.time = `hunger ${got.hunger} of ${s.v.hunger.toFixed(1)}, thirst ${got.thirst} of ${s.v.thirst.toFixed(1)}, mental ${got.mental} hygiene ${got.hygiene}`; if (got.hunger < 3 || got.thirst < 4) bad.push('time ' + out.time);
  // nothing pops while a meter falls
  for (const q in s.v) s.v[q] = 60; for (const k in H.el) H.el[k].from = 60; run(2); for (const k in got) got[k] = 0; s.v.breathe = 60; run(60); if (got.breathe) bad.push('falling ' + got.breathe);
  return { bad, out };
}); console.log(r.bad.length ? 'FAIL ' + r.bad.join(' | ') : 'gain ok', JSON.stringify(r.out, null, 1)); await b.close(); process.exit(fails || r.bad.length ? 1 : 0);
