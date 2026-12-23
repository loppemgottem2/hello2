// Nothing at the top of the screen may overlap: timer, rows, health bar, battery. Real sizes, with and without a notch.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright'); }
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage(); let bad = 0;
await p.goto('file://' + process.cwd() + '/index.html?lowres=1'); await p.evaluate(() => { window.__manual = true; return window.__dbg.begin(9); }); await p.evaluate(() => window.__dbg.step(5));
const T = [[568, 320], [640, 360], [667, 375], [740, 360], [780, 360], [781, 360], [800, 360], [844, 390], [915, 412], [932, 430], [1024, 768], [1180, 820], [1280, 800], [320, 568], [360, 640], [375, 667], [390, 844], [430, 932], [768, 1024]], M = [[500, 600], [640, 480], [741, 500], [960, 540], [1024, 768], [1081, 700], [1280, 720], [1366, 768], [1920, 1080]];
for (const [touch, L] of [[true, T], [false, M]]) for (const [w, h] of L) for (const notch of touch ? [0, 50] : [0]) {
  await p.setViewportSize({ width: w, height: h });
  const r = await p.evaluate(([touch, notch]) => {
    document.body.classList.toggle('touch', touch); document.getElementById('hud').classList.remove('off'); const $ = (i) => document.getElementById(i), S = innerWidth > innerHeight ? notch : 0; for (const i of ['life', 'right', 'top', 'torch']) $(i).style.marginLeft = $(i).style.marginRight = ''; if (S) { $('life').style.marginLeft = $('torch').style.marginLeft = S - 14 + 'px'; $('right').style.marginRight = S - 14 + 'px'; if (getComputedStyle($('top')).transform === 'none') $('top').style.marginLeft = S - 14 + 'px'; }
    const R = { timer: $('top'), rows: $('stats'), more: $('more'), bar: $('blood'), battery: $('torch') }, B = {}; for (const k in R) B[k] = R[k].getBoundingClientRect(); B.bar = { left: B.bar.left, right: B.bar.right, top: B.bar.top, bottom: B.bar.top + B.bar.height * 0.33 }; const out = [], K = Object.keys(B);
    for (const [i, a] of K.entries()) { const q = B[a]; if (q.left < 0 || q.right > innerWidth) out.push(a + ' off screen'); for (const c of K.slice(i + 1)) { if (a === 'rows' && c === 'more' && B[c].right <= q.left + 1) continue; const s = B[c]; if (q.left < s.right + 3 && s.left < q.right + 3 && q.top < s.bottom && s.top < q.bottom) out.push(`${a}/${c}`); } } return [out, K.map((k) => k + ':' + [B[k].left, B[k].top, B[k].right, B[k].bottom].map(Math.round)).join(' ')];
  }, [touch, notch]);
  if (r[0].length) { bad++; console.log('FAIL', touch ? 'touch' : 'mouse', w + 'x' + h, notch ? 'notch' : '', r[0].join(', '), '|', r[1]); }
  if (process.argv[2] && touch && !notch && [667, 844, 390].includes(w) || process.argv[2] && w === 1024) await p.screenshot({ path: `shots/hud_${touch ? 't' : 'm'}${w}.png` });
}
await b.close(); console.log(bad ? bad + ' failed' : 'hud ok'); process.exit(bad ? 1 : 0);
