// Cuffing it: you must hold use until the bar is full, and it goes on attacking all the while.
import { createRequire } from 'node:module'; const pw = createRequire(import.meta.url)('playwright');
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 640, height: 360 } }), bad = []; p.on('pageerror', (e) => bad.push(e.message)); await p.goto('file://' + new URL('../index.html', import.meta.url).pathname + '?lowres=1');
const r = await p.evaluate(async () => {
  window.__manual = true; const D = __dbg, out = [], bad = [], ok = (n, c, x) => { if (!c) bad.push(n + ' ' + JSON.stringify(x ?? '')); }, bar = () => parseFloat(document.getElementById('pring').style.width) || 0;
  for (const seed of [1, 4, 9]) for (const how of ['hold', 'tap', 'none', 'letgo', 'plain']) {
    await D.begin(seed); const g = D.g, E = g.ent, s = g.s, P = g.pl, K = D.input.k; if (g.worker) g.worker.dead = true; g.w.critters.length = g.w.hazards.length = g.w.leaks.length = 0; D.step(20); g.items.handcuffs = 1; g.strikes = 0; g.concuss = () => {};
    E.state = 'hunt'; E.t = 0; E.next = 0.7; E.final = false; E.feet.p = null; const a = P.yaw; E.pos.set(P.pos.x - Math.sin(a) * 1.6, P.pos.y, P.pos.z - Math.cos(a) * 1.6);
    const at0 = E.pos.clone(); let moved = 0, hits = 0, lost = 0, t = 0, on = 0, back = 0, top = 0, hp = 100, still = 0, run = 0, was = E.pos.clone(); s.health = 100;
    for (; t < 60 * 14 && !g.won && E.state === 'hunt'; t++) {
      const x = E.pos.x - P.pos.x, z = E.pos.z - P.pos.z; P.yaw = Math.atan2(-x, -z); P.pitch = -0.25; K.KeyE = how === 'hold' || how === 'plain' && false || (how === 'letgo' && t < 120) || (how === 'tap' && t % 30 < 4);
      if (how !== 'hold') { if (how !== 'plain') g.strikes = 0; } const n = g.strikes, h = s.health; D.step(1); if (g.strikes !== n || s.health < h - 10) { hits++; lost += h - s.health; } if (how !== 'hold') { s.health = 100; s.bleed = 0; }
      if (g.cuffing) { on++; still = E.pos.distanceTo(was) < 1e-6 ? still + 1 : 0; run = Math.max(run, still); } was.copy(E.pos); moved = Math.max(moved, E.pos.distanceTo(at0)); const v = bar(); top = Math.max(top, v); if (how === 'letgo' && t === 118) back = v;
    }
    K.KeyE = false; const q = { seed, how, won: !!g.won, secs: +(t / 60).toFixed(1), held: +(on / 60).toFixed(1), hits, hp: Math.round(s.health), top: Math.round(top), end: Math.round(bar()), state: E.state, run: +(run / 60).toFixed(1) }; out.push(q);
    if (how === 'hold') { ok('holding wins', q.won, q); ok('it takes 4 s', q.held >= 3.9 && q.held < 4.2, q); ok('it hits while you do it', hits >= 1, q); ok('you can live through it', q.hp > 0 && !s.dead, q); ok('cuffs used', !g.items.handcuffs, q); }
    if (how === 'tap' || how === 'none' || how === 'letgo') { ok('no win without holding', !q.won, q); ok('it goes on hitting', hits >= 2, q); } if (how === 'letgo') ok('the bar runs back', back > 20 && q.end === 0, { back, q }); if (how === 'plain') ok('gives up after 4', q.state === 'flee' && hits === 4, q);
  } return { out, bad }; });
bad.push(...r.bad); await b.close(); for (const q of r.out) console.log(JSON.stringify(q)); console.log(bad.length ? 'FAIL ' + bad.join('\n') : 'cuff ok'); process.exit(bad.length ? 1 : 0);
