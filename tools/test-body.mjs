// The fifth big list: missing steps, jets, gas, needles, the body picture, lost limbs and the new machines. node tools/test-body.mjs <seeds...>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright'); }
const seeds = process.argv.slice(2).map(Number); if (!seeds.length) seeds.push(1); const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 320, height: 200 } }); let fails = 0;
p.on('pageerror', (e) => { fails++; console.log('PAGEERROR', e.stack?.slice(0, 700)); }); p.on('console', (m) => { if (m.type() === 'error') { fails++; console.log('ERR', m.text().slice(0, 400)); } });
await p.goto('file://' + process.cwd() + '/index.html?lowres=1'); await p.evaluate(() => { window.__manual = true; window.__force = 1; });
for (const seed of seeds) {
  const t0 = Date.now(); await p.evaluate((s) => window.__dbg.begin(s), seed); const r = await p.evaluate(async () => {
    const g = window.__game, D = window.__dbg, w = g.w, s = g.s, P = g.pl, I = D.input, bad = [], miss = [], out = {}, ok = (n, v, x = '') => { if (!v) bad.push(n + (x !== '' ? ` ${x}` : '')); }; g.ent.outT = 1e9; g.w.critters.length = 0;
    const reset = () => { s.dead = g.over = false; s.health = 100; for (const k in s.v) s.v[k] = 0; s.bleed = s.vein = s.cuts = 0; P.tumble = P.held = 0; P.headless = false; P.vel.set(0, 0, 0); s.ill.length = 0; s.heat = 0; I.k = {}; }, at = (x, y, z) => { reset(); P.pos.set(x, y, z); P.fallTop = y; P.sink = null; P.ground = true; P.eye = 1.64; D.step(3); }, home = () => at(g.start.x, 0, g.start.z);
    // a missing step lets you down slowly, and the steps around it let you up again
    { let n = 0; for (const st of g.L.stairs) for (const [i, q] of st.steps.entries()) { const a = st.steps[i - 1], c = st.steps[i + 1]; if (!q.gone && n || !a || !c || a.gone || c.gone || n) continue; if (!q.gone) continue; n++;
      const x = (q.x0 + q.x1) / 2, z = (q.z0 + q.z1) / 2, f = w.groundAt(x, z, q.y + 0.05, 0.1).y; if (q.y - f < 1) { n--; continue; }
      at(x, q.y, z); let t = 0; while (P.pos.y > q.y - 0.6 && t < 200) { D.step(1); t++; } out.sink = +(t / 60).toFixed(2); ok('slow through a missing step', t > 60, t); P.sink = null;
      at(x, q.y, z); D.step(20); const up = a.y > c.y ? a : c, dx = (up.x0 + up.x1) / 2 - P.pos.x, dz = (up.z0 + up.z1) / 2 - P.pos.z; P.yaw = Math.atan2(-dx, -dz); I.k.KeyW = true; D.step(90); I.k = {}; out.climb = +(P.pos.y - q.y).toFixed(2); ok('climbs back out of a missing step', P.pos.y > q.y - 0.06, out.climb);
      at(x, q.y, z); for (let i = 0; i < 400 && P.pos.y > f + 0.05; i++) D.step(1); ok('falls in the end', P.pos.y < q.y - 0.8, P.pos.y); } if (!n) miss.push('open missing step'); }
    home(); { const j = w.leaks.filter((l) => l.kind === 'jet'); out.jets = `${j.filter((l) => l.push).length}/${j.length}`; }
    { const h = w.hazards.find((q) => q.stab); if (!h) miss.push('standing needle'); else { at(h.x, h.y, h.z); P.yaw = 0; I.k.KeyC = I.k.KeyW = true; P.pos.z = h.z + 0.2; D.step(20); I.k = {}; ok('needle stabs', s.health < 97, s.health); } }
    // wounds land where they were made
    home(); D.step(40); const X = (r) => ({ x: P.pos.x + r * Math.cos(P.yaw), z: P.pos.z - r * Math.sin(P.yaw) }), hit = (h, r) => { for (const k in g.hurts.d) g.hurts.d[k] = 0; g.guns.struck(5, P.pos.y + h, false, 'trap', X(r)); return Object.entries(g.hurts.d).filter(([, v]) => v > 0).map(([k]) => k).join(); };
    for (const [h, r, w2] of [[1.62, 0, 'head'], [1.25, 0.03, 'chest'], [0.95, 0, 'belly'], [1.1, -0.23, 'armL'], [1.1, 0.23, 'armR'], [0.4, -0.1, 'legL'], [0.4, 0.1, 'legR']]) { reset(); const q = hit(h, r); ok('hit on ' + w2, q === w2, q); } ok('marks kept', g.hurts.marks.filter((m) => m.k === 'hole').length >= 7); ok('marks on the body', P.body.marks.length >= 6);
    // a concussion comes and goes
    reset(); g.conc = 0; g.concuss(0.7); const c0 = g.conc; D.step(30); ok('concussion', c0 > 20 && g.concK > 0.3, g.concK); g.conc = 0.01; D.step(2); ok('concussion ends', g.conc <= 0 && !g.concK); g.queasy = null;
    // speed over open floor, whatever legs there are
    const run = () => { home(); P.torchHeld = true; let best = 0; for (let k = 0; k < 4 && best < 0.4; k++) { P.pos.set(g.start.x, 0, g.start.z); P.yaw = k * 1.57; I.k = { KeyW: true, ShiftLeft: true }; for (let i = 0; i < 45; i++) { D.step(1); g.conc = 0; P.tumble = 0; if (P.ground) best = Math.max(best, Math.hypot(P.vel.x, P.vel.z)); } I.k = {}; } return best; }; const v0 = run();
    reset(); s.painless = 0; ok('leg comes off', g.loseLimb('legL', 'a test')); ok('alive without a leg', !s.dead && s.health >= 6 && s.health < 100, s.health); ok('it bleeds', s.vein > 1); ok('disabled text', !document.getElementById('big').hidden && /now disabled/.test(document.getElementById('big').textContent)); D.step(200); ok('leg hidden', !P.body.legs[0].shoe.visible); const v1 = run(); ok('hops', v1 < v0 * 0.5 && v1 > 0.4, `${v0} ${v1}`);
    g.items.fakeleg = 1; g.useItem('fakeleg'); ok('false leg on', g.fake.legL && P.body.legs[0].shoe.visible); const v2 = run(); g.fake.legL = 0.9999; home(); P.moving = true; g.learn('legL', 0.01); const v3 = run(); ok('false leg slow, then fast', v2 < v3 * 0.8 && P.gait > 1.05, `${v2} ${v3}`); out.speed = [v0, v1, v2, v3].map((v) => +v.toFixed(1)).join(' ');
    home(); g.loseLimb('armL', 'a test'); D.step(100); ok('other hand takes over', P.body.main === 1 && !g.noHands); s.health = 100; s.dead = false; g.loseLimb('armR', 'a test'); D.step(100); ok('no hands left', g.noHands); g.items.fakearm = 1; g.useItem('fakearm'); ok('false arm works', !g.noHands && g.deft < 0.5, g.deft); g.fake.armL = 1; ok('then quicker', g.deft > 1.2); g.fake.armR = g.fake.armL; g.handOf(1).broken = false; g.handOf(1).fake = true;
    home(); g.loseLimb('legR', 'a test'); g.loseLimb('legL', 'a test'); delete g.fake.legL; g.lost.legL = true; s.health = 100; D.step(60); P.tumble = 0; D.step(20); ok('crawls with no legs', P.prone);
    // the rigged shotgun points somewhere, and that is what it hits
    g.lost = {}; g.fake = {}; g.code(); g.hands = null; P.body.L.broken = P.body.R.broken = false; for (const h of w.hazards.filter((q) => q.kind === 'shotgun')) { out.aim = h.aim; const d = g.L.doors[0]; g.vestOn = false; for (const k in g.hurts.d) g.hurts.d[k] = 0; h.done = h.quietly = false; reset(); P.eye = 1.64; P.pos.set(h.x, h.y, h.z); P.fallTop = h.y; P.ground = true; I.cTog = false; P.crouch = P.prone = false; P.eyePos.set(h.x, h.y + 1.64, h.z); D.t.trip(h, g); const H = g.hurts.d, want = { face: H.head, legs: H.legL + H.legR, belly: H.belly + H.chest }[h.aim]; ok('shotgun hits the ' + h.aim, want > 0, JSON.stringify(H)); break; }
    if (!out.aim) miss.push('rigged shotgun');
    // blasts: hard, and once in a while a limb
    home(); g.lost = {}; g.code(); { let n = 0; const f = g.loseLimb; g.loseLimb = () => n++; for (let i = 0; i < 4000; i++) g.blownOff(1); g.loseLimb = f; out.off = n / 4000; ok('limb chance', n > 200 && n < 400, n); } reset(); g.lost = { x: 1 }; { const f = g.blownOff; g.blownOff = () => {}; g.boom({ x: P.pos.x + 1.5, y: 0.6, z: P.pos.z }, 1); g.blownOff = f; } out.boom = Math.round(100 - s.health); ok('blast hurts', s.health < 45, s.health); g.lost = {};
    reset(); g.over = false; D.step(5); g.loseLimb('chest', 'a test'); ok('torso', g.lost.chest && !P.body.legs[0].shoe.visible); await new Promise((r) => setTimeout(r, 900)); ok('torso kills', s.dead);
    return { bad, miss, out };
  });
  if (r.bad.length) fails++; console.log(seed, r.bad.length ? 'FAIL ' + r.bad.join(', ') : 'ok', JSON.stringify(r.out), r.miss.length ? 'absent here: ' + r.miss.join(', ') : '', Math.round((Date.now() - t0) / 1000) + 's');
}
await b.close(); process.exit(fails ? 1 : 0);
