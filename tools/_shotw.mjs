// Dev helper: node tools/shot.mjs <seed> <script.js> - runs a script against the live game in headless Chromium.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright'); }
const [seed, file] = process.argv.slice(2);
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
let bad = 0; p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|ReadPixels|AudioContext/.test(m.text())) { bad++; if (bad < 12) console.log(m.type(), m.text().slice(0, 1500)); } }); p.on('pageerror', (e) => { bad++; console.log('PAGEERROR', e.stack?.slice(0, 900)); });
await p.goto('file://' + process.cwd() + '/index.html?worker=1&seed=' + seed);
const start = async () => { await p.evaluate(() => { window.__manual = true; }); const t = Date.now(); await p.evaluate((s) => window.__dbg.begin(s), +seed); console.log('load ms', Date.now() - t); };
const shot = async (n) => { await p.evaluate(() => window.__dbg.draw()); await p.evaluate(() => { const c = window.__dbg.renderer.getContext(); c.finish(); }); await p.screenshot({ timeout: 90000, path: `shots/${n}.png` }); };
const ev = (f, a) => p.evaluate(f, a);
await new Function('p', 'start', 'shot', 'ev', 'console', `return (async()=>{${readFileSync(file, 'utf8')}})()`)(p, start, shot, ev, console);
await b.close(); console.log('problems', bad);
