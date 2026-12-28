// "Killed by a booby trap": only for the can and the swinging pipe on a tripwire. node tools/test-booby.mjs
import { createRequire } from 'node:module'; const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright'); }
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 480, height: 270 } }); let bad = 0; p.on('pageerror', (e) => { bad++; console.log('FAIL page', e.message); }); await p.goto('file://' + process.cwd() + '/index.html?lowres=1');
const r = await p.evaluate(async () => {
  window.__manual = true; const D = __dbg, out = {}, T = performance.now(), want = { pipe: 'a booby trap', shrapnel: 'a booby trap', shotgun: 'a rigged shotgun' };
  for (let seed = 1; seed < 40 && Object.keys(out).length < 3 && performance.now() - T < 60000; seed++) {
    await D.begin(seed); const g = D.g, P = g.pl; g.ent.outT = 1e9; g.nextEvent = 1e9; if (g.worker) g.worker.dead = true;
    for (const h of g.w.hazards.filter((q) => q.type === 'trip' || q.kind in want)) { if (!(h.kind in want) || out[h.kind] || h.done) continue; const got = [], real = g.s.hurt; g.s.hurt = function (d, c) { got.push(c); return real.call(this, d, c); }; let head0 = g.hurts.d.head;
      const ax = h.axis === 'x'; P.pos.set(h.x, h.y, h.z); P.vel.set(0, 0, 0); P.fallTop = h.y; P.tumble = 0; g.s.health = 100; D.t.trip(h, g); if (h.kind === 'pipe') for (let i = 0; i < 400 && !got.length; i++) { const u = 0.5 * Math.sin(i / 25); P.pos.set(h.x + (ax ? u : 0), h.y, h.z + (ax ? 0 : u)); P.tumble = 0; g.s.health = 100; D.step(1); }
      g.s.hurt = real; if (got.length) out[h.kind] = { causes: [...new Set(got)], head: g.hurts.d.head > head0 }; g.s.dead = false; g.s.health = 100; }
  }
  // the words on the death screen
  const g = D.g; g.s.health = 5; g.s.dead = false; g.s.painless = 0; g.s.hurt(50, 'a booby trap'); return { out, want, cause: g.s.cause }; });
for (const k in r.want) if (!r.out[k]) { bad++; console.log('FAIL never hit by', k); } else if (!r.out[k].causes.includes(r.want[k]) || r.out[k].causes.includes('shrapnel')) { bad++; console.log('FAIL', k, JSON.stringify(r.out[k])); }
if (r.out.pipe && !r.out.pipe.head) { bad++; console.log('FAIL the pipe no longer hits your head'); } if (r.cause !== 'a booby trap') { bad++; console.log('FAIL cause', r.cause); }
await b.close(); console.log(bad ? 'failed' : 'booby ok', JSON.stringify(r.out)); process.exit(bad ? 1 : 0);
