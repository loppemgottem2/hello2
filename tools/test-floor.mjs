// What is underfoot: ice only where there is ice, liquid that runs on through doorways, and the very rare toilet.
// node tools/test-floor.mjs <first seed> <count> [screenshot folder]
import { createRequire } from 'module';
const pw = createRequire('/opt/')('playwright'), [s0 = 1, n = 4, dir] = process.argv.slice(2);
const b = await pw.chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: dir ? 800 : 160, height: dir ? 450 : 90 } });
let bad = 0; p.on('pageerror', (e) => { bad = 1; console.log('ERR', e.message); });
await p.goto(`file://${process.cwd()}/index.html?lowres=1`); await p.waitForFunction(() => window.__dbg);
for (let s = +s0; s < +s0 + +n; s++) {
  const r = await p.evaluate(async (s) => {
    window.__manual = true; const D = __dbg; await D.begin(s); const g = D.g, w = g.w, L = w.L, o = { s, ice: 0, on: 0, off: 0, wrong: [], spill: [], cut: 0 }; g.ent.outT = 1e9;
    const inP = (l, x, z) => { let on = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const [a, b] = l[i], [c, d] = l[j]; if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) on = !on; } return on; };
    const ice = w.hazards.filter((h) => h.type === 'ice'), stand = (x, y, z) => { g.pl.pos.set(x, y, z); g.pl.vel.set(0, 0, 0); g.pl.tumble = 0; g.pl.held = 0; g.s.health = 100; for (let k = 0; k < 6 && !(k && g.pl.ground); k++) D.step(1); return g.pl.ground && Math.hypot(g.pl.pos.x - x, g.pl.pos.z - z) < 0.25 && Math.abs(g.pl.pos.y - y) < 0.12; };
    o.ice = ice.length; if (ice.length) for (const a of w.areas) if (Math.abs(a.y - ice[0].y) < 0.1) for (let i = 0; i < 12; i++) { const r = a.room, x = r.x0 + 0.5 + ((i % 4) / 3) * (r.x1 - r.x0 - 1), z = r.z0 + 0.5 + (((i / 4) | 0) / 2) * (r.z1 - r.z0 - 1); if (!stand(x, a.y + 0.02, z)) continue; const P = g.pl.pos, want = ice.some((h) => h.poly.some((l) => inP(l, P.x, P.z))); o[want ? 'on' : 'off']++; if (!!g.pl.ice !== want || (want && a.zone.is !== 'frozen')) o.wrong.push([a.kind, a.zone.is, +x.toFixed(1), +z.toFixed(1), g.pl.ice]); }
    for (const h of w.hazards) if (h.poly && h.type !== 'ice') for (const l of h.poly) { const xs = l.map((q) => q[0]), zs = l.map((q) => q[1]), c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2]; const d = L.doors.find((d) => Math.abs(d.level * 4.5 - h.y) < 0.1 && Math.hypot(d.px - c[0], d.pz - c[1]) < 1.6 && inP(l, d.px, d.pz)); if (d && l.length < 45) o.spill.push([h.liquid || h.type, d.px, d.pz, d.axis, h.y, Math.sign((d.axis === 'x' ? c[0] - d.px : c[1] - d.pz)), h.zone.is || '']); }
    o.toilet = w.toilet ? (w.toilet.bad ? 'broken' : 'works') : ''; if (w.toilet) { const m0 = g.s.v.mental = 40, T = w.toilet; T.use(); o.used = g.s.v.mental < m0; T.use(); }
    return o;
  }, s);
  if (r.wrong.length || (r.ice && !r.on) || (r.toilet && !r.used)) bad = 1; console.log(JSON.stringify(r));
  if (dir) for (const [i, q] of r.spill.slice(0, 2).entries()) { await p.evaluate(([, x, z, axis, y, sd]) => { const D = __dbg, g = D.g; const ax = axis === 'x', d = g.w.L.doors.find((d) => d.px === x && d.pz === z && Math.abs(d.level * 4.5 - y) < 0.1); if (d.door) { d.door.group && (d.door.group.visible = false); for (const k of ['g', 'mesh', 'leaf']) if (d.door[k]?.visible !== undefined) d.door[k].visible = false; } for (let i = 0; i < 20; i++) { g.pl.pos.set(x + (ax ? sd * 2.1 : 0.3), y + 0.02, z + (ax ? 0.3 : sd * 2.1)); g.pl.vel.set(0, 0, 0); g.pl.tumble = 0; g.pl.yaw = Math.atan2(ax ? sd : 0, ax ? 0 : sd); g.pl.pitch = -0.62; g.torchOn = true; g.s.health = 100; D.step(1); } D.post.u.black.value = 1; D.draw(); }, q); await p.screenshot({ path: `${dir}/spill_${r.s}_${i}.png` }); }
}
console.log(bad ? 'FAIL' : 'floor ok'); await b.close(); process.exit(bad);
