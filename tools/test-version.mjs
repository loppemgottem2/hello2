// The version buttons in settings: newest -> 1.0.0 -> newest, playing each one. node tools/test-version.mjs [url]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright'); }
const srv = createServer((q, r) => { try { let f = decodeURI(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; const d = readFileSync(process.cwd() + f.replace('/hello2', '')); r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'image/jpeg' }); r.end(d); } catch { r.writeHead(404); r.end(); } }).listen(0, '127.0.0.1'); await new Promise((r) => srv.once('listening', r));
const url = process.argv[2] || `http://127.0.0.1:${srv.address().port}/hello2/`, b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let bad = 0; const ok = (n, v) => { if (!v) { bad++; console.log('FAIL', n); } };
const run = async (name, o) => {
  const c = await b.newContext(o), p = await c.newPage(); p.on('pageerror', (e) => { bad++; console.log('PAGEERROR', name, e.message); }); await p.goto(url + '?lowres=1');
  const play = async (v, inside) => {
    await p.waitForFunction(() => window.__dbg && !document.getElementById('start').closest('section').hidden, null, { timeout: 30000 }); ok(`${name} ${v}: start screen has only the name and Play`, (await p.locator('#menu').innerText()).trim().split(/\s*\n\s*/).join('|').toLowerCase() === 'rid the thing|play');
    await p.evaluate(() => { window.__manual = true; return window.__dbg.begin(9); }); ok(`${name} ${v}: right game`, (await p.locator('#mp').count() === 1) === inside); await p.evaluate(() => { window.__dbg.step(20); });
    await p.evaluate(() => { if (window.__dbg.pause) window.__dbg.pause(); else { document.getElementById('bPause').click(); } }); if (await p.locator('#pause').isHidden()) { await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
    ok(`${name} ${v}: settings open`, await p.locator('#pause').isVisible()); const B = p.locator('#ver'), q = p.locator('#vers'); ok(`${name} ${v}: button names the version`, (await B.innerText()).trim() === 'Version: ' + v); ok(`${name} ${v}: closed at first`, await q.isHidden()); await B.click(); ok(`${name} ${v}: opens`, await q.isVisible()); await B.click(); ok(`${name} ${v}: closes`, await q.isHidden()); await B.click(); await q.scrollIntoViewIfNeeded(); const bx = await q.boundingBox(); ok(`${name} ${v}: fits`, bx.x >= 0 && bx.x + bx.width <= p.viewportSize().width); await p.screenshot({ path: `shots/ver_${name}_${v}.png`, timeout: 60000 });
  };
  await play('1.1.0', true); await p.locator('#vers button').click(); await p.waitForURL(/versions\/1\.0\.0\.html/); await play('1.0.0', false); await p.locator('#vers button').click(); await p.waitForURL(/\/index\.html$/); await play('1.1.0', true); await c.close();
};
await Promise.all([run('desk', { viewport: { width: 960, height: 540 } }), run('phone', { viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true })]);
await b.close(); srv.close(); console.log(bad ? `${bad} failed` : 'versions ok'); process.exit(bad ? 1 : 0);
