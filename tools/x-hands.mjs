// Hands, the worker, throwing, the vest, waking up safe, falling ceiling pieces. node tools/test-hands.mjs [seed] [spawns]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright'); }
const seed = +(process.argv[2] || 1), N = +(process.argv[3] || 6);
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 320, height: 200 } }); let fails = 0;
p.on('pageerror', (e) => { fails++; console.log('PAGEERROR', e.stack?.slice(0, 600)); }); p.on('console', (m) => { if (m.type()==='warning'&&console.log(m.text().slice(0,200)),m.type() === 'error') { fails++; console.log('ERR', m.text().slice(0, 300)); } });
await p.goto('file://' + process.cwd() + '/index.html?lowres=1&worker'); await p.evaluate(() => { window.__manual = true; });
await p.evaluate((s) => window.__dbg.begin(s), seed);
const r = await p.evaluate(() => {
  const D = window.__dbg, g = D.g, w = g.w, out = [], ok = (n, c, x = '') => out.push([!!c, n, String(x)]); g.ent.outT = 1e9; g.nextEvent = 1e9; const heal = () => { g.s.health = 100; g.s.dead = false; g.s.bleed = 0; g.s.veins = 0; };
  ok('look speed starts full', D.input.sens === 2.5, D.input.sens);
  // locks
  const dr = g.L.doors.find((d) => d.door && !d.door.live); let n = 0; const lk = dr.door.lock; dr.door.lock = lk || { hp: 3 };
  ok('people hands start whole', !g.noHands);
  // bruise, bleed, break
  let hits = 0, at = {}; while (!g.handOf(-1).broken && hits < 400) { heal(); g.knuckles(0.8, 'punching a padlock'); hits++; const st = g.handOf(-1).st; if (st && !at[st]) at[st] = hits; }
  ok('hand bruises, bleeds, then breaks', at[1] < at[2] && at[2] < at[3] && g.handOf(-1).cost >= 60, JSON.stringify(at)); ok('other hand takes over', g.pl.body.main === 1 && g.pl.body.L.broken); D.step(30, 1 / 60);
  heal(); g.breakHand(1); ok('both gone', g.noHands); g.hitT = 0; g.hit(); ok('cannot punch', g.hitT === 0.5); for (const s of [-1, 1]) { Object.assign(g.handOf(s), { broken: false, st: 0, wear: 0, cost: 0 }); g.pl.body.arm(s).broken = false; g.pl.body.wound(s, 0); } g.pl.body.setMain(-1);
  // vest
  heal(); g.guns.struck(30, g.pl.pos.y + 1.2, false, 'worker'); const a = 100 - g.s.health; heal(); g.items.vest = 1; g.useItem?.('vest') ?? g.use?.('vest'); if (!g.vestOn) { g.vestOn = true; g.vestHp = 170; g.pl.body.wear(true); } heal(); g.guns.struck(30, g.pl.pos.y + 1.2, false, 'worker'); const c = 100 - g.s.health; ok('vest takes most of it', c < a * 0.4, `${a.toFixed(0)} -> ${c.toFixed(0)}`); heal(); g.guns.struck(30, g.pl.eyePos.y + 0.05, false, 'worker'); ok('not the head', 100 - g.s.health > 40); heal();
  // ceiling
  let fell = 0; for (const k of ['ice', 'slab', 'plate']) { heal(); g.pl.tumble = 0; if (!g.fallFrom(k, g.pl.pos.x, g.pl.pos.z, g.pl.pos.y)) continue; D.step(100, 1 / 60); if (g.s.health < 95) fell++; } ok('falling pieces hurt', fell === 3, fell); heal(); g.pl.tumble = 0;
  // throwing: scrap, then a spare thing
  g.items.scrap = 1; g.items.can = 1; const i0 = w.interactables.length; g.toss(); g.toss(); ok('throws both', g.thrown.length === 2, g.thrown.length); for(let q=0;q<200;q++){D.step(1,1/60);if(q%20==0)console.warn(q,g.thrown.map(t=>[t.item,t.m.position.toArray().map(v=>v.toFixed(2)),t.v.length().toFixed(1),t.n]).join(' | '),w.interactables.length-i0)} ok('they land and can be picked up', w.interactables.length === i0 + 2 && !g.thrown.length, w.interactables.length - i0);
  // worker
  const W = g.worker; if (W) { const P = g.pl; W.kind = 'rifle'; const hp0 = W.hp; g.items.wrench = 0; g.items.crowbar = 0; let swing = 0; for (let i = 0; i < 12 && !W.dead; i++) { heal(); P.pos.set(W.pos.x, W.pos.y, W.pos.z); const f = P.fwd; const spot = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => ({ x: W.pos.x + x * 1.1, z: W.pos.z + z * 1.1, dx: x, dz: z })).find((q) => { const c = { x: q.x, z: q.z }; w.resolve(c, 0.25, W.pos.y + 0.3, W.pos.y + 1.7); return Math.hypot(c.x - q.x, c.z - q.z) < 0.05; }); if (!spot) break; P.pos.set(spot.x, W.pos.y, spot.z); P.yaw = Math.atan2(spot.dx, spot.dz); P.pitch = 0; P.tumble = 0; P.held = 0; D.step(1, 1 / 60); P.pos.set(spot.x, W.pos.y, spot.z); if (g.smack()) swing++; D.step(6, 1 / 60); } ok('punches hurt the worker', swing > 1 && W.hp < hp0, `${swing} blows ${hp0}->${W.hp?.toFixed?.(0)}`); }
  return { out, i: g.fx?.n };
});
let bad = fails; for (const [c, n, x] of r.out) { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x); }
// waking up: nothing nasty within a step
const w0 = []; for (let i = 0; i < N; i++) w0.push(await p.evaluate(async (s) => { await window.__dbg.begin(s); const g = window.__dbg.g; g.ent.outT = 1e9; const c = g.clearance(g.start.x, g.start.z), h = g.s.health; window.__dbg.step(240, 1 / 60); return [s, +c.toFixed(2), +(h - g.s.health).toFixed(1)]; }, seed * 50 + i)); const ng = w0.filter((q) => q[1] < 0.45 || q[2] > 0); if (ng.length) bad++; console.log(ng.length ? 'FAIL' : 'ok  ', 'safe to wake up', JSON.stringify(ng.length ? ng : w0.map((q) => q[1])));
console.log(bad ? 'BAD ' + bad : 'all good'); await b.close(); process.exit(bad ? 1 : 0);
