// Tripwires seen from cover, the shotgun's line of fire, going over a railing, ripples. Args: seeds.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright'); }
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const one = async (seed) => {
  const p = await b.newPage({ viewport: { width: 320, height: 200 } }), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + process.cwd() + '/index.html?lowres=1'); await p.evaluate(() => { window.__manual = true; }); await p.waitForFunction(() => window.__dbg, null, { timeout: 60000 });
  await p.evaluate((s) => __dbg.begin(s), seed);
  const r = await p.evaluate(() => {
    const D = __dbg, g = D.g, w = g.w, pl = g.pl, s = g.s, bad = [], info = {}; g.ent.outT = 1e9; if (g.worker) g.worker.update = () => {}; const ok = (n, v, x = '') => { if (!v) bad.push(n + ' ' + x); };
    const put = (x, y, z, crouch) => { pl.pos.set(x, y, z); pl.vel.set(0, 0, 0); pl.tumble = 0; pl.crouch = !!crouch; pl.eye = crouch ? 0.95 : 1.64; s.health = 100; s.dead = g.over = false; };
    const fire = (h, x, z, crouch, n = 8) => { let hurt = 0, max = 0; for (let i = 0; i < n; i++) { put(x, h.y, z, crouch); h.done = false; const h0 = g.guns.hits; D.t.trip(h, g); if (g.guns.hits > h0) hurt++; max = Math.max(max, 100 - s.health); } put(x, h.y, z); return [hurt, Math.round(max)]; };
    for (const h of w.hazards.filter((q) => q.type === 'trip' && !q.done)) {
      const o = { v: h.axis === 'x' ? [0, 1] : [1, 0], u: h.axis === 'x' ? [1, 0] : [0, 1] };
      if (h.kind === 'shotgun') { const q = h.gun.position, dx = h.x - q.x, dz = h.z - q.z, l = Math.hypot(dx, dz); const front = fire(h, h.x, h.z), behind = fire(h, q.x - dx / l * 0.6, q.z - dz / l * 0.6), side = fire(h, h.x - dz / l * 1.6, h.z + dx / l * 1.6); info.gun = { front, behind, side }; ok('shotgun hits in front', front[0] === 8, front); ok('shotgun misses behind', !behind[0], behind); ok('shotgun misses beside', !side[0], side); }
      if (h.kind === 'shrapnel') { const near = fire(h, h.x, h.z), sides = []; for (const a of [1.4, -1.4]) for (const c of [0.5, -0.5]) sides.push(fire(h, h.x + o.v[0] * a + o.u[0] * c, h.z + o.v[1] * a + o.u[1] * c, true)); info.glass = { near, sides }; ok('glass can hit in the open', near[0] > 0, near); ok('glass can be hidden from', sides.some((v) => v[0] < 8), JSON.stringify(sides)); }
    }
    const R = w.cols ? w.cols.filter?.((c) => c.rail) : []; info.rails = R.length;
    { let went = 0; for (const c of R.slice(0, 40)) { const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2, alongX = c.x1 - c.x0 > c.z1 - c.z0; for (const sd of [1, -1]) { put(cx + (alongX ? 0 : sd * 0.4), 4.5, cz + (alongX ? sd * 0.4 : 0)); const y = pl.pos.y; pl.under = pl.swim = false; g.topple(c); if (pl.flip) { D.step(150); if (pl.pos.y < y - 2) went++; pl.flip = 0; } } if (went > 2) break; } info.over = went; if (R.length) ok('goes over the railing', went > 0); }
    { const z = [...w.zones.values()].find((q) => q.flood && !q.ice); if (z) { const a = w.areas.find((q) => q.zone === z), f = w.freeSpot(a, 0.3, { mark: false, allowReserved: true }); if (f) { put(f.x, a.y, f.z); const k = w.ripples.k; for (let i = 0; i < 90; i++) { D.input.fwd = 1; pl.walk = 1; D.step(1); } info.rip = w.ripples.k - k; ok('ripples', w.ripples.k !== k); } } }
    return { bad, info };
  });
  console.log(seed, r.bad.length || errs.length ? 'FAIL ' + [...r.bad, ...errs.slice(0, 2)].join(' | ') : 'ok', JSON.stringify(r.info)); await p.close(); return r.bad.length + errs.length;
};
const n = []; for (const s of process.argv.slice(2).map(Number)) n.push(await one(s)); await b.close(); process.exit(n.some(Boolean) ? 1 : 0);
