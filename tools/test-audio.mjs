// Clicks through the real game and measures the sound that comes out.
// node tools/test-audio.mjs [seed] [play|return]   (one half only; both by default)
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright'); }
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 400 } }); let fails = 0; const part = process.argv[3];
const ok = (n, c, x) => { if (!c) fails++; console.log(c ? 'ok  ' : 'FAIL', n, x ?? ''); };
p.on('pageerror', (e) => ok('page error', false, e.message));
const cdp = await p.context().newCDPSession(p); let id; cdp.on('WebAudio.contextCreated', (e) => (id = e.context.contextId)); await cdp.send('WebAudio.enable');
await p.goto(`file://${process.env.PAGE || process.cwd() + '/index.html'}?lowres=1&seed=${process.argv[2] || 7}`);
// Listen to whatever reaches the speakers, above 400 Hz: phone and laptop speakers play little below that.
await p.evaluate(() => { const con = AudioNode.prototype.connect; AudioNode.prototype.connect = function (d, ...a) { if (d === this.context.destination) { const h = this.context.createBiquadFilter(), n = (window.__ear = this.context.createAnalyser()); h.type = 'highpass'; h.frequency.value = 400; n.fftSize = 4096; con.call(this, h); con.call(h, n); } return con.call(this, d, ...a); }; });
const hear = (ms) => p.evaluate(async (ms) => { const d = new Float32Array(4096), t = performance.now(); let s = 0, n = 0; while (performance.now() - t < ms) { await new Promise((r) => setTimeout(r, 90)); window.__ear.getFloatTimeDomainData(d); for (const v of d) s += v * v; n += d.length; } return Math.round(20 * Math.log10(Math.sqrt(s / n) + 1e-7)); }, ms);
const state = () => p.evaluate(() => window.__ear.context.state), wait = (ms) => p.waitForTimeout(ms), loud = async (n) => { const v = await hear(1500); ok(n, v > -48, v + ' dB'); };
const playing = () => p.waitForFunction(() => window.__dbg.input.active, null, { timeout: 40000 });
await p.click('#start'); await playing(); await wait(1200); await loud('heard after Play');
if (part !== 'return') {
await p.keyboard.down('KeyW'); const caps = [], c0 = await p.evaluate(() => [window.__ear.context.currentTime, performance.now()]);
for (let i = 0; i < 6; i++) { await wait(900); caps.push((await cdp.send('WebAudio.getRealtimeData', { contextId: id })).realtimeData.renderCapacity * 100); }
const r = await p.evaluate((c) => (window.__ear.context.currentTime - c[0]) / ((performance.now() - c[1]) / 1000), c0); await p.keyboard.up('KeyW');
ok('keeps up without gaps', r > 0.985, r.toFixed(3)); ok('sound thread load', Math.max(...caps) < 60, caps.map((v) => v.toFixed(0)).join(' ') + ' %');
await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await wait(700); ok('stops when you leave', (await state()) === 'suspended');
await p.evaluate(() => document.getElementById('mute').click()); await p.click('#resume'); await wait(700); ok('sound off is silent', (await hear(500)) < -100);
await p.evaluate(() => document.getElementById('mute').click()); await wait(500); await loud('sound on again');
await p.evaluate(() => window.__ear.context.suspend()); await wait(100); await p.mouse.click(320, 200); await wait(1500); ok('comes back after the system stops it', (await state()) === 'running'); await loud('and is heard');
}
if (part !== 'play') {
// Leave and return with every awkward delay around the moment the sound is being stopped.
for (const ms of [20, 120, 190, 205, 220, 260, 400]) { await p.evaluate((ms) => new Promise((r) => { window.dispatchEvent(new Event('blur')); setTimeout(() => { document.getElementById('resume').click(); r(); }, ms); }), ms); await wait(1200); ok(`back after ${ms} ms`, (await state()) === 'running' && (await p.evaluate(() => window.__dbg.input.active))); }
await loud('still heard after that');
await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await wait(500); await p.click('#quit'); await wait(300); await playing(); await wait(1200); await loud('heard in a new round');
}
console.log(fails ? `${fails} FAILED` : 'PASS'); await b.close(); process.exit(fails ? 1 : 0);
