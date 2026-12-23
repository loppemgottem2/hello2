// Plays the real game headlessly: scripted checks of every goal and hazard, then a random-input soak.
// node tools/test-play.mjs [seed ...]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright'); }
const seeds = process.argv.slice(2).map(Number); if (!seeds.length) seeds.push(1);
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 320, height: 200 } });
let fails = 0; const t0 = Date.now();
p.on('pageerror', (e) => { fails++; console.log('PAGEERROR', e.stack?.slice(0, 600)); });
p.on('console', (m) => { if (m.type() === 'error') { fails++; console.log('ERR', m.text().slice(0, 400)); } });
await p.goto('file://' + process.cwd() + '/index.html?lowres=1');
await p.evaluate(() => { window.__manual = true; });
for (const seed of seeds) {
  await p.evaluate((s) => window.__dbg.begin(s), seed);
  const r = await p.evaluate(async (seed) => {
    const D = window.__dbg, out = [], I = D.input; let g = D.g; g.ent.outT = 1e9; // stays put; tools/test-world.mjs covers it going out to watch
    const ok = (n, c, x = '') => { if (!c) out.push(`${n} ${x}`); };
    const fresh = () => { const s = g.s; s.health = 100; s.dead = false; g.over = false; for (const k in s.v) s.v[k] = 0; s.floor = {}; s.ill = []; g.pl.tumble = 0; g.pl.held = 0; g.pl.vel.set(0, 0, 0); I.k = {}; I.active = true; g.left = 1700; };
    const put = (x, y, z, yaw = 0, pitch = 0) => { fresh(); const q = g.pl; q.pos.set(x, y, z); q.fallTop = y; q.ground = true; q.onLad = false; q.yaw = yaw; q.pitch = pitch; };
    const face = (x, y, z) => { const q = g.pl, e = q.eyePos; q.yaw = Math.atan2(-(x - e.x), -(z - e.z)); q.pitch = Math.atan2(y - e.y, Math.hypot(x - e.x, z - e.z)); };
    const w = g.w, L = g.L, A = L.atrium;
    const info = { spots: w.spots.length, reach: w.spots.filter((s) => w.canReach(s)).length, hide: w.hideout.type, haz: {} };
    for (const h of w.hazards) info.haz[h.type] = (info.haz[h.type] || 0) + 1;
    ok('spawn', g.pl.pos.y === 0 && w.groundAt(g.pl.pos.x, g.pl.pos.z, 0).y === 0);
    ok('handcuffs', w.interactables.filter((i) => i.item === 'handcuffs').length >= 1); ok('notes', w.interactables.filter((i) => i.item === 'note').length >= 4);
    ok('hideout reachable', w.canReach(w.hideout));
    // ladder and stairs both lead to the gallery
    const ld = w.ladders.find((l) => !l.sub); put(ld.x - ld.into.x * 0.3, 0, ld.z - ld.into.z * 0.3, Math.atan2(-ld.into.x, -ld.into.z)); I.k.KeyW = true; D.step(330); ok('ladder', g.pl.pos.y > 4.4, g.pl.pos.y.toFixed(2));
    const st = L.stairs[0].steps, sx = (s) => (s.x0 + s.x1) / 2, sz = (s) => (s.z0 + s.z1) / 2, dx = Math.sign(sx(st[9]) - sx(st[0])), dz = Math.sign(sz(st[9]) - sz(st[0])); const strong = w.weak.filter((k) => k.kind === 'step'); strong.forEach((k) => (k.strength = 1e9));
    put(sx(st[0]) - dx * 0.7, 0, sz(st[0]) - dz * 0.7, Math.atan2(-dx, -dz)); I.k.KeyW = true; for (let i = 0; i < 260; i++) { I.k.Space = st.some((s) => { const ahead = (sx(s) - g.pl.pos.x) * dx + (sz(s) - g.pl.pos.z) * dz; return s.gone && ahead > 0 && ahead < 0.42; }); D.step(1); } ok('stairs', g.pl.pos.y > 4.3, g.pl.pos.y.toFixed(2));
    // weak step gives way
    const wk = strong.find((k) => !k.broken); if (wk) { wk.strength = 0.4; const c = wk.cols[0]; put((c.x0 + c.x1) / 2, c.y1, (c.z0 + c.z1) / 2); D.step(120); ok('weak step breaks', wk.broken); }
    // fall damage
    put(A.cx + dx * 0 + Math.cos(A.ladder + 1.6) * 4, 4.6, A.cz + Math.sin(A.ladder + 1.6) * 4); g.pl.ground = false; D.step(100); ok('fall hurts', g.s.health < 80 && g.s.v.bones > 30, `${g.s.health.toFixed(0)} ${g.s.v.bones.toFixed(0)}`);
    // pool: swim, vault out, sink when deep, drown
    const P = L.pool, mx = (P.x0 + P.x1) / 2, mz = (P.z0 + P.z1) / 2; put(P.x0 + 1.2, 0, mz + 0.4, Math.PI / 2); D.step(120); ok('floats', g.pl.swim && g.pl.eyePos.y > -0.9, g.pl.eyePos.y.toFixed(2)); I.k.KeyW = true; I.k.Space = true; D.step(240); ok('climbs out', g.pl.pos.y > -0.1 && !g.pl.inPool, `${g.pl.pos.y.toFixed(2)}`);
    const sub = w.ladders.find((l) => l.sub); put(sub.x, -2, sub.z - 0.1, Math.PI); I.k.KeyW = true; D.step(300); ok('pool ladder', g.pl.pos.y > -0.1, g.pl.pos.y.toFixed(2));
    let deep = null; for (let i = 0; i < 40 && !deep; i++) { const x = P.x0 + 1 + (i * 0.37) % (P.x1 - P.x0 - 2), z = P.z0 + 1 + (i * 0.71) % (P.z1 - P.z0 - 2), q = { x, z }; w.resolve(q, 0.3, -11, 0); if (Math.hypot(q.x - x, q.z - z) < 0.01) deep = q; } if (deep) { put(deep.x, -11, deep.z); g.s.v.energy = 70; const y = g.pl.pos.y; I.k.Space = true; D.step(120); ok('deep water drags', g.pl.pos.y < y + 0.6, (g.pl.pos.y - y).toFixed(2)); D.step(30 * 45, 1 / 30); ok('drowns', g.s.dead && /drown/.test(g.s.cause), g.s.cause); }
    // hazards do what they say
    const hz = { glass: 'health', nails: 'health', acid: 'chemical', bear: 'bones', mouse: 'health', needle: 'infection', live: 'energy', radiation: 'radiation', toxic: 'poison', asbestos: 'breathe', sewage: 'infection', puddle: 'conductivity' };
    for (const t in hz) { /* a puddle can reach under furniture: stand in one whose middle is free */ const free = (q) => { const c = { x: q.x, z: q.z }; w.resolve(c, 0.24, q.y + 0.1, q.y + 1.7); return Math.hypot(c.x - q.x, c.z - q.z) < 0.05; }, all = w.hazards.filter((q) => q.type === t), h = all.find(free) || all[0]; if (!h) continue; put(h.x + 0.02, h.y, h.z); g.airBad = 0; I.k.KeyW = true; for (let i = 0; i < 260; i++) { if (i % 8 === 0) { g.pl.pos.x = h.x + 0.02; g.pl.pos.z = h.z; g.pl.pos.y = h.y; g.pl.held = 0; g.pl.tumble = 0; } D.step(1); if (g.s.health < 40) g.s.health = 100, info.reset = 1; } ok('hazard ' + t, info.reset || (hz[t] === 'health' ? g.s.health < 99.5 : g.s.v[hz[t]] > 0.4)); info.reset = 0; }
    { const h = w.hazards.find((q) => q.type === 'trip' && !q.done); if (h) { const ax = h.axis === 'x'; put(h.x - (ax ? 0.9 : 0), h.y, h.z - (ax ? 0 : 0.9), ax ? -Math.PI / 2 : Math.PI); I.k.KeyW = true; D.step(90); ok('tripwire', h.done); } }
    { const calm = (q) => ![...w.leaks, ...w.hazards].some((h) => { const P = h.p || h.pos || h; return Math.hypot(P.x - q.px, P.z - q.pz) < 3; }), d = [...L.doors].sort((a, b) => calm(b) - calm(a)).find((q) => q.door && !q.door.open && !q.door.live && !q.door.boards && !q.door.lock && !q.door.drown && !q.door.secretly && !q.secret); if (d) { const ax = d.axis === 'x', y = d.level * 4.5; put(d.px - (ax ? 1.1 : 0), y, d.pz - (ax ? 0 : 1.1)); D.step(3); face(d.px, y + 1.2, d.pz); D.step(2); for (let i = 0; i <= 2 && !d.door.open; i++) { I.k.KeyE = true; D.step(4); I.k.KeyE = false; D.step(4); } D.step(80); ok('door opens', d.door.open); if (d.door.open) { g.pl.pitch = 0; I.k.KeyW = true; for (let i = 0; i < 70; i++) { D.step(1); if (ax) g.pl.pos.z = d.pz; else g.pl.pos.x = d.px; } /* a jet by the door may shove you aside: this is about the doorway */ const q = ax ? g.pl.pos.x - d.px : g.pl.pos.z - d.pz; ok('walk through door', q > 0.2 || g.pl.held > 0 || g.pl.slow < 1, q.toFixed(2)); } } }
    { const o = w.interactables.find((i) => i.item === 'rat'); if (o) { put(o.pos.x + 0.6, o.area.y, o.pos.z); g.s.v.hunger = 60; o.use(); ok('eat rat', g.s.v.hunger < 40); } g.s.v.thirst = 60; g.poolDrink?.use(); }
    // scratching keeps to the clock
    { put(g.start.x, 0, g.start.z); const n0 = g.scratched || 0; g.left = 1800 - g.nextScratch + 0.5; g.nextEvent = 1e9; D.step(60); ok('scratch', (g.scratched || 0) === n0 + 1); }
    // flood the real collision map on foot: every room, loot item and hiding place must be in reach
    { const doors = L.doors.filter((d) => d.door), was = doors.map((d) => d.door.c.on); doors.forEach((d) => (d.door.c.on = false)); const boards = doors.map((d) => d.door.boards).filter(Boolean); boards.forEach((b) => (b.c.on = false)); const G0 = 0.25, key = (i, j, l) => (l * 200 + i) * 200 + j, seen = new Set(), pts = [], sp = L.rooms[L.spawn], start = [[g.start.x, g.start.z, 0], [ld.x + ld.into.x * 0.9, ld.z + ld.into.z * 0.9, 1]], qd = [];
      for (const [x, z, l] of start) { const i = Math.round(x / G0), j = Math.round(z / G0); for (let u = -2; u < 3; u++) for (let v = -2; v < 3; v++) { seen.add(key(i + u, j + v, l)); qd.push([i + u, j + v, l]); } }
      while (qd.length) { const [i, j, l] = qd.pop(), x = i * G0, z = j * G0, y = l * 4.5, q0 = { x, z }; if (x < 0 || z < 0 || x > 48 || z > 48 || ((q) => Math.abs(q.y - y) > 0.1 && !q.c?.sill)(w.groundAt(x, z, y + 0.05))) continue; w.resolve(q0, 0.27, y + 0.46, y + 1.7); if (Math.hypot(q0.x - x, q0.z - z) > 0.12) continue; pts.push([x, y, z]); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(i + u, j + v, l); if (!seen.has(k)) { seen.add(k); qd.push([i + u, j + v, l]); } } }
      doors.forEach((d, i) => (d.door.c.on = was[i])); boards.forEach((b) => (b.c.on = !b.gone)); const got = new Set(pts.map(([x, y, z]) => w.zoneAt(x, y + 0.5, z).key)); const miss = [...w.zones.values()].filter((z) => !got.has(z.key)).map((z) => z.kind + z.level); ok('rooms on foot', !miss.length, miss.join()); info.walk = got.size + '/' + w.zones.size;
      const far = (p, y, r) => !pts.some(([a, b, c]) => Math.abs(b - y) < 1 && Math.hypot(a - p.x, c - p.z) < r); const lost = w.interactables.filter((i) => i.item && i.area && far(i.pos, i.area.y, 1.6)).map((i) => i.item); info.lost = lost.length; ok('handcuffs on foot', !lost.includes('handcuffs')); ok('loot on foot', lost.length < 3, lost.join()); const hid = w.spots.filter((q) => q.type !== 'drain' && w.canReach(q) && far(q.pos, q.area.y, 2.2)); ok('hideouts on foot', !hid.length, hid.map((q) => q.type).join()); }
    // random soak through every room
    let nan = 0, out2 = 0, q = seed; const rf = () => ((q = (q * 16807) % 2147483647) / 2147483647), rooms = new Set();
    for (const a of w.areas) { const f = w.freeSpot(a, 0.35, { mark: false, allowReserved: true }); if (!f) continue; put(f.x, a.y, f.z, rf() * 6); for (let i = 0; i < 34; i++) { if (i % 8 === 0) { I.k = { KeyW: rf() < 0.92 }; for (const k of ['KeyA', 'KeyD', 'ShiftLeft', 'Space', 'KeyC', 'KeyE', 'KeyR']) I.k[k] = rf() < 0.16; I.lookX = rf() * 2 - 1; } if (rf() < 0.12) g.hit(); g.s.health = 100; g.left = 1500; if (g.ent.state !== 'hidden') g.ent.hide(g.w.hideout); D.step(5, 1 / 30); const o = g.pl.pos; if (!isFinite(o.x + o.y + o.z)) nan++; if (o.y < -27 || o.x < 0 || o.z < 0 || o.x > 48 || o.z > 48) { out2++; info.outAt = [a.kind + a.level, a.zone.is || '', ...o.toArray().map((v) => v.toFixed(1)), g.s.cause || ''].join(' '); break; } if (g.zone) rooms.add(g.zone.key); } } ok('no NaN', !nan); ok('stays inside', !out2, out2); info.rooms = rooms.size;
    // win: see it, drive it out, cuff it
    { const e = g.ent; if (e.state !== 'hidden') e.hide(w.hideout); g.done = g.won = false; g.items.handcuffs = 1; const s = e.spot; put(s.pos.x + s.face.x * 1.6 + (Math.abs(s.face.y) > 0.8 ? 0.9 : 0), s.type === 'drain' ? s.pos.y - 1.3 : s.area.y, s.pos.z + s.face.z * 1.6); s.seen = true; for (let i = 0; i < 2; i++) g.hitSpot(s, true); ok('emerges', e.state === 'emerge'); for (let i = 0; i < 900 && !g.won; i++) { g.s.health = 100; g.pl.held = g.pl.tumble = 0; const d = Math.hypot(e.pos.x - g.pl.pos.x, e.pos.z - g.pl.pos.z); if (e.state === 'flee' || e.state === 'hidden') break; face(e.pos.x, e.pos.y + 1.2, e.pos.z); I.k.KeyE = d < 2.4; D.step(1); } ok('cuffed', g.won, e.state); D.step(200); ok('vanishes', g.done); }
    // losing: the clock runs out
    { const at = w.areas.filter((a) => a.zone.is !== 'drowned' && a.zone.is !== 'secret').map((a) => [w.freeSpot(a, 0.3, { mark: false, allowReserved: true }), a]).filter((q) => q[0]); let slow = 0; at.push([g.start, w.areas.find((a) => a.y === 0)]);
      for (const [f, a] of at) { const e = g.ent; g.done = g.won = false; e.hide(w.hideout); e.final = false; g.items.handcuffs = 0; put(f.x, a.y, f.z); g.left = 0.05; let i = 0, hp = 100; for (; i < 600 && !(g.s.dead && g.s.cause === 'the thing'); i++) { if (g.s.dead) { g.s.dead = g.over = false; g.s.health = Math.max(hp, 50); } hp = g.s.health; D.step(1, 1 / 30); } slow = Math.max(slow, i / 30); ok('time out kills in ' + a.kind + a.level, i < 600, `${e.state} ${e.pos.distanceTo(g.pl.pos).toFixed(1)} me ${g.pl.pos.toArray().map((v) => v.toFixed(1))} it ${e.pos.toArray().map((v) => v.toFixed(1))} path ${e.feet.p?.length}/${e.feet.p?.full} next ${e.next?.toFixed(1)} ${a.zone.is || ''}`); } info.kill = slow.toFixed(0) + 's'; }
    return { out, info };
  }, seed);
  fails += r.out.length; delete r.info.haz; delete r.info.reset; console.log(seed, r.out.length ? 'FAIL ' + r.out.join(' | ') : 'ok', JSON.stringify(r.info), ((Date.now() - t0) / 1000).toFixed(0) + 's');
}
await b.close(); process.exit(fails ? 1 : 0);
