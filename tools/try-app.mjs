// Drives the installed app through the WebView's debugging port and reports what the game is doing.
import { execSync } from 'node:child_process';
const sh = (c) => execSync(c, { encoding: 'utf8' }).trim(), wait = (ms) => new Promise((r) => setTimeout(r, ms)), t0 = Date.now(), say = (...a) => console.log('TRY', ((Date.now() - t0) / 1000).toFixed(0) + 's', ...a);
const pid = sh('adb shell pidof com.ridthething.app'); sh(`adb forward tcp:9333 localabstract:webview_devtools_remote_${pid}`);
const page = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((q) => q.type === 'page'); say(page.url);
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r)); let n = 0; const open = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { open.get(d.id)?.(d.result); open.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') say('EXCEPTION', JSON.stringify(d.params.exceptionDetails).slice(0, 900)); else if (d.method === 'Runtime.consoleAPICalled') say('console', d.params.type, d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 500)); };
const send = (method, params = {}) => new Promise((r) => { open.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }))?.result?.value;
const state = `(()=>{const g=window.__dbg?.g;return JSON.stringify({screen:['menu','loading','pause','end'].filter(i=>!document.getElementById(i).hidden).join(),pos:g?.pl.pos.toArray().map(v=>+v.toFixed(2)),left:g&&+g.left.toFixed(1)})})()`;
await send('Runtime.enable'); await send('Profiler.enable');
say(await ev(`(()=>{const c=document.createElement('canvas').getContext('webgl2');const e=c?.getExtension('WEBGL_debug_renderer_info');return [innerWidth,innerHeight,devicePixelRatio,c&&c.getParameter(e?e.UNMASKED_RENDERER_WEBGL:c.RENDERER),document.body.className].join(' | ')})()`));
await send('Profiler.start'); sh('adb shell input tap 640 457');
let playing = false; for (let i = 0; i < 130 && !playing; i++) { await wait(4000); const s = await Promise.race([ev(state), wait(1000).then(() => 'busy')]); if (i % 12 === 0 || s !== 'busy') say(s); playing = /"screen":""/.test(s); }
const { profile } = (await send('Profiler.stop')) ?? {}; if (profile) { const self = {}, id = Object.fromEntries(profile.nodes.map((q) => [q.id, q.callFrame])); profile.samples.forEach((s, i) => { const k = id[s].functionName + ':' + id[s].lineNumber + ':' + id[s].columnNumber; self[k] = (self[k] || 0) + profile.timeDeltas[i] / 1000; }); say('busiest ms', Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => k + '=' + v.toFixed(0)).join('  ')); }
const pic = (f) => execSync(`adb exec-out screencap -p > try/${f}.png`, { shell: '/bin/bash' });
if (playing) { await wait(8000); pic('p1-playing'); sh('adb shell input swipe 180 540 180 440 4000'); await wait(1500); say('walked', await ev(state)); pic('p2-walked'); sh('adb shell input keyevent BACK'); await wait(3000); say('back', await ev(state)); pic('p3-back'); say('fps', await ev(`new Promise(r=>{let n=0,t=performance.now();const f=()=>{n++;performance.now()-t>8000?r((n/8).toFixed(1)):requestAnimationFrame(f)};f()})`)); }
say(playing ? 'PLAYS' : 'STUCK'); ws.close(); process.exit(playing ? 0 : 1);
