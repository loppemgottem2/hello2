// Playing together. One player hosts; everyone else talks to the host over a direct connection. The building comes out of the same number for all.
import * as THREE from 'three';
import { Peer } from 'peerjs';
import { Figure } from './figure.js';
import { mats } from './textures.js';
import { damp } from './util.js';
import { figureLimbs } from './limbs.js';
import { DO, herd, herded, muted } from './sync.js';
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]), A = (v) => [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)], wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const AB = 'BCDFGHJKLMNPQRSTVWXZ', PRE = 'rid-the-thing-', MAX = 4;
const opts = () => { const q = new URLSearchParams(location.search).get('peer'); if (!q) return { debug: 0 }; const [host, port] = q.split(':'); return { host, port: +port, path: '/', secure: false, debug: 0 }; };
export const itemKey = (o) => o.nid || `${o.kind}${o.item || ''}${o.pos.x.toFixed(1)},${o.pos.y.toFixed(1)},${o.pos.z.toFixed(1)}`;
export class Net {
  constructor() { this.on = false; this.host = false; this.id = 0; this.others = []; this.links = []; this.log = []; this.msg = ''; this.t = 0; this.seed = 0; this.onstart = this.onchange = this.onagain = () => {}; this.game = () => null; }
  status(t) { this.msg = t; this.onchange(); }
  fail(e) { const t = { 'peer-unavailable': 'No game with that code', network: 'Could not reach the matching server', 'server-error': 'Could not reach the matching server', 'socket-error': 'Could not reach the matching server', 'socket-closed': 'Could not reach the matching server', 'browser-incompatible': 'This browser cannot connect to other players' }[e?.type] || 'The connection failed'; if (this.on && this.links.length) return; this.close(); this.status(t); }
  open(seed) { this.close(); this.code = Array.from({ length: 5 }, () => AB[(Math.random() * AB.length) | 0]).join(''); this.seed = seed; this.status('Opening a game'); this.wait(); const p = (this.peer = new Peer(PRE + this.code, opts())); p.on('open', () => { clearTimeout(this.to); this.on = this.host = true; this.id = 1; this.nid = 1; this.status(''); }); p.on('error', (e) => this.fail(e)); p.on('connection', (c) => { if (this.links.length >= MAX - 1) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 400); }); return; } this.wire(c, ++this.nid); }); }
  join(code) { code = code.toUpperCase().replace(/[^A-Z]/g, ''); if (code.length !== 5) { this.status('A code is five letters'); return; } this.close(); this.code = code; this.status('Connecting'); this.wait(); const p = (this.peer = new Peer(opts())); p.on('error', (e) => this.fail(e)); p.on('open', () => { const c = p.connect(PRE + code, { reliable: true }); this.wire(c, 1); }); }
  wait() { clearTimeout(this.to); this.to = setTimeout(() => this.fail(), 20000); }
  wire(c, id) { c.pid = id; c.on('open', () => { this.links.push(c); if (!this.host) { clearTimeout(this.to); this.on = true; c.send({ t: 'hi' }); } }); c.on('data', (m) => { try { this.get(m, c); } catch (e) { console.warn('net', e.message); } }); c.on('close', () => { this.links = this.links.filter((q) => q !== c); if (this.host) { this.gone(id); this.send({ t: 'bye', id }); } else if (this.on) { this.close(); this.status('The host left the game'); this.game()?.s.log('The connection to the others is gone', 'bad'); } }); c.on('error', () => {}); }
  close() { clearTimeout(this.to); const was = this.on; this.on = this.host = false; for (const q of this.others) q.fig?.dispose(); this.others = []; for (const c of this.links) c.close(); this.links = []; this.peer?.destroy(); this.peer = null; this.log = []; this.id = 0; const g = this.game(); if (was && g) { g.ent.puppet = false; if (g.worker) g.worker.puppet = false; } this.msg = ''; this.onchange(); }
  send(m, but) { for (const c of this.links) if (c !== but && c.open) c.send(m); }
  to1(id, m) { if (this.host) { this.links.find((c) => c.pid === id)?.send(m); } else this.send({ t: 'fwd', to: id, m }); }
  // Something that changed the building for good. Kept, so somebody who joins later finds it changed too.
  ev(m) { if (!this.on || this.quiet || this.game()?.watch) return; m = { t: 'ev', ...m }; if (this.host) this.log.push(m); this.send(m); }
  // Something that happened just now, for everybody to see. With `keep`, late joiners get it too.
  tell(n, a = {}, keep) { if (!this.on || this.quiet || this.game()?.watch) return; const m = { t: 'do', n, a, id: this.id }; if (keep && this.host) this.log.push({ ...m, keep }); this.send(keep ? { ...m, keep } : m); }
  punch(q, n, d, w) { this.to1(q.id, { t: 'punch', id: this.id, n: +n.toFixed(1), d: Array.isArray(d) ? d : [+d.x.toFixed(2), +d.z.toFixed(2)], w }); }
  gone(id) { const q = this.others.find((o) => o.id === id); if (!q) return; q.fig?.dispose(); this.others = this.others.filter((o) => o !== q); this.game()?.s.log('A friend left the game'); this.onchange(); }
  // The host (re)started: a new building for everyone.
  begun(g) { if (!this.on) return; for (const q of this.others) q.fig = null; g.ent.puppet = !this.host; if (g.worker) g.worker.puppet = !this.host; if (this.host) { this.seed = g.seed; this.log = []; this.send({ t: 'start', seed: g.seed }); } else this.send({ t: 'ready' }); }
  // Anybody may start the next round; the host's copy does it, and that takes everyone along.
  again(seed) { this.send({ t: 'again', seed }); }
  name(id) { return typeof id === 'number' ? 'a friend' : null; }
  get(m, c) {
    const g = this.game(), id = this.host ? c.pid : m.id;
    if (m.t === 'hi') { c.send({ t: 'start', seed: this.seed, id: c.pid }); return; } if (m.t === 'full') { this.close(); this.status('That game is full'); return; }
    if (m.t === 'start') { if (m.id) this.id = m.id; this.seed = m.seed; this.status(''); this.onstart(m.seed); return; }
    if (m.t === 'ready') { if (g) c.send({ t: 'state', left: g.left, log: this.log, spot: g.w.spots.indexOf(g.ent.spot), dead: g.worker?.dead }); return; }
    if (m.t === 'again') { if (this.host) this.onagain(m.seed); return; }
    if (!g || g.seed !== this.seed) return;
    if (m.t === 'fwd') { if (m.to === 1) this.get({ ...m.m, id }, c); else this.to1(m.to, { ...m.m, id }); return; }
    if (m.t === 'state') { this.quiet = true; g.left = m.left; for (const e of m.log) try { if (e.t === 'do') DO[e.n]?.(g, e.a, e.id, this, true); else this.apply(g, e, true); } catch (x) { console.warn('net', x.message); } this.spot(g, m.spot); if (m.dead && g.worker && !g.worker.dead) g.worker.die(); this.quiet = false; return; }
    if (m.t === 'p') { let q = this.others.find((o) => o.id === id); if (!q) { q = { id, live: true, x: m.p[0], y: m.p[1], z: m.p[2], yaw: m.y }; this.others.push(q); g.s.log('A friend is in the building', 'good'); this.onchange(); } Object.assign(q, { to: m.p, tyaw: m.y, pitch: m.i, crouch: m.s === 1, prone: m.s === 2, torch: m.l, kind: m.k, b: m.b || 0, v: m.v, sd: m.d, live: !m.x }); if (this.host) this.send({ ...m, id }, c); return; }
    if (m.t === 'bye') { this.gone(m.id); return; }
    if (m.t === 'ev') { if (this.host) { this.log.push(m); this.send(m, c); } this.quiet = true; try { this.apply(g, m); } finally { this.quiet = false; } return; }
    if (m.t === 'shot') { const o = V(m.o), d = V(m.d); if (m.k === 'nade') g.guns.grenade(o, d, m.w || id); else { if (m.k === 'shotgun') { g.guns.blast(o, o.clone().addScaledVector(d, 0.42)); g.spark(o, 0.5); } else g.guns.bang(m.k, o, false); if (m.k === 'bazooka') g.guns.rocket(o, d, m.w || id); else for (let i = m.k === 'shotgun' ? 8 : 1; i--; ) { if (m.k === 'shotgun') { d.set(...m.d); d.x += (Math.random() - 0.5) * 0.17; d.y += (Math.random() - 0.5) * 0.17; d.z += (Math.random() - 0.5) * 0.17; d.normalize(); } const r = g.w.ray(o, d, 40), e = o.clone().addScaledVector(d, r ? r.t : 40); g.guns.line(o, e); if (r) g.guns.mark(r); } } if (this.host) this.send({ ...m, id }, c); return; }
    if (m.t === 'hurt') { g.guns.struck(m.n, g.pl.pos.y + (m.h ? g.pl.eye + 0.05 : 1), false, m.w || id); return; }
    if (m.t === 'punch') { g.punched(m.n, m.d, m.w === 'worker' ? 'the facility worker' : 'a friend'); return; }
    if (m.t === 'do') { if (this.host) { m.id = m.id || id; if (m.keep) this.log.push(m); this.send(m, c); } this.quiet = true; try { DO[m.n]?.(g, m.a, m.id, this); } finally { this.quiet = false; } return; }
    if (m.t === 'c') { if (this.host) this.send({ ...m, id }, c); herded(this, g, m, id); return; }
    if (m.t === 'strike') { g.strike(m.f); return; }
    if (m.t === 'e') { const e = g.ent; e.to = m; if (e.state !== m.s && !(e.state === 'dissolve' || e.state === 'gone')) { if (m.s === 'hidden') { this.spot(g, m.i); } else { if (e.state === 'hidden') { e.pos.set(...m.p); if (m.s === 'emerge') g.a.scream(e.pos); e.unfold(); e.mat.uniforms.uFade.value = 0; } e.state = m.s; e.t = 0; } } if (m.c !== undefined) g.left = m.c; return; }
    if (m.t === 'w') { const w = g.worker; if (w && !w.dead) w.to = m.n; return; } if (m.t === 'wd') { if (g.worker && !g.worker.dead) g.worker.die(); return; }
    if (this.host) { if (m.t === 'wh') g.worker?.shot(m.n, g.worker.pos.y + m.y); if (m.t === 'out' && g.ent.state === 'hidden') { g.ent.prey = id; g.ent.emerge(this.proxy(id) || g.pl); } if (m.t === 'held' && ['hunt', 'held'].includes(g.ent.state)) { g.ent.state = m.o ? 'held' : 'hunt'; g.ent.next = 0.35; g.ent.heldBy = m.o ? id : 0; } }
  }
  spot(g, i) { const s = g.w.spots[i]; if (!s) return; g.w.hideout = s; if (g.ent.spot !== s || g.ent.state !== 'hidden') { g.ent.hide(s); g.ent.eyes.forEach((e) => (e.visible = true)); } }
  apply(g, m, late) {
    if (m.k === 'take') { const o = g.w.interactables.find((i) => itemKey(i) === m.n); if (o) { o.gone?.(); g.drop(o); if (o.mesh) g.w.group.remove(o.mesh); } }
    else if (m.k === 'door') { const d = g.w.L.doors[m.n]?.door; if (d && !d.gone) { g.forceDoor(d, d.g.position, true); if (d.open !== m.o) { const l = d.live; d.live = false; d.stuck = 0; if (d.drown) g.door(d, V([...m.p])); else muted(g, () => g.door(d, V([...m.p]))); d.live = l; } } }
    else if (m.k === 'blow') { const p = V(m.p); if (late) g.guns.breach(p, m.r); }
    else if (m.k === 'item') g.layItem(m.i, V(m.p), m.n, m.id2);
    else if (m.k === 'power' && !g.w.powerCut) g.cutPower();
    else if (m.k === 'win') { if (!g.won) { g.ent.state = 'dissolve'; g.ent.t = 0; g.won = true; g.s.log('A friend closes the cuffs. It comes apart.', 'good'); } }
  }
  proxy(id) { const q = this.others.find((o) => o.id === id && o.live); if (!q) return null; const eye = q.prone ? 0.36 : q.crouch ? 1.05 : 1.64; return { id, pos: new THREE.Vector3(q.x, q.y, q.z), eyePos: new THREE.Vector3(q.x, q.y + eye, q.z), fwd: new THREE.Vector3(-Math.sin(q.yaw), 0, -Math.cos(q.yaw)), inPool: q.y < -0.6, swim: q.y < -0.6 }; }
  // Who the thing goes for: whoever is nearest and still alive.
  prey(g) { if (!this.on || !this.host) return g.pl; let b = g.s.dead ? null : g.pl, d = b ? b.pos.distanceTo(g.ent.pos) : 1e9; for (const q of this.others) { const p = this.proxy(q.id); if (p && p.pos.distanceTo(g.ent.pos) < d - 0.5) { b = p; d = p.pos.distanceTo(g.ent.pos); } } return b || g.pl; }
  shot(k, o, d, w) { if (this.on && !this.quiet) this.send({ t: 'shot', id: this.id, k, o: A(o), d: A(d), w }); }
  nade(p, v) { this.shot('nade', p, v); }
  hurt(q, n, h, w) { const m = { t: 'hurt', id: this.id, n: +n.toFixed(1), h, w }; this.to1(q.id, m); }
  hitWorker(n, y) { const w = this.game()?.worker; if (w) this.send({ t: 'wh', id: this.id, n, y: y - w.pos.y }); }
  workerDead() { if (this.on && this.host) this.send({ t: 'wd' }); }
  emerge() { this.send({ t: 'out', id: this.id }); }
  held(o) { if (this.on && !this.host && this.hv !== o) { this.hv = o; this.send({ t: 'held', id: this.id, o }); } }
  update(dt, g) {
    if (!this.on) return; this.t -= dt; const send = this.t <= 0; if (send) this.t = 1 / 14; const pl = g.pl;
    this.ct = (this.ct || 0) - dt; if (this.ct <= 0) { this.ct = 0.13; herd(this, g); }
    if (send) { const r = pl.vel, at = g.grave || pl.pos, f = -Math.sin(pl.yaw) * r.x - Math.cos(pl.yaw) * r.z, s = Math.cos(pl.yaw) * r.x - Math.sin(pl.yaw) * r.z; this.send({ t: 'p', id: this.id, p: A(at), y: +(g.grave ? g.graveY : pl.yaw).toFixed(3), i: +pl.pitch.toFixed(2), s: pl.prone ? 2 : pl.crouch ? 1 : 0, l: g.torchOn && g.battery > 0, k: g.guns.cur, b: g.lostCode, v: +f.toFixed(1), d: +s.toFixed(1), x: g.s.dead });
      if (this.host) { const e = g.ent; if (e.state === 'hidden') { this.send({ t: 'e', s: 'hidden', i: g.w.spots.indexOf(e.spot), c: g.left }); } else this.send({ t: 'e', s: e.state, p: A(e.pos), v: +(e.spd || 0).toFixed(1), l: e.lean ? A(e.lean) : 0, k: +(e.leanK || 0).toFixed(2), c: g.left }); const w = g.worker; if (w && !w.dead) this.send({ t: 'w', n: { ...Object.fromEntries(['x', 'y', 'z'].map((k) => [k, +w.pos[k].toFixed(3)])), yaw: +w.yaw.toFixed(3), p: +w.pitch.toFixed(2), s: w.stance, l: +w.lean.toFixed(2), v: +(w.sv?.v || 0).toFixed(1), sd: w.sv?.sd || 0, a: !!w.sv?.a } }); } }
    for (const q of this.others) { if (!q.fig) { q.fig = new Figure({ shirt: [mats.dRed, mats.dPaint, mats.trash, mats.bandage][q.id % 4], hat: null }); g.w.group.add(q.fig.g); q.fig.g.userData.keep = true; const l = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.017, 0.15, 14).rotateX(-Math.PI / 2), mats.black), b = new THREE.Mesh(new THREE.CircleGeometry(0.02, 14).rotateY(Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.8, 2.3) })); b.position.z = -0.077; q.lamp = new THREE.Group().add(l, b); q.bulb = b; q.fig.g.add(q.lamp); }
      if (q.to) { const k = 1 - Math.exp(-dt * 14); q.x += (q.to[0] - q.x) * k; q.y += (q.to[1] - q.y) * k; q.z += (q.to[2] - q.z) * k; q.yaw += wrap(q.tyaw - q.yaw) * k; if (Math.hypot(q.to[0] - q.x, q.to[2] - q.z) > 3) [q.x, q.y, q.z] = q.to; } const F = q.fig; F.arm(q.kind || null); figureLimbs(F, q.b || 0); F.g.position.set(q.x, q.y, q.z); F.g.rotation.y = q.yaw; F.update(dt, { stance: q.prone ? 2 : q.crouch ? 1 : 0, v: q.v, side: q.sd, pitch: q.pitch || 0, aim: !!q.kind, dead: !q.live }); F.hold = false; q.lamp.visible = !q.kind && q.live; q.bulb.visible = !!q.torch; q.lamp.position.copy(F.limbs[1].ha.position); q.lamp.rotation.x = q.pitch || 0; q.step = (q.step || 0) + Math.hypot(q.v || 0, q.sd || 0) * dt; if (q.step > 1.1) { q.step = 0; g.a.burst({ f: 260, dur: 0.07, vol: 0.4, pos: { x: q.x, y: q.y, z: q.z }, brown: true }); } }
  }
}
