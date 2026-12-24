// The small see-through person under the rows: what is hurt, where the holes are, and what is no longer there.
import { clamp, lerp } from './util.js';

const W = 100, HH = 202, S = 2.4;
// A tapered piece of limb, round at both ends.
function piece(x0, y0, r0, x1, y1, r1) { const p = new Path2D(), a = Math.atan2(y1 - y0, x1 - x0); p.arc(x0, y0, r0, a + 1.571, a + 4.712); p.arc(x1, y1, r1, a - 1.571, a + 1.571); p.closePath(); return p; }
const join = (...l) => { const p = new Path2D(); for (const q of l) p.addPath(q); return p; };
const M = (s, x) => 50 + s * x;
// Where along a limb: arms from shoulder to fingers, legs from hip to toes.
const ARM = (s) => [[M(s, 19.5), 43], [M(s, 26), 73], [M(s, 31), 101], [M(s, 32.5), 113]], LEG = (s) => [[M(s, 9), 104], [M(s, 10), 146], [M(s, 10.5), 186], [M(s, 13.5), 195]];
const along = (P, t) => { t = clamp(t) * 3; const i = Math.min(2, t | 0), k = t - i; return [lerp(P[i][0], P[i + 1][0], k), lerp(P[i][1], P[i + 1][1], k)]; };
const SHAPE = {};
{
  const head = new Path2D('M50 5C57 5 60.5 10 60 17C59.6 23 56 30.5 50 30.5C44 30.5 40.4 23 40 17C39.5 10 43 5 50 5Z'), neck = new Path2D('M45.5 27L54.5 27L55 36L45 36Z');
  SHAPE.head = join(head, neck); SHAPE.chest = new Path2D('M45 33.5C40 36 33 36.5 30 41C31 52 33.5 64 35 75L65 75C66.500 64 69 52 70 41C67 36.500 60 36 55 33.500Z'); SHAPE.belly = new Path2D('M35 74C35.500 82 34 92 33.500 101C37 109 45 112 50 111C55 112 63 109 66.500 101C66 92 64.500 82 65 74Z');
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const a = ARM(s), l = LEG(s); SHAPE['arm' + k] = join(piece(...a[0], 6.4, ...a[1], 4.7), piece(...a[1], 4.8, ...a[2], 3.3), piece(...a[2], 3.4, ...a[3], 2.8), piece(a[2][0] - s * 1.5, a[2][1] + 2, 1.7, a[2][0] - s * 4, a[2][1] + 8, 1.3)); SHAPE['leg' + k] = join(piece(...l[0], 9, ...l[1], 6), piece(...l[1], 6.2, ...l[2], 3.8), piece(l[2][0], l[2][1] + 4, 3.8, ...l[3], 3.2));
    // what is left of one, and what gets strapped on in its place
    SHAPE['stumparm' + k] = piece(...a[0], 6.4, lerp(a[0][0], a[1][0], 0.38), lerp(a[0][1], a[1][1], 0.38), 5.2); SHAPE['stumpleg' + k] = piece(...l[0], 9, lerp(l[0][0], l[1][0], 0.4), lerp(l[0][1], l[1][1], 0.4), 7.2);
  }
}
const ORGAN = {
  brain: new Path2D('M50 7.500C55 7 58 10.500 57.500 14C57 17.500 54 18.500 50 18.500C46 18.500 43 17.500 42.500 14C42 10.500 45 7 50 7.500Z'), eyes: join(piece(45.4, 20.600, 1.5, 46.4, 20.600, 1.5), piece(53.600, 20.600, 1.5, 54.600, 20.600, 1.5)),
  lungs: join(new Path2D('M47.500 43C43 42 38 49 37 59C36.500 65 38 69 41 68.500C45 67.500 48 66 48 62Z'), new Path2D('M52.500 43C57 42 62 49 63 59C63.500 65 62 69 59 68.500C56 67.500 55 65 54 61C53 58 52 56 52 54Z')), heart: new Path2D('M51 55C54 52 59 55 58 60C57 64 54 67 51.500 68.500C48.500 66 46.500 62 47 58.500C47.500 55.500 49.500 54 51 55Z'),
  liver: new Path2D('M37.500 73C43 70 52 71 55 73.500C52 77 45 82 39.500 83C37 81 36.500 76 37.500 73Z'), stomach: new Path2D('M56 73C61 73 63 78 61 83C59 87 53.500 87 51 84.500C54 82 54 78 56 73Z'), gut: new Path2D('M40 88C46 84.500 55 85.500 60 88C62 94 60 101 55 104C52 105.500 48 105.500 45 104C40 101 38.500 94 40 88Z'),
};
const lines = (...l) => { const p = new Path2D(); for (const q of l) { p.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) p.lineTo(q[i], q[i + 1]); } return p; };
const BONE = { head: join(new Path2D('M42.500 15C42 9 46 7 50 7C54 7 58 9 57.500 15C57.500 19 56 21 55 23.500L53.500 28L46.500 28L45 23.500C44 21 42.500 19 42.500 15Z'), lines([47, 25.5, 53, 25.5], [50, 29, 50, 36])), chest: lines([50, 36, 50, 76], [48, 39, 33, 41], [52, 39, 67, 41], ...[45, 50, 55, 60, 65, 70].flatMap((y, i) => { const w = 9 + Math.sin(0.6 + i * 0.42) * 6; return [[50, y - 2, 50 - w * 0.7, y - 1.5, 50 - w, y + 2.5, 50 - w * 0.6, y + 5], [50, y - 2, 50 + w * 0.7, y - 1.5, 50 + w, y + 2.5, 50 + w * 0.6, y + 5]]; })), belly: lines([50, 76, 50, 97], [50, 97, 41, 92, 37, 96, 41, 104, 47, 107, 50, 104, 53, 107, 59, 104, 63, 96, 59, 92, 50, 97]) };
for (const [k, s] of [['L', -1], ['R', 1]]) { const a = ARM(s), l = LEG(s), j = ([x, y], d) => [x + d, y]; BONE['arm' + k] = lines([...a[0], ...a[1]], [...j(a[1], -1.2), ...j(a[2], -1)], [...j(a[1], 1.2), ...j(a[2], 1)], ...[-1.8, -0.6, 0.6, 1.8].map((d) => [a[2][0] + d * 0.7, a[2][1] + 2, a[3][0] + d, a[3][1] + 1])); BONE['leg' + k] = lines([...l[0], ...l[1]], [...j(l[1], -0.8), ...j(l[2], -0.6)], [...j(l[1], 1.5), ...j(l[2], 1.2)], [l[2][0], l[2][1] + 3, ...l[3]]); }
export const PARTS = ['head', 'chest', 'belly', 'armL', 'armR', 'legL', 'legR'];
// The spot on the picture for a place on a part: how far along, how far across.
export function spot(part, a, b) { const s = /R$/.test(part) ? 1 : -1; if (part === 'head') return [50 + b * 7.5, 7 + a * 21]; if (part === 'chest') return [50 + b * 15, 39 + a * 34]; if (part === 'belly') return [50 + b * 13, 76 + a * 28]; const [x, y] = along(part[0] === 'a' ? ARM(s) : LEG(s), a), w = part[0] === 'a' ? 3.6 : lerp(6.500, 3, a); return [x + b * w, y]; }

const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), css = (c, a) => `rgba(${c.map((v) => Math.round(v)).join()},${a.toFixed(3)})`, RED = [226, 26, 16], PURPLE = [146, 52, 214], PALE = [212, 205, 192];
export class BodyMap {
  constructor(cv) { this.cv = cv; this.c = cv.getContext('2d'); cv.width = W * S; cv.height = HH * S; this.key = ''; this.t = 0; const o = (this.tmp = document.createElement('canvas')); o.width = cv.width; o.height = cv.height; this.o = o.getContext('2d'); }
  update(dt, g) {
    if ((this.t -= dt) > 0) return; this.t = 0.16; const s = g.s, v = s.v, B = g.hurts; if (!B) return; const r = (x) => Math.round(clamp(x) * 25) / 25;
    const D = { mind: r(v.mental / 100), skin: r(v.skin / 100), bone: r(v.bones / 100), P: PARTS.map((p) => r(B.d[p] / 100)), O: { brain: r(Math.max((g.concK || 0) * 0.95, B.d.head / 140)), eyes: r(Math.max(v.vision / 80, s.has('pinkeye') ? 0.7 : 0, g.hud.face.dust.length ? 0.6 : 0)), lungs: r(Math.max(v.breathe / 90, (B.lungs || 0) / 100, v.chemical / 160)), heart: r(Math.max(v.heart / 90, (B.heart || 0) / 100)), liver: r(Math.max(v.poison, v.chemical * 0.8, v.radiation * 0.7) / 85), stomach: r(Math.max(v.hunger / 120, s.has('gut') ? 0.75 : 0, g.queasy ? 0.6 : 0)), gut: r(Math.max(s.has('gut') ? 0.8 : 0, s.has('worms') ? 0.8 : 0, v.thirst / 150)) }, n: B.n, lost: g.lostCode };
    const key = JSON.stringify(D); if (key === this.key) return; this.key = key; this.draw(D, B, g.lost || {}, g.fake || {});
  }
  draw(D, B, lost, fake) {
    const c = this.c, o = this.o, have = PARTS.filter((p) => !lost[p]), shape = (p) => SHAPE[p], all = have.map(shape); for (const p of PARTS) if (lost[p] && !lost.chest && /arm|leg/.test(p)) all.push(shape('stump' + p)); if (lost.chest) for (const p of ['chest', 'belly']) { const i = all.indexOf(SHAPE[p]); if (i >= 0) all.splice(i, 1); }
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.cv.width, this.cv.height); c.setTransform(S, 0, 0, S, 0, S); o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, this.cv.width, this.cv.height); o.setTransform(S, 0, 0, S, 0, S);
    // one white line around everything that is still attached
    o.globalCompositeOperation = 'source-over'; o.strokeStyle = 'rgba(244,240,230,.92)'; o.lineWidth = 2.6; o.lineJoin = 'round'; for (const p of all) o.stroke(p); o.globalCompositeOperation = 'destination-out'; o.fillStyle = '#000'; for (const p of all) o.fill(p); o.globalCompositeOperation = 'source-over';
    PARTS.forEach((p, i) => { if (lost[p] && !SHAPE['stump' + p]) return; const k = lost[p] ? 0.9 : D.P[i], q = Math.pow(k, 0.5); let col = mix([120, 126, 128], RED, q), a = 0.2 + 0.44 * q; col = mix(col, [232, 92, 40], D.skin * 0.55); a += D.skin * 0.16; if (p === 'head') { col = mix(col, PURPLE, D.mind * 0.85); a = Math.max(a, 0.2 + D.mind * 0.55); } c.fillStyle = css(col, a); if (!(lost.chest && lost[p])) c.fill(lost[p] ? SHAPE['stump' + p] : SHAPE[p]); });
    if (!lost.chest) for (const k of ['lungs', 'heart', 'liver', 'stomach', 'gut']) this.organ(c, k, D.O[k]); if (!lost.head) { this.organ(c, 'brain', D.O.brain, D.mind); }
    c.lineWidth = 1; c.lineCap = c.lineJoin = 'round'; PARTS.forEach((p, i) => { if (lost[p]) return; const k = clamp(Math.max(D.P[i] * 0.8, p[0] === 'l' ? D.bone : D.bone * 0.35)); c.strokeStyle = css(mix([226, 222, 208], [255, 40, 24], k), 0.42 + 0.45 * k); c.stroke(BONE[p]); }); if (!lost.head) this.organ(c, 'eyes', D.O.eyes);
    if (!lost.chest) for (const p in fake) { const s = p.endsWith('R') ? 1 : -1, P = p[0] === 'a' ? ARM(s) : LEG(s), a = along(P, 0.18), b = P[1], e = P[2], f = P[3]; c.strokeStyle = 'rgba(150,196,214,.95)'; c.lineWidth = 2.2; c.stroke(lines([...a, ...b, ...e, ...f])); c.fillStyle = 'rgba(150,196,214,.95)'; for (const q of [b, e]) { c.beginPath(); c.arc(...q, 2.3, 0, 7); c.fill(); } }
    for (const m of B.marks) { if (lost[m.p]) continue; const [x, y] = spot(m.p, m.a, m.b); if (m.k === 'hole') { c.fillStyle = 'rgba(190,14,8,.95)'; c.beginPath(); c.arc(x, y, 2.5, 0, 7); c.fill(); c.fillStyle = '#0a0202'; c.beginPath(); c.arc(x, y, 1.35, 0, 7); c.fill(); c.strokeStyle = 'rgba(170,10,6,.85)'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(x, y + 2); c.lineTo(x + 0.3, y + 5.5); c.stroke(); } else if (m.k === 'cut') { const l = 3.4 * (m.s || 1), u = Math.cos(m.r) * l, w = Math.sin(m.r) * l; c.strokeStyle = 'rgba(200,12,8,.95)'; c.lineWidth = 1.9; c.beginPath(); c.moveTo(x - u, y - w); c.lineTo(x + u, y + w); c.stroke(); c.strokeStyle = '#2a0403'; c.lineWidth = 0.6; c.stroke(); } else if (m.k === 'bite') { c.fillStyle = 'rgba(210,16,10,.95)'; for (const d of [-1, 1]) { c.beginPath(); c.arc(x + d * 1.1, y, 0.95, 0, 7); c.fill(); } } else { c.fillStyle = m.k === 'burn' ? 'rgba(238,112,30,.5)' : 'rgba(92,36,104,.6)'; c.beginPath(); c.ellipse(x, y, 3.4, 2.6, m.r, 0, 7); c.fill(); } }
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.tmp, 0, 0);
  }
  organ(c, k, v, mind = 0) { const q = Math.pow(v, 0.8); let col = mix([196, 150, 146], RED, q), a = 0.3 + 0.62 * q; if (mind) { col = mix(col, PURPLE, mind * (1 - q * 0.5)); a = Math.max(a, 0.3 + 0.62 * mind); } if (k === 'eyes') { col = mix(PALE, RED, q); a = 0.9; } c.fillStyle = css(col, a); c.fill(ORGAN[k]); if (k === 'brain') { c.strokeStyle = css(mix(col, [20, 8, 12], 0.5), 0.6); c.lineWidth = 0.6; c.stroke(new Path2D('M50 8L50 18M44 12Q47 10 48 13T45 16M56 12Q53 10 52 13T55 16')); } }
}
