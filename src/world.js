// Turns a layout into geometry, colliders, hiding spots and lights.
import * as THREE from 'three';
import { peel, Mirrors } from './worn.js';
import { Pebbles, Chains } from './props.js';
import { dressDoor, secretPanel } from './doors.js';
import { themes } from './rooms.js';
import { C, N, H, CEIL, TOP, DOOR_W, DOOR_H, RISE, TREAD, STEPS, WATER_Y, POOL_BOTTOM, wallPoint, wallLen, sideNormal, roomAt, zoneKey } from './layout.js';
import { Builder } from './builder.js';
import { mats, tex, U } from './textures.js';
import { clamp, smooth, dist2 } from './util.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const WT = 0.125; // half wall thickness
const SIDE_ROT = [1, 3, 0, 2];
const G = 2; // collider grid size

// Near one end of something long, so that there is length left for a body.
const end = (v, a, b) => (v < 0 ? -1 : 1) * (a + Math.min(1, Math.abs(v) / 0.5) * (b - a));
export class World {
  constructor(scene, L) {
    this.scene = scene; this.L = L; this.rng = L.rng;
    this.b = new Builder();
    this.cols = []; this.grid = new Map();
    this.zones = new Map(); this.areas = [];
    this.interactables = []; this.hazards = []; this.spots = []; this.critters = [];
    this.weak = []; this.emitters = []; this.sounds = []; this.flickers = []; this.surfaces = []; this.anims = []; this.leaks = []; this.valves = []; this.gauges = []; this.barrels = []; this.voltage = []; this.lockers = []; this.caves = []; this.pipeRuns = []; this.webAt = []; this.runs = [];
    this.group = new THREE.Group(); scene.add(this.group); this.pebbles = new Pebbles(this); this.chains = new Chains(this);
    U.uPool.value.set(L.pool.x0, L.pool.z0, L.pool.x1, L.pool.z1);

    this.initZones();
    this.chooseHoles();
    this.shell();
    this.atrium();
    this.pool();
    this.ladders = this.ladders || [];
    this.wallRuns();
    this.furnish();
    this.poolDress();
    this.lighting(); peel(this); this.mirrors = new Mirrors(this);
  }

  // ---- collision -----------------------------------------------------------
  col(x0, y0, z0, x1, y1, z1, mat = 'concrete', extra) {
    const c = { x0, y0, z0, x1, y1, z1, mat, on: true, ...extra };
    this.cols.push(c);
    for (let i = Math.floor(x0 / G); i <= Math.floor(x1 / G); i++) for (let j = Math.floor(z0 / G); j <= Math.floor(z1 / G); j++) {
      const k = i * 1000 + j;
      if (!this.grid.has(k)) this.grid.set(k, []);
      this.grid.get(k).push(c);
    }
    return c;
  }
  post(x, y0, z, r, y1, mat = 'metal', extra) { return this.col(x - r, y0, z - r, x + r, y1, z + r, mat, { r, cx: x, cz: z, ...extra }); }
  near(x, z, r, out = new Set()) {
    out.clear();
    for (let i = Math.floor((x - r) / G); i <= Math.floor((x + r) / G); i++) for (let j = Math.floor((z - r) / G); j <= Math.floor((z + r) / G); j++) {
      const l = this.grid.get(i * 1000 + j);
      if (l) for (const c of l) if (c.on) out.add(c);
    }
    return out;
  }
  // The gallery slab has a round hole, so it is handled analytically.
  onGallery(x, z) {
    const a = this.L.atrium, r = this.L.rooms[a.room];
    return x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 && Math.hypot(x - a.cx, z - a.cz) >= a.R;
  }
  // Does this door lead onto the open grating above the pool? Nothing wet stays on that.
  grating(d) { return d.level === 1 && (this.L.rooms[d.a].kind === 'pool' || this.L.rooms[d.b].kind === 'pool'); }
  // Over the hole where a step used to be?
  gap(x, z, y, near = 0.5) { for (const st of this.L.stairs) for (const s of st.steps) if ((s.gone || s.wk?.broken) && x > s.x0 - 0.08 && x < s.x1 + 0.08 && z > s.z0 - 0.08 && z < s.z1 + 0.08 && Math.abs(y - s.y) < near) return s; return null; }
  groundAt(x, z, feet, step = 0.45, wide = 0.16, ease = 0) { // ease: how forgiving a stair is to somebody who jumped for it
    let y = -60, hit = null;
    for (const c of this.near(x, z, wide + 0.1 + ease, this._gs || (this._gs = new Set()))) {
      if (c.y1 > feet + step || c.y1 < y || c.noFloor) continue;
      const rad = c.tread ? (c.y1 > feet + 0.03 ? 0.02 + ease * 0.7 : 0.08 + ease) : wide; // narrow footing on stairs, so each tread matters
      if (c.r ? Math.hypot(x - c.cx, z - c.cz) > c.r + rad * 0.5 : x + rad < c.x0 || x - rad > c.x1 || z + rad < c.z0 || z - rad > c.z1) continue;
      if (c.y1 > y || !hit || c.weak) { y = c.y1; hit = c; }
    }
    if (feet + step >= H && this.onGallery(x, z) && H > y) { y = H; hit = { mat: 'metal', gallery: true }; }
    return { y, c: hit };
  }
  ceilingAt(x, z, head) {
    let y = 99;
    for (const c of this.near(x, z, 0.25, this._cs || (this._cs = new Set()))) {
      if (c.y0 < head - 0.05 || c.y0 > y) continue;
      if (x + 0.18 < c.x0 || x - 0.18 > c.x1 || z + 0.18 < c.z0 || z - 0.18 > c.z1) continue;
      y = c.y0;
    }
    if (head < CEIL + 0.1 && this.onGallery(x, z)) y = Math.min(y, CEIL);
    return y;
  }
  // Push a vertical cylinder out of solids. Returns the collider last touched.
  resolve(p, r, y0, y1, falling = false) {
    let touched = null;
    for (let it = 0; it < 3; it++) {
      let moved = false;
      for (const c of this.near(p.x, p.z, r + 0.05, this._rs || (this._rs = new Set()))) {
        if (y1 <= c.y0 + 0.02 || y0 >= c.y1 - 0.02) continue;
        if (c.tread && (falling || c.y0 < y0 + 0.5)) continue;
        if (c.r) {
          const dx = p.x - c.cx, dz = p.z - c.cz, d = Math.hypot(dx, dz) || 1e-4, m = r + c.r;
          if (d < m) { p.x += (dx / d) * (m - d); p.z += (dz / d) * (m - d); moved = true; touched = c; }
          continue;
        }
        const nx = clamp(p.x, c.x0, c.x1), nz = clamp(p.z, c.z0, c.z1), dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz);
        if (d >= r) continue;
        if (d > 1e-5) { p.x += (dx / d) * (r - d); p.z += (dz / d) * (r - d); } else {
          const e = [p.x - c.x0, c.x1 - p.x, p.z - c.z0, c.z1 - p.z], k = e.indexOf(Math.min(...e));
          if (k === 0) p.x = c.x0 - r; else if (k === 1) p.x = c.x1 + r; else if (k === 2) p.z = c.z0 - r; else p.z = c.z1 + r;
        }
        moved = true; touched = c;
      }
      if (!moved) break;
    }
    // Inner edge of the gallery slab, for someone falling or jumping beside it.
    const a = this.L.atrium;
    if (y1 > CEIL && y0 < H - 0.02) {
      const dx = p.x - a.cx, dz = p.z - a.cz, d = Math.hypot(dx, dz), rm = this.L.rooms[a.room];
      if (d > a.R - r && p.x > rm.x0 && p.x < rm.x1 && p.z > rm.z0 && p.z < rm.z1 && y0 < H - 0.45) { p.x = a.cx + (dx / d) * (a.R - r); p.z = a.cz + (dz / d) * (a.R - r); }
    }
    return touched;
  }
  ray(o, d, max, skip) {
    let t = max, hit = null, n = null;
    // March the grid coarsely; ranges are short so a radius query is enough.
    const mx = o.x + d.x * max * 0.5, mz = o.z + d.z * max * 0.5;
    for (const c of this.near(mx, mz, max * 0.5 + 0.1, this._ray || (this._ray = new Set()))) {
      if (skip && skip(c)) continue;
      const r = rayBox(o, d, c, t);
      if (r && r.t < t) { t = r.t; hit = c; n = r.n; }
    }
    if (Math.abs(d.y) > 1e-4) for (const y of [CEIL, H]) {
      const k = (y - o.y) / d.y;
      if (k > 0.01 && k < t && this.onGallery(o.x + d.x * k, o.z + d.z * k)) { t = k; hit = { mat: 'metal' }; n = V(0, d.y > 0 ? -1 : 1, 0); }
    }
    return hit ? { t, c: hit, n, p: V(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t) } : null;
  }
  // The hiding place a ray landed on, if any.
  spotAt(r) {
    if (!r) return null;
    if (r.c.spot && r.p.distanceTo(r.c.spot.pos) < r.c.spot.r + 0.42) return r.c.spot;
    if (r.c.ceil) for (const s of this.spots) if (s.type === 'ceiling' && Math.abs(s.pos.y - r.p.y) < 0.6 && dist2(s.pos.x, s.pos.z, r.p.x, r.p.z) < 0.7) return s;
    return null;
  }
  // The rooms you can get to without opening a hidden wall or a room full of water.
  open(from) {
    const L = this.L, k = (r, l) => r * 2 + (L.rooms[r].dbl && L.rooms[r].kind !== 'atrium' ? 0 : l), seen = new Set([k(from, 0)]), at = L.atrium.room; for (let more = true; more;) { more = false; for (const d of L.doors) { if (d.door?.secretly || d.door?.drown) continue; const a = k(d.a, d.level), b = k(d.b, d.level); if (seen.has(a) !== seen.has(b)) { seen.add(a); seen.add(b); more = true; } } if (seen.has(at * 2) !== seen.has(at * 2 + 1)) { seen.add(at * 2); seen.add(at * 2 + 1); more = true; } } return seen; }
  // A shelf standing free in the room, with space for something tall on its feet behind it and for you in front of it.
  behind(s) {
    if (s.stands !== undefined) return s.stands; s.stands = false; const r = s.room, y = s.area.y, free = (d, k, h) => { const x = s.mid.x + d.x * k, z = s.mid.z + d.z * k; return x > r.x0 + h && x < r.x1 - h && z > r.z0 + h && z < r.z1 - h && Math.abs(this.groundAt(x, z, y + 0.3).y - y) < 0.12 && this.clearBox(x - 0.22, y + 0.3, z - 0.22, x + 0.22, y + 1.75, z + 0.22, 0); };
    for (const k of [-1, 1]) { const d = s.face.clone().multiplyScalar(k); if (!free(d, 0.9, 0.4) || !free(d, -0.9, 0.3)) continue; s.face = d.negate(); s.pos.set(s.mid.x, y + 1.53, s.mid.z).addScaledVector(s.face, 0.01); s.feet = s.mid.clone().addScaledVector(s.face, -0.9).setY(y); return (s.stands = true); } return false;
  }
  // Its head stays above water: not down in the pool, though a flooded room is fine.
  sunk(s) { return s.type === 'drain' || (s.zone.flood > 0 && s.pos.y < s.zone.y0 + s.zone.flood); }
  hides() { const o = this.open(this.L.spawn), L = this.L; return this.spots.filter((s) => !s.shelf && s.room.id !== L.spawn && !this.sunk(s) && (o.has(s.room.id * 2 + s.level) || o.has(s.room.id * 2)) && this.hidden(s) && this.canReach(s)); }
  // Where it goes next: down the holes in pipes more often than anywhere, always looking out into the room. Once in a long while it does not care, and stands slumped over a shelf in the open.
  pickHide(rnd, not) {
    const all = this.hides(), O = this.open(this.L.spawn), seen = this.spots.filter((s) => s.shelf && !s.open && !this.sunk(s) && s.room.id !== this.L.spawn && (O.has(s.room.id * 2 + s.level) || O.has(s.room.id * 2)) && this.behind(s) && this.canReach(s)), ok = (l) => l.filter((s) => !not || !not(s)), a = ok(all), b = ok(seen);
    if (b.length && (!a.length || rnd() < 0.05)) return b[(rnd() * b.length) | 0]; if (!a.length) return null; const per = {}; for (const s of a) per[s.type] = (per[s.type] || 0) + 1;
    const wt = a.map((s) => ({ pipe: 2.6, ceiling: 0.7, vent: 0.9, tank: 1, locker: 0.7, drain: 0.6, cave: 1, nook: 1.2 }[s.type] || 0.5) / per[s.type]); let r = rnd() * wt.reduce((p, q) => p + q, 0); for (let i = 0; i < a.length; i++) if ((r -= wt[i]) <= 0) return a[i]; return a[a.length - 1];
  }
  // Really out of sight: shut away or down a hole, or at least not something you see from the doorway.
  hidden(s) {
    if (s.hid !== undefined) return s.hid; if (s.cover || ['pipe', 'vent', 'tank', 'drain', 'ceiling', 'locker'].includes(s.type)) return (s.hid = true);
    const y = s.area.y + 1.62, free = (c) => c.spot === s || c.door || c.mat === 'flesh', sees = (x, z) => { const e = V(x, y, z), d = V().subVectors(e, s.pos), l = d.length(); return d.dot(s.face) / l > 0.1 && this.clear(s.pos, e, free); };
    let n = 0, k = 0; const r = s.room; for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) { const x = r.x0 + ((r.x1 - r.x0) * i) / 8, z = r.z0 + ((r.z1 - r.z0) * j) / 8; if (this.solidAt(s.area, x, z)) continue; n++; if (sees(x, z)) k++; }
    return (s.hid = k / Math.max(1, n) < 0.4 && !s.area.doors.some((d) => sees(d.px + Math.sign(s.pos.x - d.px) * (d.axis === 'x' ? 0.4 : 0), d.pz + Math.sign(s.pos.z - d.pz) * (d.axis === 'x' ? 0 : 0.4))));
  }
  // Can someone stand (or crouch, or float) somewhere, look into this opening and hit it?
  canReach(s) {
    if (s.reach !== undefined) return s.reach;
    s.reach = false; const was = s.ghost?.on; if (s.ghost) s.ghost.on = true;
    for (let k = 0; k < 140 && !s.reach; k++) {
      const a = k * 2.4, d = 0.45 + (k / 140) * 2, x = s.pos.x + Math.cos(a) * d, z = s.pos.z + Math.sin(a) * d;
      let eye;
      if (s.type === 'drain') eye = V(x, Math.min(s.pos.y + 0.5, WATER_Y), z);
      else {
        const q = V(x, 0, z), y = s.area.y, r = s.room;
        if (x < r.x0 + 0.4 || x > r.x1 - 0.4 || z < r.z0 + 0.4 || z > r.z1 - 0.4 || this.solidAt(s.area, x, z)) continue;
        this.resolve(q, 0.28, y + 0.46, y + 1.05); if (Math.hypot(q.x - x, q.z - z) > 0.02 || Math.abs(this.groundAt(x, z, y + 0.1).y - y) > 0.5) continue;
        eye = V(x, y + (k & 1 ? 0.92 : 1.64), z);
      }
      const dir = V().subVectors(s.pos, eye), l = dir.length(); dir.divideScalar(l);
      if (l > 3 || -dir.dot(s.face) < 0.25) continue;
      s.reach = this.spotAt(this.ray(eye, dir, 2.8)) === s;
    }
    if (s.ghost) s.ghost.on = was;
    return s.reach;
  }
  clear(a, b, skip) {
    const d = V().subVectors(b, a), l = d.length();
    if (l < 0.05) return true;
    d.divideScalar(l);
    return !this.ray(a, d, l - 0.02, skip);
  }

  // ---- zones and walkable areas ---------------------------------------------
  initZones() {
    const { rng, L } = this;
    for (const r of L.rooms) for (const level of [0, 1]) {
      const zoneHere = level === 0 || r.upper;
      const k = r.id * 2 + (r.dbl ? 0 : level);
      if (zoneHere) {
        const kind = r.kinds[level];
        const wall = kind === 'pool' ? 'tile' : kind === 'lab' ? rng.pick(['tile', 'plasterBlue']) : rng.pick(['plaster', 'plasterBlue', 'brick', 'plaster', 'concrete']);
        const floor = kind === 'pool' || kind === 'lab' ? 'tile' : kind === 'pump' || kind === 'electrical' ? 'plate' : kind === 'bunk' || kind === 'office' ? 'wood' : rng.pick(['concrete', 'concrete', 'plate']);
        this.zones.set(k, {
          key: k, room: r, level, kind, x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, y0: level * H, y1: r.dbl ? TOP : level ? TOP : CEIL,
          lights: [], air: r.air[level], wall, dado: wall === 'brick' || wall === 'tile' ? null : 'dado', floor, visited: false,
        });
      }
      if (level === 0 || r.upper || r.dbl) {
        const a = { room: r, level, y: level * H, zone: this.zones.get(k), kind: r.kinds[level], nx: r.w * 8, nz: r.h * 8, occ: null, doors: r.doors[level] };
        a.occ = new Uint8Array(a.nx * a.nz);
        this.areas.push(a);
        this.initOcc(a);
      }
    }
    const some = [...this.zones.values()].filter((z) => !z.room.dbl && z.room.id !== L.spawn), roomy = rng.shuffle(some.filter((z) => z.kind !== 'corridor'));
    for (const z of this.zones.values()) if (rng.chance(z.room.dbl ? 0.2 : 0.38)) this.b.clean.add(z.key);
    if (rng.chance(0.06) && roomy.length) { const z = roomy.pop(); z.theme = 'jungle'; z.air = 'mist'; }
    if (rng.chance(0.09) && roomy.length) { const z = roomy.pop(); z.theme = 'webs'; if (z.air === 'gas') z.air = 'dusty'; }
    for (const z of some) if (z.level === 0 && !z.theme && rng.chance(0.075)) { z.flood = rng.pick([rng.range(0.05, 0.12), rng.range(0.14, 0.24), rng.range(0.26, 0.38)]); z.murk = rng.pick(['clear', 'silt', 'worms', 'trash', 'worms', 'silt']); }
    for (const d of L.doors) if (d.level === 0) { const q = [d.a, d.b].map((i) => this.zones.get(i * 2)?.flood || 0); if (q[0] || q[1]) { d.sill = Math.max(...q) + 0.025; d.leaf = false; } }
    rng.side(() => themes(this));
  }
  initOcc(a) {
    const { L } = this, r = a.room;
    this.eachOcc(a, (x, z, i) => {
      if (r.kind === 'atrium') {
        const d = Math.hypot(x - L.atrium.cx, z - L.atrium.cz);
        if (a.level === 1 && d < L.atrium.R + 0.3) a.occ[i] = 1;
        else if (a.level === 1 && d < L.atrium.R + 1.2) a.occ[i] = 2;
        const st = L.stairs[0].steps;
        for (const s of st) if (a.level === 0 && x > s.x0 - 0.6 && x < s.x1 + 0.6 && z > s.z0 - 0.6 && z < s.z1 + 0.6) a.occ[i] = 2;
        const lx = L.atrium.cx + Math.cos(L.atrium.ladder) * L.atrium.R, lz = L.atrium.cz + Math.sin(L.atrium.ladder) * L.atrium.R;
        if (Math.hypot(x - lx, z - lz) < 1.6) a.occ[i] = Math.max(a.occ[i], 2);
      }
      if (r.kind === 'pool') {
        const p = L.pool;
        if (a.level === 0 && x > p.x0 - 0.1 && x < p.x1 + 0.1 && z > p.z0 - 0.1 && z < p.z1 + 0.1) a.occ[i] = 1;
        const o = this.poolCoord(x, z);
        if (a.level === 0 && o.b < 2.2 && o.a < 7.4) a.occ[i] = o.b < 1.9 && o.a > 1 ? 1 : 2;
        if (a.level === 1 && (o.b > p.balcony - 0.2 || o.a < p.balA)) a.occ[i] = 1;
        else if (a.level === 1 && o.a < p.balA + 1.5) a.occ[i] = 2;
      }
      for (const d of a.doors) if (Math.hypot(x - d.px, z - d.pz) < 1.5) a.occ[i] = Math.max(a.occ[i], 2);
    });
  }
  poolCoord(x, z) {
    const p = this.L.pool, r = this.L.rooms[p.room];
    let a = p.side < 2 ? z - r.z0 : x - r.x0;
    const b = p.side === 0 ? x - r.x0 : p.side === 1 ? r.x1 - x : p.side === 2 ? z - r.z0 : r.z1 - z;
    if (p.flip) a = p.len - a;
    return { a, b };
  }
  eachOcc(a, fn) {
    for (let j = 0; j < a.nz; j++) for (let i = 0; i < a.nx; i++) fn(a.room.x0 + i * 0.5 + 0.25, a.room.z0 + j * 0.5 + 0.25, j * a.nx + i, i, j);
  }
  rectCells(a, x0, z0, x1, z1) {
    const out = [];
    for (let j = Math.max(0, Math.floor((z0 - a.room.z0 + 0.02) / 0.5)); j <= Math.min(a.nz - 1, Math.floor((z1 - a.room.z0 - 0.02) / 0.5)); j++)
      for (let i = Math.max(0, Math.floor((x0 - a.room.x0 + 0.02) / 0.5)); i <= Math.min(a.nx - 1, Math.floor((x1 - a.room.x0 - 0.02) / 0.5)); i++) out.push(j * a.nx + i);
    return out;
  }
  connected(a) {
    const { nx, nz, occ } = a;
    const ok = (i, j) => i >= 0 && j >= 0 && i < nx - 1 && j < nz - 1 && occ[j * nx + i] !== 1 && occ[j * nx + i + 1] !== 1 && occ[(j + 1) * nx + i] !== 1 && occ[(j + 1) * nx + i + 1] !== 1;
    let total = 0, start = -1;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (ok(i, j)) { total++; start = j * nx + i; }
    if (start < 0) return false;
    const seen = new Uint8Array(nx * nz), q = [start]; seen[start] = 1; let n = 0;
    while (q.length) {
      const k = q.pop(), i = k % nx, j = (k / nx) | 0; n++;
      for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (ok(i + u, j + v) && !seen[(j + v) * nx + i + u]) { seen[(j + v) * nx + i + u] = 1; q.push((j + v) * nx + i + u); }
    }
    return n >= total * 0.97;
  }
  // Find room for a w x d footprint. Local +z is the front; `wall` puts the back to a wall.
  place(a, w, d, { wall = false, tries = 30, solid = true, tall = false, h = 2, ok = null } = {}) {
    const { rng } = this, r = a.room;
    for (let t = 0; t < tries; t++) {
      let x, z, rot;
      if (wall) {
        const side = rng.int(0, 3), len = wallLen(r, side);
        if (len < w + 0.5 || (tall && a.tallBlock?.has(side))) continue;
        const at = rng.range(w / 2 + 0.2, len - w / 2 - 0.2); if ((a.wallUsed || []).some(([s, q, c]) => s === side && Math.abs(q - at) < c + w / 2)) continue;
        const [px, pz] = wallPoint(r, side, at, d / 2 + WT + 0.06);
        x = px; z = pz; rot = SIDE_ROT[side];
      } else {
        rot = rng.int(0, 3);
        x = rng.range(r.x0 + 1.2, r.x1 - 1.2); z = rng.range(r.z0 + 1.2, r.z1 - 1.2);
      }
      const fx = rot & 1 ? d : w, fz = rot & 1 ? w : d;
      const x0 = x - fx / 2, x1 = x + fx / 2, z0 = z - fz / 2, z1 = z + fz / 2;
      if (x0 < r.x0 + WT || x1 > r.x1 - WT || z0 < r.z0 + WT || z1 > r.z1 - WT) continue;
      const cells = this.rectCells(a, x0, z0, x1, z1);
      if (cells.some((i) => a.occ[i] !== 0)) continue;
      if (!this.clearBox(x0, a.y + 0.1, z0, x1, a.y + h, z1, 0.08) || (ok && !ok({ x, z, rot, y: a.y, area: a }))) continue;
      const old = cells.map((i) => a.occ[i]);
      cells.forEach((i) => (a.occ[i] = solid ? 1 : 2));
      if (solid && !this.connected(a)) { cells.forEach((i, k) => (a.occ[i] = old[k])); continue; }
      (a.put ??= []).push({ x0, x1, z0, z1, own: x + z }); return { x, z, rot, x0, x1, z0, z1, y: a.y, area: a, wall };
    }
    return null;
  }
  // Is this box clear of every pipe, duct and machine already built? (Small pipe bundles have no collider, so they are kept in `runs`.)
  clearBox(x0, y0, z0, x1, y1, z1, m = 0.03, but = '') {
    const hit = (c) => c.x0 < x1 + m && c.x1 > x0 - m && c.y0 < y1 + m && c.y1 > y0 + m && c.z0 < z1 + m && c.z1 > z0 - m;
    for (const c of this.near((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) / 2 + 0.3)) if (!c.wall && c.mat !== 'concrete' && c.mat !== but && hit(c)) return false;
    return !this.runs.some(hit);
  }
  // Height of the ceiling above a spot, from the floor of its area. The main hall is open to the roof in the middle.
  topAt(a, x, z) { const r = a.room, open = r.kind === 'pool' ? !a.level : r.kind === 'atrium' && !a.level && dist2(x, z, this.L.atrium.cx, this.L.atrium.cz) < this.L.atrium.R + 0.4; return open ? TOP : a.level ? TOP - a.y : CEIL; }
  // A pipe that goes up to the ceiling where the way is clear, and is a capped stump where it is not.
  riser(a, mat, p, y0, r) {
    const top = this.topAt(a, p.x, p.z), ok = top < 5 && this.clearBox(p.x - r, a.y + y0 + 0.05, p.z - r, p.x + r, a.y + top - 0.02, p.z + r, 0.1), y1 = ok ? top : y0 + 0.35; this.runs.push({ x0: p.x - r, x1: p.x + r, y0: a.y + y0, y1: a.y + y1, z0: p.z - r, z1: p.z + r });
    this.b.tube(mat, V(p.x, a.y + y0, p.z), V(p.x, a.y + y1, p.z), r); if (ok) this.b.torus('rust', V(p.x, a.y + y1 - 0.02, p.z), UP, r + 0.02, 0.025, 14); else this.flange(V(p.x, a.y + y1 - 0.03, p.z), UP, r);
  }
  freeSpot(a, r = 0.4, { mark = true, tries = 40, allowReserved = false, door = 0 } = {}) {
    const { rng } = this, rm = a.room;
    for (let t = 0; t < tries; t++) {
      const x = rng.range(rm.x0 + 0.5, rm.x1 - 0.5), z = rng.range(rm.z0 + 0.5, rm.z1 - 0.5);
      if (door && a.doors.some((d) => dist2(x, z, d.px, d.pz) < door)) continue;
      const cells = this.rectCells(a, x - r, z - r, x + r, z + r);
      if (cells.some((i) => (allowReserved ? a.occ[i] === 1 : a.occ[i] !== 0))) continue;
      if (mark) cells.forEach((i) => (a.occ[i] = Math.max(a.occ[i], 2)));
      return { x, z, y: a.y, area: a };
    }
    return null;
  }
  zoneAt(x, y, z) {
    const r = roomAt(this.L, x, z);
    return r ? this.zones.get(zoneKey(r, y)) || this.zones.get(r.id * 2) : null;
  }

  // ---- shell -----------------------------------------------------------------
  chooseHoles() {
    const { rng, L } = this;
    this.floorHoles = new Map(); this.ceilHoles = new Map();
    const take = (a, map, size, kind) => {
      const r = a.room, cx = rng.int(r.x, r.x + r.w - 1), cz = rng.int(r.z, r.z + r.h - 1), k = `${cx},${cz},${a.level}`;
      if (map.has(k)) return null;
      const x = cx * C + rng.range(0.4 + size / 2, C - 0.4 - size / 2), z = cz * C + rng.range(0.4 + size / 2, C - 0.4 - size / 2);
      const h = { x0: x - size / 2, x1: x + size / 2, z0: z - size / 2, z1: z + size / 2, x, z, kind, area: a };
      if (map === this.floorHoles) {
        const cells = this.rectCells(a, h.x0 - 0.1, h.z0 - 0.1, h.x1 + 0.1, h.z1 + 0.1);
        if (cells.some((i) => a.occ[i])) return null;
        cells.forEach((i) => (a.occ[i] = 2));
      }
      map.set(k, h);
      return h;
    };
    const plain = this.areas.filter((a) => !a.room.dbl);
    for (const a of plain.filter((a) => a.level === 1)) if (rng.chance(0.55)) {
      const h = take(a, this.floorHoles, rng.range(1.6, 2.1), rng.chance(0.5) ? 'cave' : 'through'); if (!h) continue;
      const cells = this.rectCells(a, h.x0, h.z0, h.x1, h.z1); cells.forEach((i) => (a.occ[i] = 1)); if (!this.connected(a)) cells.forEach((i) => (a.occ[i] = 2));
      h.lo = h.kind === 'cave' ? H - 0.86 : CEIL; h.k = []; let q = 0; for (let i = 0; i < 28; i++) { q = q * 0.5 + rng.range(-0.09, 0.09); h.k.push(clamp(0.9 + q, 0.78, 1)); } h.k.push(h.k[0]); this.caves.push(h);
    }
    for (const a of rng.shuffle(plain.filter((a) => a.level === 1 || !a.room.upper)).slice(0, 3)) take(a, this.ceilHoles, 1.1, 'recess');
  }
  shell() {
    const { b, L } = this;
    for (let cx = 0; cx < N; cx++) for (let cz = 0; cz < N; cz++) {
      const r = L.rooms[L.own[cx][cz]], x0 = cx * C, z0 = cz * C, x1 = x0 + C, z1 = z0 + C;
      for (const level of [0, 1]) {
        const zone = this.zones.get(r.id * 2 + (r.dbl ? 0 : level));
        if (!zone) continue;
        b.zone = zone.key;
        const y0 = level * H;
        // floor
        if (!(r.dbl && (level === 1 || r.kind === 'pool'))) {
          const h = this.floorHoles.get(`${cx},${cz},${level}`);
          b.face(zone.floor === 'plate' ? 'floorPlate' : zone.floor, V(x0, y0, z1), V(1, 0, 0), V(0, 0, -1), C, C, h && { u0: h.x0 - x0, u1: h.x1 - x0, v0: z1 - h.z1, v1: z1 - h.z0 }, 0.8);
          const bot = level ? CEIL : -1.2, m = zone.floor === 'wood' ? 'wood' : zone.floor === 'smooth' || zone.floor === 'tile' || (zone.floor === 'plate' && b.clean.has(zone.key)) ? 'smooth' : zone.floor === 'plate' ? 'metal' : 'concrete';
          if (!h) this.col(x0, bot, z0, x1, y0, z1, m);
          else {
            this.col(x0, bot, z0, h.x0, y0, z1, m); this.col(h.x1, bot, z0, x1, y0, z1, m);
            this.col(h.x0, bot, z0, h.x1, y0, h.z0, m); this.col(h.x0, bot, h.z1, h.x1, y0, z1, m);
            if (h.kind === 'cave') { // a pocket held up by the slab that fell
              this.holeSides('concrete', h, h.lo, CEIL + 0.02); b.face('concrete', V(h.x0, h.lo, h.z1), V(1, 0, 0), V(0, 0, -1), h.x1 - h.x0, h.z1 - h.z0, null, 0.6);
              const e = 0.1; this.col(h.x0 - e, h.lo - 0.16, h.z0 - e, h.x1 + e, h.lo, h.z1 + e, 'concrete');
              this.col(h.x0 - e, h.lo, h.z0 - e, h.x0, CEIL, h.z1 + e); this.col(h.x1, h.lo, h.z0 - e, h.x1 + e, CEIL, h.z1 + e); this.col(h.x0, h.lo, h.z0 - e, h.x1, CEIL, h.z0); this.col(h.x0, h.lo, h.z1, h.x1, CEIL, h.z1 + e);
            }
            this.rim(h, zone.floor === 'plate' ? 'floorPlate' : zone.floor, y0, true); this.rimWall(h, CEIL, y0);
          }
          if (level && this.zones.has(r.id * 2)) { // ceiling of the room below
            b.zone = r.id * 2;
            b.face('concrete', V(x0, CEIL, z0), V(1, 0, 0), V(0, 0, 1), C, C, h && { u0: h.x0 - x0, u1: h.x1 - x0, v0: h.z0 - z0, v1: h.z1 - z0 });
            if (h) this.rim(h, 'concrete', CEIL, false);
            b.zone = zone.key;
          }
        }
        // ceiling
        const top = r.dbl ? TOP : level ? TOP : CEIL;
        if ((level === 0 && !r.upper && !r.dbl) || level === 1) {
          const h = this.ceilHoles.get(`${cx},${cz},${level}`);
          b.face('concrete', V(x0, top, z0), V(1, 0, 0), V(0, 0, 1), C, C, h && { u0: h.x0 - x0, u1: h.x1 - x0, v0: h.z0 - z0, v1: h.z1 - z0 });
          this.col(x0, top, z0, x1, top + 0.3, z1, 'concrete', { noFloor: true, ceil: true });
          if (h) {
            this.holeSides('dark', h, top, top + 0.8);
            b.face('dark', V(h.x0, top + 0.8, h.z0), V(1, 0, 0), V(0, 0, 1), h.x1 - h.x0, h.z1 - h.z0);
            // broken edges and lath hanging into the room
            for (let i = 0; i < 5; i++) { const a = this.rng.range(0, 6.28); b.boxAt('wood', h.x + Math.cos(a) * 0.5, top - 0.08, h.z + Math.sin(a) * 0.5, 0.05, 0.02, 0.5, this.rng.range(0, 3), this.rng.range(-0.8, 0.8)); }
          }
        }
        // walls
        const nb = [cx > 0 ? L.own[cx - 1][cz] : -1, cx < N - 1 ? L.own[cx + 1][cz] : -1, cz > 0 ? L.own[cx][cz - 1] : -1, cz < N - 1 ? L.own[cx][cz + 1] : -1];
        for (let s = 0; s < 4; s++) if (nb[s] !== r.id) this.wallFace(zone, r, level, s, x0, z0, x1, z1, nb[s]);
      }
    }
    this.doorLeaves();
  }
  // Broken edge of a caved-in floor: the slab ends in a ragged curve, not a square.
  edgePt(h, i, y) { const t = (i / 28) * Math.PI * 2, c = Math.cos(t), q = Math.sin(t), hx = (h.x1 - h.x0) / 2, hz = (h.z1 - h.z0) / 2, m = 1 / Math.max(Math.abs(c) / hx, Math.abs(q) / hz); return [V(h.x + c * m, y, h.z + q * m), V(h.x + c * m * h.k[i], y, h.z + q * m * h.k[i])]; }
  rim(h, mat, y, up) { for (let i = 0; i < 28; i++) { const [a, c] = this.edgePt(h, i, y), [e, f] = this.edgePt(h, i + 1, y); this.b.poly(mat, [a, e, f, c], V(0, up ? 1 : -1, 0)); } }
  rimWall(h, y0, y1) { for (let i = 0; i < 28; i++) { const a = this.edgePt(h, i, y0)[1], c = this.edgePt(h, i + 1, y0)[1], n = V(h.x - a.x, 0, h.z - a.z).normalize(); this.b.poly('concrete', [a, c, c.clone().setY(y1), a.clone().setY(y1)], n); } }
  holeSides(mat, h, y0, y1, open = -1) { // open: the one side left out, 0-3 = x0 x1 z0 z1
    const { b } = this, W = h.x1 - h.x0, D = h.z1 - h.z0, dy = y1 - y0;
    if (open !== 0) b.face(mat, V(h.x0, y0, h.z1), V(0, 0, -1), UP, D, dy); if (open !== 1) b.face(mat, V(h.x1, y0, h.z0), V(0, 0, 1), UP, D, dy);
    if (open !== 2) b.face(mat, V(h.x0, y0, h.z0), V(1, 0, 0), UP, W, dy); if (open !== 3) b.face(mat, V(h.x1, y0, h.z1), V(-1, 0, 0), UP, W, dy);
  }
  doorOn(level, axis, x, z) { return this.L.doors.find((d) => d.level === level && d.axis === axis && d.x === x && d.z === z); }
  wallFace(zone, r, level, s, x0, z0, x1, z1, nb) {
    const { b } = this, cx = x0 / C, cz = z0 / C, y0 = level * H, y1 = r.dbl && level === 0 ? H : level ? TOP : CEIL;
    const axis = s < 2 ? 'x' : 'z', ex = s === 0 ? cx - 1 : cx, ez = s === 2 ? cz - 1 : cz;
    const door = nb >= 0 ? this.doorOn(level, axis, ex, ez) : null;
    const o = s === 0 ? V(x0 + WT, y0, z1) : s === 1 ? V(x1 - WT, y0, z0) : s === 2 ? V(x0, y0, z0 + WT) : V(x1, y0, z1 - WT);
    const u = s === 0 ? V(0, 0, -1) : s === 1 ? V(0, 0, 1) : s === 2 ? V(1, 0, 0) : V(-1, 0, 0);
    const u0 = (C - DOOR_W) / 2, u1 = u0 + DOOR_W, D = 1.3;
    const hole = (a, c) => (door ? { u0, u1, v0: 0, v1: Math.min(DOOR_H - a, c - a) } : null);
    if (zone.dado) {
      b.face('dado', o, u, UP, C, D, hole(0, D), 0.8);
      b.face(zone.wall, o.clone().setY(y0 + D), u, UP, C, y1 - y0 - D, hole(D, 99), 0.8);
      if (!door) { const p = o.clone().setY(y0 + D), n = V().crossVectors(u, UP); b.quad('paint', p.clone().addScaledVector(n, 0.02).setY(y0 + D - 0.03), u.clone().multiplyScalar(C), V(0, 0.07, 0), 4, 1); }
    } else b.face(zone.wall, o, u, UP, C, y1 - y0, hole(0, 99), 0.8);
    // skirting
    // Colliders and jambs once per edge.
    const first = nb < 0 || r.id < nb || !(level === 0 || this.L.rooms[nb].dbl || this.L.rooms[nb].upper);
    if (!first) return;
    const m = zone.wall === 'brick' || zone.wall === 'concrete' ? 'concrete' : 'plaster';
    const pl = s === 0 ? x0 : s === 1 ? x1 : s === 2 ? z0 : z1;
    const box = (a0, a1, ya, yb) => (s < 2 ? this.col(pl - WT, ya, z0 + a0, pl + WT, yb, z0 + a1, m, { wall: true }) : this.col(x0 + a0, ya, pl - WT, x0 + a1, yb, pl + WT, m, { wall: true }));
    if (!door) box(0, C, y0 - 0.3, y0 + H);
    else {
      box(0, u0, y0 - 0.3, y0 + H); box(u1, C, y0 - 0.3, y0 + H); box(u0, u1, y0 + DOOR_H, y0 + H);
      if (door.secret) return; const t = WT + 0.05, f = 0.09; // steel frame
      const fr = (a0, a1, ya, yb) => (s < 2 ? b.box('paint', pl - t, ya, z0 + a0, pl + t, yb, z0 + a1) : b.box('paint', x0 + a0, ya, pl - t, x0 + a1, yb, pl + t));
      fr(u0 - 0.02, u0 + f, y0, y0 + DOOR_H); fr(u1 - f, u1 + 0.02, y0, y0 + DOOR_H); fr(u0 - 0.02, u1 + 0.02, y0 + DOOR_H - f, y0 + DOOR_H + 0.02);
      if (s < 2) b.box('plate', pl - t, y0 - 0.02, z0 + u0, pl + t, y0 + 0.012, z0 + u1); else b.box('plate', x0 + u0, y0 - 0.02, pl - t, x0 + u1, y0 + 0.012, pl + t);
    }
  }
  doorLeaves() {
    const { L, rng } = this;
    for (const d of L.doors) {
      if (d.sill) { const W = DOOR_W / 2, t = WT + 0.07; { const z = this.zones.get(d.a * 2); this.b.zone = z.key; const q = d.axis === 'x' ? [d.px - t, d.pz - W, d.px + t, d.pz + W] : [d.px - W, d.pz - t, d.px + W, d.pz + t]; this.b.box('concrete', q[0], 0, q[1], q[2], d.sill, q[3], 'B'); this.col(q[0], 0, q[1], q[2], d.sill, q[3], 'concrete', { sill: true }); } }
      if (!d.leaf) continue;
      const y = d.level * H, w = DOOR_W - 0.2, g = new THREE.Group(), look = rng.weighted({ rust: 5, old: 3, blue: 2 }), body0 = { rust: mats.dPaint, old: mats.dDoor, blue: mats.dDoor2 }[look], trim = look === 'rust' ? mats.dRust : mats.dOld;
      const body = new THREE.Mesh(boxUV(w, DOOR_H - 0.12, 0.06), body0); body.position.set(w / 2, DOOR_H / 2 - 0.04, 0);
      g.add(body);
      for (const s of [-1, 1]) {
        const h = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.24, 8), trim); h.position.set(w - 0.14, 1.05, s * 0.09); g.add(h);
        for (const yy of [0.35, 1.9]) { const r = new THREE.Mesh(boxUV(w, 0.12, 0.02), trim); r.position.set(w / 2, yy, s * 0.035); g.add(r); }
      }
      g.traverse((o) => { o.castShadow = o.receiveShadow = true; });
      if (d.secret) { g.clear(); g.add(...secretPanel(this, d).children); }
      const base = d.axis === 'x' ? -Math.PI / 2 : 0;
      g.position.set(d.axis === 'x' ? d.px : d.px - w / 2, y, d.axis === 'x' ? d.pz - w / 2 : d.pz);
      g.rotation.y = base;
      this.group.add(g);
      const c = d.axis === 'x' ? this.col(d.px - 0.05, y, d.pz - w / 2, d.px + 0.05, y + DOOR_H, d.pz + w / 2, 'metal') : this.col(d.px - w / 2, y, d.pz - 0.05, d.px + w / 2, y + DOOR_H, d.pz + 0.05, 'metal');
      const door = { open: false, ang: 0, dir: rng.sign(), c, g, base, stuck: rng.chance(0.32) ? rng.int(1, 2) : 0, want: 1 };
      d.door = door; c.door = door;
      this.interactables.push({ kind: 'door', pos: V(d.px, y + 1.2, d.pz), r: 0.75, label: () => (door.open ? 'Close door' : door.tried ? 'Pull harder' : 'Open door'), door, skip: c });
if (rng.chance(0.3) && !d.secret && !d.drown) { door.open = true; door.stuck = 0; door.ang = 1; c.on = false; g.rotation.y = base + 1.75 * door.dir; }
      if (!door.open) rng.side(() => dressDoor(this, d, door)); if (d.secret) { door.secretly = d.secret; door.stuck = 0; c.x0 -= 0.08; c.x1 += 0.08; c.z0 -= 0.08; c.z1 += 0.08; const it = this.interactables[this.interactables.length - 1]; it.r = 0.4; it.label = () => (door.open ? 'Push the wall shut' : door.secretly ? 'This part of the wall gives' : 'Pull the wall open'); }
    }
  }

  // ---- atrium ------------------------------------------------------------------
  atrium() {
    const { b, L, rng } = this, a = L.atrium, r = L.rooms[a.room], zone = this.zones.get(r.id * 2);
    b.zone = zone.key;
    const half = (r.x1 - r.x0) / 2 - WT, seg = 48;
    const edge = (t) => { const c = Math.cos(t), s = Math.sin(t), k = half / Math.max(Math.abs(c), Math.abs(s)); return V(a.cx + c * k, 0, a.cz + s * k); };
    const ring = (mat, y, up) => {
      const bk = b.bucket(mat), rows = 5;
      for (let i = 0; i < seg; i++) {
        const t0 = (i / seg) * 6.28318, t1 = ((i + 1) / seg) * 6.28318, base = bk.pos.length / 3;
        for (let j = 0; j <= rows; j++) for (const t of [t0, t1]) {
          const p = V(a.cx + Math.cos(t) * a.R, y, a.cz + Math.sin(t) * a.R).lerp(edge(t).setY(y), j / rows);
          bk.pos.push(p.x, p.y, p.z); bk.nor.push(0, up ? 1 : -1, 0); bk.uv.push(p.x / 1.6, p.z / 1.6);
        }
        for (let j = 0; j < rows; j++) { const p = base + j * 2; if (up) bk.idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); else bk.idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
      }
    };
    ring('plate', H, true); ring('rust', CEIL, false);
    for (let i = 0; i < seg; i++) { // rim, facing the hole
      const p = (k) => { const t = (k / seg) * 6.28318; return V(a.cx + Math.cos(t) * a.R, CEIL - 0.06, a.cz + Math.sin(t) * a.R); };
      const q = p(i), w = p(i + 1); b.quad('paintYellow', q, w.clone().sub(q), V(0, H - CEIL + 0.08, 0));
    }
    // columns holding the gallery up
    for (let i = 0; i < 4; i++) {
      const t = Math.PI / 4 + (i * Math.PI) / 2, x = a.cx + Math.cos(t) * (a.R + 0.5), z = a.cz + Math.sin(t) * (a.R + 0.5);
      b.box('concrete', x - 0.25, 0, z - 0.25, x + 0.25, CEIL, z + 0.25, 'TB');
      this.col(x - 0.25, 0, z - 0.25, x + 0.25, CEIL, z + 0.25, 'concrete');
      this.blockOcc(r.id, 0, x, z, 0.4);
      b.box('rust', x - 0.3, 0, z - 0.3, x + 0.3, 0.18, z + 0.3, 'B');
    }
    // guard rail
    const dirAng = [Math.PI, 0, -Math.PI / 2, Math.PI / 2][a.sdir], n = 36;
    const gap = (t) => { const f = (q, w) => Math.abs(Math.atan2(Math.sin(t - q), Math.cos(t - q))) < w; return f(dirAng, 0.17) || f(a.ladder, 0.1); };
    const pt = (t, y) => V(a.cx + Math.cos(t) * (a.R + 0.08), H + y, a.cz + Math.sin(t) * (a.R + 0.08));
    const [f0, f1] = rng.side(() => [rng.int(0, n), rng.int(5, 14)]), fine = (i) => (i - f0 + n) % n < f1; // one stretch was replaced and has not rusted yet
    const fate = Array.from({ length: n }, () => (rng.chance(0.07) ? 'gone' : rng.chance(0.13) ? 'loose' : 'ok'));
    for (let i = 0; i < n; i++) {
      const t0 = (i / n) * 6.28318, t1 = ((i + 1) / n) * 6.28318, tm = (t0 + t1) / 2;
      if (!gap(t0)) { b.tube('paintYellow', pt(t0, 0), pt(t0, 1.05), 0.03, { seg: 8 }); this.post(pt(t0, 0).x, H, pt(t0, 0).z, 0.06, H + 1.1); }
      if (gap(t0) || gap(t1) || gap(tm)) continue;
      const P0 = i % 9 < 9 && fine(i) ? 'paint' : 'paintYellow';
      if (fate[i] === 'gone') { b.tube('rust', pt(t0, 1.05), pt(t0 + 0.07, 0.72), 0.025, { seg: 7 }); continue; }
      if (fate[i] === 'loose') {
        const g = new THREE.Group(), p0 = pt(t0, 0), p1 = pt(t1, 0), len = p0.distanceTo(p1);
        for (const y of [1.05, 0.55]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 8), mats.dRust); m.rotation.z = Math.PI / 2; m.position.set(len / 2, y - 0.03, 0); g.add(m); }
        g.position.copy(p0); g.rotation.y = -Math.atan2(p1.z - p0.z, p1.x - p0.x);
        this.group.add(g);
        const w = { kind: 'rail', mesh: g, cols: [], strength: rng.range(0.3, 0.9), load: 0 };
        for (const k of [0.33, 0.67]) { const q = pt(t0 + (t1 - t0) * k, 0); w.cols.push(this.post(q.x, H, q.z, 0.08, H + 1.08, 'metal', { weak: w, rail: true })); }
        this.weak.push(w);
        continue;
      }
      for (const y of [1.05, 0.55]) b.tube(P0, pt(t0, y), pt(t1, y), 0.026, { seg: 7 });
      for (const k of [0.33, 0.67]) { const q = pt(t0 + (t1 - t0) * k, 0); this.post(q.x, H, q.z, 0.08, H + 1.08, 'metal', { rail: true }); }
    }
    this.stairs(L.stairs[0], zone);
    { const q = L.stairs[0].steps[7], x = (q.x0 + q.x1) / 2, z = (q.z0 + q.z1) / 2, ar = this.areas.find((k) => k.room.id === r.id && k.level === 0) ; rng.sign(); /* under the open stairs there is nothing to hide behind */ }
    this.ladder(a.cx + Math.cos(a.ladder) * (a.R - 0.12), a.cz + Math.sin(a.ladder) * (a.R - 0.12), 0, H + 1, V(Math.cos(a.ladder), 0, Math.sin(a.ladder)), zone.key);
    // great vessel that rises through the opening
    const va = a.ladder + (Math.cos(a.ladder - dirAng) < -0.9 ? 0.95 : (Math.sin(a.ladder - dirAng) > 0 ? 1 : -1) * 0.95), vx = a.cx + Math.cos(va) * 2.9, vz = a.cz + Math.sin(va) * 2.9;
    this.blockOcc(r.id, 0, vx, vz, 1.4);
    b.tube('paint', V(vx, 0.25, vz), V(vx, 3.4, vz), 1.15, { seg: 26 }); b.tube('paint', V(vx, 3.4, vz), V(vx, 4.0, vz), 1.15, { seg: 26, r1: 0.45 });
    b.tube('rust', V(vx, 0, vz), V(vx, 0.25, vz), 1.3, { seg: 26, caps: true });
    for (const y of [1.1, 2.2, 3.3]) b.torus('rust', V(vx, y, vz), UP, 1.16, 0.05, 28);
    b.tube('pipe', V(vx, 4, vz), V(vx, TOP, vz), 0.42, { seg: 20 });
    for (const y of [4.6, 6.6, 8.3]) this.flange(V(vx, y, vz), UP, 0.42);
    this.post(vx, 0, vz, 1.3, 3.8, 'metal'); this.post(vx, 3.8, vz, 0.42, TOP, 'metal');
    this.sounds.push({ type: 'pump', pos: V(vx, 1.5, vz), rate: 0.55, vol: 0.5 });
    // roof trusses
    for (let i = 1; i < 5; i++) { this.runs.push({ x0: r.x0, x1: r.x1, y0: TOP - 0.45, y1: TOP, z0: r.z0 + i * C - 0.08, z1: r.z0 + i * C + 0.08 }); b.box('rust', r.x0, TOP - 0.45, r.z0 + i * C - 0.08, r.x1, TOP - 0.38, r.z0 + i * C + 0.08); b.box('rust', r.x0, TOP - 0.07, r.z0 + i * C - 0.08, r.x1, TOP, r.z0 + i * C + 0.08); for (let k = 0; k < 20; k++) b.tube('rust', V(r.x0 + k, k & 1 ? TOP - 0.42 : TOP - 0.03, r.z0 + i * C), V(r.x0 + k + 1, k & 1 ? TOP - 0.03 : TOP - 0.42, r.z0 + i * C), 0.02, { seg: 4 }); }
  }
  blockOcc(room, level, x, z, r, v = 1) {
    const a = this.areas.find((q) => q.room.id === room && q.level === level);
    if (a) this.rectCells(a, x - r, z - r, x + r, z + r).forEach((i) => (a.occ[i] = v));
  }
  stairs(st, zone) {
    const { b, rng } = this;
    b.zone = zone.key;
    st.steps.forEach((s, i) => {
      if (s.gone) { // torn stub
        const alongX = st.dir < 2; const w = 0.18;
        if (alongX) b.box('rust', s.x0, s.y - 0.05, s.z0, s.x1, s.y, s.z0 + w); else b.box('rust', s.x0, s.y - 0.05, s.z0, s.x0 + w, s.y, s.z1);
        return;
      }
      const w = s.x1 - s.x0, d = s.z1 - s.z0;
      if (s.weak) {
        const m = new THREE.Mesh(boxUV(w, 0.045, d), mats.dPlate); m.castShadow = m.receiveShadow = true;
        m.position.set((s.x0 + s.x1) / 2, s.y - 0.025, (s.z0 + s.z1) / 2); m.rotation.set(rng.range(-0.03, 0.03), 0, rng.range(-0.03, 0.03));
        this.group.add(m);
        const wk = { kind: 'step', mesh: m, cols: [], strength: rng.range(0.25, 0.8), load: 0 };
        wk.cols.push(this.col(s.x0, s.y - 0.05, s.z0, s.x1, s.y, s.z1, 'metal', { weak: wk, tread: true }));
        this.weak.push(wk); s.wk = wk;
      } else {
        b.box('plate', s.x0, s.y - 0.045, s.z0, s.x1, s.y, s.z1);
        this.col(s.x0, s.y - 0.05, s.z0, s.x1, s.y, s.z1, 'metal', { tread: true });
      }
    });
    // stringers and rails
    const a = st.steps[0], z = st.steps[STEPS - 1], ax = st.dir < 2, sg = st.dir & 1 ? 1 : -1;
    for (const k of [0, 1]) {
      const p0 = ax ? V(sg > 0 ? a.x0 : a.x1, 0, k ? a.z1 : a.z0) : V(k ? a.x1 : a.x0, 0, sg > 0 ? a.z0 : a.z1);
      const p1 = ax ? V(sg > 0 ? z.x1 : z.x0, H - RISE, k ? z.z1 : z.z0) : V(k ? z.x1 : z.x0, H - RISE, sg > 0 ? z.z1 : z.z0);
      for (const y of [0.0, 0.1, 0.2]) b.tube('rust', p0.clone().setY(y), p1.clone().setY(p1.y + y), 0.05, { seg: 4 });
      const wallSide = zone.kind === 'pool' && this.poolCoord(p0.x, p0.z).b < 0.5;
      if (wallSide) continue;
      const torn = rng.range(0.55, 0.8);
      b.tube('paintYellow', p0.clone().setY(1.1), p0.clone().lerp(p1, torn).add(V(0, 1.1, 0)), 0.026, { seg: 7 });
      for (let i = 0; i <= 6; i++) { const q = p0.clone().lerp(p1, i / 6), s = i / 6 < torn ? 1.1 : rng.range(0.3, 0.9); b.tube('paintYellow', q, q.clone().add(V(0, s, 0)), 0.024, { seg: 6 }); }
    }
  }
  ladder(x, z, y0, y1, into, zoneKeyV, sub = false) {
    const { b } = this; b.zone = zoneKeyV;
    const s = V(-into.z, 0, into.x).multiplyScalar(0.24);
    for (const k of [-1, 1]) b.tube('paintYellow', V(x + s.x * k, y0, z + s.z * k), V(x + s.x * k, y1, z + s.z * k), 0.026, { seg: 7 });
    for (let y = y0 + 0.25; y < y1 - 0.1; y += 0.3) b.tube('rust', V(x - s.x, y, z - s.z), V(x + s.x, y, z + s.z), 0.018, { seg: 6 });
    (this.ladders || (this.ladders = [])).push({ x: x - into.x * 0.3, z: z - into.z * 0.3, y0, y1, into, sub });
  }

  // ---- pool ---------------------------------------------------------------------
  pool() {
    const { b, L, rng } = this, p = L.pool, r = L.rooms[p.room], zone = this.zones.get(r.id * 2), B = POOL_BOTTOM;
    b.zone = zone.key;
    // deck
    const W = r.x1 - r.x0, D = r.z1 - r.z0;
    b.face('tile', V(r.x0, 0, r.z1), V(1, 0, 0), V(0, 0, -1), W, D, { u0: p.x0 - r.x0, u1: p.x1 - r.x0, v0: r.z1 - p.z1, v1: r.z1 - p.z0 }, 0.8);
    this.col(r.x0, B, r.z0, p.x0, 0, r.z1, 'concrete'); this.col(p.x1, B, r.z0, r.x1, 0, r.z1, 'concrete');
    this.col(p.x0, B, r.z0, p.x1, 0, p.z0, 'concrete'); this.col(p.x0, B, p.z1, p.x1, 0, r.z1, 'concrete');
    this.col(p.x0, B - 1, p.z0, p.x1, B, p.z1, 'concrete');
    // coping
    const e = 0.22;
    for (const [x0, z0, x1, z1] of [[p.x0 - e, p.z0 - e, p.x1 + e, p.z0], [p.x0 - e, p.z1, p.x1 + e, p.z1 + e], [p.x0 - e, p.z0, p.x0, p.z1], [p.x1, p.z0, p.x1 + e, p.z1]]) b.box('concrete', x0, -0.02, z0, x1, 0.05, z1, 'B');
    // shaft walls: tile near the top, raw concrete below
    const PW = p.x1 - p.x0, PD = p.z1 - p.z0;
    for (const [m, y0, y1] of [['tile', -3.5, 0.04], ['concrete', B, -3.5]]) {
      b.face(m, V(p.x0, y0, p.z1), V(0, 0, -1), UP, PD, y1 - y0); b.face(m, V(p.x1, y0, p.z0), V(0, 0, 1), UP, PD, y1 - y0);
      b.face(m, V(p.x0, y0, p.z0), V(1, 0, 0), UP, PW, y1 - y0); b.face(m, V(p.x1, y0, p.z1), V(-1, 0, 0), UP, PW, y1 - y0);
    }
    b.face('concrete', V(p.x0, B, p.z1), V(1, 0, 0), V(0, 0, -1), PW, PD);
    // pillars, leaning or broken off, none matching another
    const any = () => [rng.range(p.x0 + 0.9, p.x1 - 0.9), rng.range(p.z0 + 0.9, p.z1 - 0.9)], posts = [];
    for (let i = 0; i < 3; i++) {
      let [x, z] = any(); for (let k = 0; k < 12 && posts.some((q) => dist2(q[0], q[1], x, z) < 1.7); k++) [x, z] = any(); const rad = rng.range(0.1, 0.22), top = i < 2 ? rng.range(-1, -2) : rng.range(-2.5, -8), lean = rng.range(0, 0.9), a = rng.range(0, 6.28), t = V(clamp(x + Math.cos(a) * lean, p.x0 + 0.3, p.x1 - 0.3), top, clamp(z + Math.sin(a) * lean, p.z0 + 0.3, p.z1 - 0.3)), f = V(x, B, z);
      this.poolPipe(f, t, rad, rng.pick(['rust', 'pipe', 'rust'])); posts.push([x, z, f, t]);
    }
    for (let i = 0; i < 2; i++) { const [m, n] = rng.shuffle(posts.slice()), a = m[2].clone().lerp(m[3], rng.range(0.25, 0.95)), c = n[2].clone().lerp(n[3], rng.range(0.25, 0.95)); b.tube('rust', a, rng.chance(0.4) ? a.clone().lerp(c, rng.range(0.3, 0.7)) : c, rng.range(0.03, 0.06), { seg: 6 }); }
    // drowned pipework running every which way, with elbows, stubs and breaks
    const onWall = (y) => { const k = rng.int(0, 3), u = rng.range(0.8, (k < 2 ? PD : PW) - 0.8); return k === 0 ? V(p.x0, y, p.z0 + u) : k === 1 ? V(p.x1, y, p.z0 + u) : k === 2 ? V(p.x0 + u, y, p.z0) : V(p.x0 + u, y, p.z1); };
    for (let i = 0; i < 5; i++) {
      const y = -2.4 - i * 4.4 - rng.range(0, 0.8), rad = rng.weighted({ 0.09: 3, 0.16: 3, 0.27: 3, 0.42: 1.6 }) * rng.range(0.85, 1.2), m = rng.pick(['rust', 'pipe', 'rust', 'pipeOld']), n = rng.int(1, 3); let q = onWall(y);
      for (let k = 0; k < n; k++) {
        const last = k === n - 1; let e; if (last && rng.chance(0.65)) e = onWall(clamp(q.y + rng.range(-2.6, 1.2), B + 0.6, -1.7)); else { const [x, z] = any(); e = V(x, clamp(q.y + rng.range(-2.4, 1.4), B + 0.6, -1.7), z); }
        if (q.distanceTo(e) < 1.2) continue; this.poolPipe(q, e, rad, m); if (!last) b.geom(m, new THREE.SphereGeometry(rad * 1.12, 14, 10), new THREE.Matrix4().makeTranslation(e.x, e.y, e.z), 1); q = e;
      }
    }
    for (let i = 0; i < 2; i++) { const x = p.x0 + 0.25 + i * rng.range(0.18, 0.4); b.tube('pipe', V(x, rng.range(B, -4), p.z0 + 0.2), V(x + rng.range(-0.25, 0.25), 0.02, p.z0 + 0.2), rng.range(0.035, 0.075), { seg: 8 }); }
    // ladder out, and lamps that still burn below
    const lx = p.side < 2 ? (p.x0 + p.x1) / 2 : p.flip ? p.x0 + 1.2 : p.x1 - 1.2;
    this.ladder(lx, p.z1 - 0.12, -3, 1, V(0, 0, 1), zone.key, true);
    this.deepLamps = [V(p.x0 + 0.3, -6.5, p.z0 + PD * rng.range(0.3, 0.7)), V(p.x1 - 0.3, -13, p.z0 + PD * rng.range(0.3, 0.7)), V(p.x0 + 0.3, -20.5, p.z0 + PD * rng.range(0.3, 0.7))];
    for (const l of this.deepLamps) b.box('lampDeep', l.x - 0.12, l.y - 0.09, l.z - 0.16, l.x + 0.12, l.y + 0.09, l.z + 0.16);
    // balcony
    const q = (a, c, y) => { const [x, z] = wallPoint(r, p.side, a, c, p.flip); return V(x, y, z); };
    const A = q(p.balA, 0, 0), Z = q(p.len, p.balcony, 0), x0 = Math.min(A.x, Z.x), x1 = Math.max(A.x, Z.x), z0 = Math.min(A.z, Z.z), z1 = Math.max(A.z, Z.z);
    b.box('grate', x0, H - 0.05, z0, x1, H, z1, 'NSEW');
    this.col(x0, H - 0.15, z0, x1, H, z1, 'metal');
    for (let a = p.balA; a <= p.len + 0.01; a += 1.9) { const A = q(a, 0, 0), Z = q(a, p.balcony, 0); this.runs.push({ x0: Math.min(A.x, Z.x) - 0.06, x1: Math.max(A.x, Z.x) + 0.06, y0: H - 1.36, y1: H - 0.04, z0: Math.min(A.z, Z.z) - 0.06, z1: Math.max(A.z, Z.z) + 0.06 }); b.tube('rust', q(a, 0, H - 0.1), q(a, p.balcony, H - 0.1), 0.06, { seg: 4 }); b.tube('rust', q(a, p.balcony, H - 0.1), q(a, 0.1, H - 1.3), 0.04, { seg: 5 }); }
    b.tube('rust', q(p.balA, p.balcony, H - 0.1), q(p.len, p.balcony, H - 0.1), 0.07, { seg: 4 });
    const rail = (p0, p1, loose) => {
      const len = p0.distanceTo(p1), RM = rng.side(() => (rng.chance(0.4) ? 'paint' : 'paintYellow')), n = Math.max(1, Math.round(len / 1.1)), at = (t, y) => p0.clone().lerp(p1, t).setY(H + y);
      for (let i = 0; i <= n; i++) b.tube(RM, at(i / n, 0), at(i / n, 1.05), 0.03, { seg: 7 });
      for (let i = 0; i < n; i++) {
        const bad = loose && rng.chance(0.2);
        if (!bad && loose && rng.side(() => rng.chance(0.12))) { b.tube('rust', at(i / n, 1.05), at((i + 0.3) / n, 0.66), 0.026, { seg: 7 }); b.tube('rust', at((i + 1) / n, 0.55), at((i + 0.72) / n, 0.2), 0.026, { seg: 7 }); continue; }
        if (!bad) for (const y of [0.55, 1.05]) b.tube(RM, at(i / n, y), at((i + 1) / n, y), 0.026, { seg: 7 });
        const w = bad ? { kind: 'rail', mesh: null, cols: [], strength: rng.range(0.3, 0.8), load: 0 } : null;
        if (bad) {
          const g = new THREE.Group(), l = len / n, s = at(i / n, 0), dv = p1.clone().sub(p0);
          for (const y of [1.0, 0.52]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, l, 8), mats.dRust); m.rotation.z = Math.PI / 2; m.position.set(l / 2, y, 0); g.add(m); }
          g.position.copy(s); g.rotation.y = -Math.atan2(dv.z, dv.x); this.group.add(g); w.mesh = g; this.weak.push(w);
        }
        for (const k of [0, 0.33, 0.67]) { const c = at((i + k) / n, 0), e2 = this.post(c.x, H, c.z, 0.08, H + 1.08, 'metal', w ? { weak: w, rail: true } : { rail: true }); w?.cols.push(e2); }
      }
    };
    rail(q(p.balA, p.balcony, H), q(p.len - WT, p.balcony, H), true);
    rail(q(p.balA, 1.9, H), q(p.balA, p.balcony, H), false);
    this.stairs(L.stairs[1], zone);
  }

  // A straight run under water, at any angle, furred with mould.
  poolPipe(a, e, rad, mat) {
    const { b, rng } = this, d = V().subVectors(e, a), len = d.length(); d.normalize(); b.tube(mat, a, e, rad, { seg: 14, caps: true });
    const n = Math.max(1, Math.ceil(len / 0.7)); for (let i = 0; i < n; i++) { const p = a.clone().addScaledVector(d, ((i + 0.5) * len) / n), h = len / n / 2; this.col(p.x - Math.abs(d.x) * h - rad * 0.8, p.y - Math.abs(d.y) * h - rad * 0.8, p.z - Math.abs(d.z) * h - rad * 0.8, p.x + Math.abs(d.x) * h + rad * 0.8, p.y + Math.abs(d.y) * h + rad * 0.8, p.z + Math.abs(d.z) * h + rad * 0.8, 'metal'); }
    for (let t = rng.range(0.4, 1.4); t < len - 0.3; t += rng.range(1.6, 4.2)) this.flange(a.clone().addScaledVector(d, t), d, rad);
    for (let i = 0; i < 1 + len / 2.4; i++) this.fur(a.clone().addScaledVector(d, rng.range(0, Math.max(0.1, len - 1))), d, rad, rng.pick(['mouldG', 'moss', 'mouldG', 'mouldW', 'mouldB']));
  }
  fur(p, d, rad, mat) { this.b.tube(mat, p, p.clone().addScaledVector(d, 1), rad + 0.008, { seg: 14 }); }
  poolDress() {
    const { b, L, rng } = this, p = L.pool, r = L.rooms[p.room], area = this.areas.find((a) => a.room.id === r.id && a.level === 0); b.zone = area.zone.key;
    // the sign goes flat on a stretch of bare wall, well clear of doors and pipes
    for (let i = 0; i < 80; i++) { const s = rng.int(0, 3); if (s === p.side) continue; const t = rng.range(0.8, wallLen(r, s) - 0.8); if (!this.wallFree(area, s, t, i < 60 ? 0.75 : 0.5)) continue; const q = wallPoint(r, s, t, WT + 0.012), c = wallPoint(r, s, t, 0.5), n = sideNormal(s); if (this.solidAt(area, c[0], c[1])) continue; b.decal('signWater', V(q[0], 1.75, q[1]), V(n[0], 0, n[1]), UP, 0.8, 0.8); this.poolSign = { x: q[0], z: q[1] }; area.wallUsed.push([s, t, 0.5]); break; }
  }
  // Is this stretch of wall clear of doors, pipes and vents?
  wallFree(area, s, t, w) {
    const r = area.room; if (t < w || t > wallLen(r, s) - w) return false;
    for (const d of area.doors) if (this.sideOf(r, d) === s && Math.abs((s < 2 ? d.pz - r.z0 : d.px - r.x0) - t) < DOOR_W / 2 + 0.2 + w) return false;
    if (area.room.kind === 'pool' && s === this.L.pool.side) return false;
    return !(area.wallUsed || []).some(([a, b, c]) => a === s && Math.abs(b - t) < c + w);
  }

  // ---- pipes and hiding places along walls -----------------------------------------
  flange(c, n, r) {
    (this.collars ??= []).push(c.clone());
    const { b } = this;
    b.tube('rust', c.clone().addScaledVector(n, -0.045), c.clone().addScaledVector(n, 0.045), r + 0.075, { seg: 16, caps: true });
    if (r < 0.2) return;
    const m = Math.abs(n.y) > 0.9 ? [V(1, 0, 0), V(0, 0, 1)] : [UP.clone(), V().crossVectors(n, UP)];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, q = c.clone().addScaledVector(m[0], Math.cos(a) * (r + 0.045)).addScaledVector(m[1], Math.sin(a) * (r + 0.045)); b.tube('pipe', q.clone().addScaledVector(n, -0.075), q.clone().addScaledVector(n, 0.075), 0.017, { seg: 5, caps: true }); }
  }
  addSpot(s) {
    const spot = { hits: 0, seen: false, open: false, r: 0.5, scale: 1, cover: null, ...s, zone: s.area.zone, room: s.area.room, level: s.area.level };
    this.spots.push(spot);
    return spot;
  }
  // A big pipe with, perhaps, a ragged hole somewhere along it.
  bigPipe(area, p0, p1, r, dirOut, holed, mat = 'pipe') {
    const { b, rng } = this, d = V().subVectors(p1, p0), len = d.length(); d.normalize();
    b.zone = area.zone.key;
    const cx = [Math.min(p0.x, p1.x), Math.max(p0.x, p1.x)], cz = [Math.min(p0.z, p1.z), Math.max(p0.z, p1.z)];
    const along = Math.abs(d.x) > 0.5, k = r * 0.92;
    const c = this.col(cx[0] - (along ? 0 : k), p0.y - k, cz[0] - (along ? k : 0), cx[1] + (along ? 0 : k), p0.y + k, cz[1] + (along ? k : 0), 'pipe', { noFloor: p0.y > 2 });
    c.pipe = { p: p0.clone(), d: d.clone(), r }; const v = V().crossVectors(d, UP), shell = this.b.clean.has(area.zone.key) ? 'shell' : 'shell', bad = []; let from = 0;
    // One damaged stretch: an outer skin with holes, and darkness behind it.
    const torn = (t0, t1, hole, inner, fine) => { const a = p0.clone().addScaledVector(d, t0), e = p0.clone().addScaledVector(d, t1); if (t0 > from + 0.01) b.tube(mat, p0.clone().addScaledVector(d, from), a, r, { seg: 18 }); b.tube(shell, a, e, r, { hole, fine }); b.tube('dark', a, e, r * 0.94, inner ? { inside: true, hole: inner, seg: 20 } : { seg: 14 }); from = t1; bad.push([t0, t1]); };
    const angOf = (dir) => Math.atan2(dir.dot(v), dir.dot(UP)), outward = (tilt) => dirOut.clone().multiplyScalar(Math.cos(tilt)).add(V(0, Math.sin(tilt), 0)).normalize();
    if (holed && len > 4) {
      const t = rng.range(1.6, len - 1.6), dir = outward(p0.y - area.y > 2 ? rng.range(-0.25, -1.15) : rng.range(-0.35, 0.75)), ang = angOf(dir), L0 = t - 1.1, kind = rng.weighted({ ragged: 2.2, rip: 3, twin: 2.4, moth: 2.4 });
      const at = (dt, da, q) => ({ t: t - L0 + dt, ang: ang + da, ...q });
      const holes = kind === 'ragged' ? [at(0, 0, { size: rng.range(0.16, 0.23) })] : kind === 'rip' ? [at(0, 0, { size: 0.15, long: rng.range(2.2, 3.4), thin: 0.75, rot: rng.range(-0.35, 0.35) })] : kind === 'twin' ? [at(-0.2, 0.12, { size: 0.13 }), at(0.17, -0.25, { size: 0.11, long: 1.5 }), at(0.5, 0.3, { size: 0.045 })] : [at(0, 0, { size: 0.12, rot: 0.6, long: 1.3 }), ...Array.from({ length: 6 }, () => at(rng.range(-0.5, 0.5), rng.range(-0.8, 0.8), { size: rng.range(0.025, 0.06) }))];
      torn(L0, t + 1.1, holes, { t: 1.1, ang, size: 0.32, long: kind === 'rip' ? 1.6 : 1.1 }, 0.045);
      const two = kind === 'twin', pos = p0.clone().addScaledVector(d, t + (two ? 0.17 : 0)), look = two ? UP.clone().multiplyScalar(Math.cos(ang - 0.25)).addScaledVector(v, Math.sin(ang - 0.25)) : dir; c.spot = this.addSpot({ type: 'pipe', area, pos, face: look,  scale: r / 0.42, r: r + 0.15, high: p0.y - area.y > 2, axis: d.clone(), rad: r });
    } else if (len > 2.4 && rng.chance(0.42)) { // damage too small to hide in
      const t = rng.range(0.7, len - 1.7), ang = angOf(outward(rng.range(-1.3, 0.4))), kind = rng.pick(['dots', 'rips', 'dots', 'split']), hs = [], n = kind === 'dots' ? rng.int(2, 7) : kind === 'rips' ? rng.int(2, 3) : 1;
      for (let i = 0; i < n; i++) hs.push(kind === 'dots' ? { t: rng.range(0.15, 0.85), ang: ang + rng.range(-0.7, 0.7), size: rng.range(0.014, 0.045) } : kind === 'rips' ? { t: rng.range(0.25, 0.75), ang: ang + (i - 1) * 0.4 + rng.range(-0.1, 0.1), size: rng.range(0.04, 0.06), long: rng.range(2, 3.4), thin: 0.6, rot: rng.range(-0.5, 0.5) } : { t: 0.5, ang, size: 0.07, long: 4.2, thin: 0.5, rot: rng.range(-0.15, 0.15) });
      torn(t, t + 1, hs, null, 0.03); const h = hs[0], dr = UP.clone().multiplyScalar(Math.cos(h.ang)).addScaledVector(v, Math.sin(h.ang)); if (rng.chance(0.6) && area.room.id !== this.L.spawn) this.leaks.push({ p: p0.clone().addScaledVector(d, t + h.t).addScaledVector(dr, r + 0.01), d: dr, area, holes: hs.slice(0, 3).map((q) => { const e = UP.clone().multiplyScalar(Math.cos(q.ang)).addScaledVector(v, Math.sin(q.ang)); return [p0.clone().addScaledVector(d, t + q.t).addScaledVector(e, r + 0.01), e]; }) });
    }
    if (from < len - 0.01) b.tube(mat, p0.clone().addScaledVector(d, from), p1, r, { seg: 18 });
    if (rng.chance(0.4)) this.fur(p0.clone().addScaledVector(d, rng.range(0, Math.max(0.1, len - 1))), d, r, rng.pick(['mouldB', 'mouldG', 'mouldW'])); this.pipeRuns.push({ p0, d, len, r, area });
    for (let t = rng.range(0.4, 1.2); t < len; t += rng.range(2.4, 3.4)) { if (bad.some(([a, e]) => t > a - 0.06 && t < e + 0.06)) continue; this.flange(p0.clone().addScaledVector(d, t), d, r); }
    return c;
  }
  wallRuns() {
    const { b, rng, L } = this;
    for (const area of this.areas) {
      const r = area.room, zone = area.zone; b.zone = zone.key;
      if (r.kind === 'pool' && area.level === 1) continue;
      const top = (area.level || !r.dbl ? (area.level ? TOP : CEIL) : CEIL);
      const corridor = area.kind === 'corridor';
      const spawnRoom = r.id === L.spawn && area.level === 0;
      const sides = rng.shuffle([0, 1, 2, 3]);
      let big = 0, vents = 0; const late = [];
      for (const s of sides) {
        if (r.kind === 'pool' && s === L.pool.side) continue;
        const len = wallLen(r, s), n = sideNormal(s), out = V(n[0], 0, n[1]);
        const wp = (a, c, y) => { const q = wallPoint(r, s, a, c); return V(q[0], area.y + y, q[1]); };
        const doorsHere = area.doors.filter((d) => this.sideOf(r, d) === s);
        const dA = doorsHere.map((d) => (s < 2 ? d.pz - r.z0 : d.px - r.x0));
        area.tallBlock = area.tallBlock || new Set(); area.wallUsed = area.wallUsed || [];
        // big overhead pipe
        const pBig = ['pump', 'boiler', 'sewage', 'atrium', 'pool', 'corridor', 'vents'].includes(area.kind) ? 0.75 : 0.4;
        if (big < 2 && rng.chance(pBig) && len > 3 && !area.duct?.some((q) => q < 2 !== s < 2)) {
          const rad = rng.range(0.32, 0.46), y = Math.min(rng.range(2.95, 3.4), top - area.y - rad - 0.15);
          this.bigPipe(area, wp(0, rad + 0.28, y), wp(len, rad + 0.28, y), rad, out, !spawnRoom && rng.chance(0.26), rng.pick(['pipe', 'rust', 'rust', 'paintRed', 'pipeOld']));
          if (!spawnRoom && len > 3 && top - area.y - y - rad > 0.4 && rng.chance(0.3)) { const c = this.cols.at(-1); if (c.pipe && !c.spot) { const q = rng.range(0.7, len - 0.7); c.spot = this.addSpot({ type: 'nook', area, pos: wp(q, rad + 0.2, y + rad + 0.17), face: out.clone().multiplyScalar(0.75).add(V(0, -0.66, 0)).normalize(), r: 0.55, scale: 0.8, high: true, pose: 'lie', axis: wp(q < len / 2 ? 1 : 0, 0, 0).sub(wp(q < len / 2 ? 0 : 1, 0, 0)), low: 0.17, hang: 0.42 }); } }
          for (let a = 0.8; a < len; a += 2.8) { const A = wp(a, 0.1, y + rad + 0.1), Z = wp(a, rad * 2 + 0.4, y + rad + 0.1); b.tube('rust', A, Z, 0.03, { seg: 4 }); this.runs.push({ x0: Math.min(A.x, Z.x) - 0.03, x1: Math.max(A.x, Z.x) + 0.03, y0: A.y - 0.03, y1: A.y + 0.03, z0: Math.min(A.z, Z.z) - 0.03, z1: Math.max(A.z, Z.z) + 0.03 }); }
          big++; area.tallBlock.add(s);
        } else if (rng.chance(0.4) && !corridor && len > 3 && (() => { const A = wp(0, 0.2, 3.1), Z = wp(len, 0.8, 3.6); return this.clearBox(Math.min(A.x, Z.x), A.y, Math.min(A.z, Z.z), Math.max(A.x, Z.x), Z.y, Math.max(A.z, Z.z), 0.03, 'duct'); })()) { // square ventilation duct, never through a pipe; two of them may meet in a corner
          (area.duct ??= []).push(s);
          const y = 3.1, w = 0.6, A = wp(0, 0.2, y), Z = wp(len, 0.2 + w, y + 0.5);
          for (let a = 1.2; a < len; a += 1.6) { const m = wp(a, 0.5, 0), top = this.topAt(area, m.x, m.z); // hung from the ceiling, or stayed to the wall where the room is tall
            if (top < 5) for (const c of [0.24, 0.76]) { const q = wp(a, c, 0); b.tube('rust', wp(a, c, y + 0.52), wp(a, c, top), 0.014, { seg: 5 }); this.runs.push({ x0: q.x - 0.014, x1: q.x + 0.014, y0: q.y + y + 0.52, y1: q.y + top, z0: q.z - 0.014, z1: q.z + 0.014 }); }
            else { b.tube('rust', wp(a, WT, y - 0.03), wp(a, 0.83, y - 0.03), 0.02, { seg: 6 }); b.tube('rust', wp(a, WT, y + 1.15), wp(a, 0.8, y + 0.52), 0.014, { seg: 5 }); } }
          b.box('paint', Math.min(A.x, Z.x), A.y, Math.min(A.z, Z.z), Math.max(A.x, Z.x), Z.y, Math.max(A.z, Z.z));
          this.col(Math.min(A.x, Z.x), A.y, Math.min(A.z, Z.z), Math.max(A.x, Z.x), Z.y, Math.max(A.z, Z.z), 'duct', { noFloor: true });
          if (!spawnRoom && rng.chance(0.4)) { const q = rng.pick([0.7, len - 0.7]); this.cols.at(-1).spot = this.addSpot({ type: 'nook', area, pos: wp(q, 0.46, y + 0.71), face: out.clone().multiplyScalar(0.75).add(V(0, -0.66, 0)).normalize(), r: 0.6, scale: 0.85, high: true, pose: 'lie', axis: wp(q < len / 2 ? 1 : 0, 0, 0).sub(wp(q < len / 2 ? 0 : 1, 0, 0)), low: 0.21, hang: 0.34 }); }
          for (let a = 1.2; a < len; a += 1.6) { const p0 = wp(a - 0.03, 0.17, y - 0.03), p1 = wp(a + 0.03, 0.23 + w, y + 0.53); b.box('rust', Math.min(p0.x, p1.x), p0.y, Math.min(p0.z, p1.z), Math.max(p0.x, p1.x), p1.y, Math.max(p0.z, p1.z)); }
          area.tallBlock.add(s);
        }
        // bundle of small pipes, some dropping to the floor
        if (rng.chance(0.75)) {
          const cnt = rng.int(2, 5), y0 = Math.min(rng.range(2.5, 2.7), 3.12 - cnt * 0.12), m = rng.pick(['pipe', 'rust', 'paintRed']);
          { const A = wp(0, 0.14, y0 - 0.05), Z = wp(len, 0.26, y0 + cnt * 0.12 - 0.07); this.runs.push({ x0: Math.min(A.x, Z.x), x1: Math.max(A.x, Z.x), y0: A.y, y1: Z.y, z0: Math.min(A.z, Z.z), z1: Math.max(A.z, Z.z) }); }
          for (let i = 0; i < cnt; i++) b.tube(i === 1 ? m : 'rust', wp(0, 0.2, y0 + i * 0.12), wp(len, 0.2, y0 + i * 0.12), rng.range(0.025, 0.05), { seg: 8 });
          for (let i = 0; i < 2; i++) {
            const a = rng.range(0.4, len - 0.4); if (dA.some((d) => Math.abs(d - a) < 1.1)) continue;
            const vl = rng.chance(0.27), gg = rng.chance(0.24), lk = rng.chance(0.14) && !spawnRoom ? [rng.range(0.4, 2.1), rng.range(-1, 1)] : null;
            late.push(() => { // where it was meant to go, or else the first spot on this wall where neither pipe, valve nor gauge is inside anything
              const box = (q, c0, c1, h, l, u) => { const A = wp(q - h, c0, 0), Z = wp(q + h, c1, 0), [x0, z0, x1, z1] = minmax(A, Z); return this.clearBox(x0, area.y + l, z0, x1, area.y + u, z1, 0); };
              const fit = (q) => { if (dA.some((d) => Math.abs(d - q) < 1.1) || area.wallUsed.some(([w, e, c]) => w === s && c < len && Math.abs(e - q) < c + 0.22) || !box(q, 0.15, 0.25, 0.05, 0.02, y0 - 0.08) || (gg && !box(q, 0.26, 0.31, 0.1, 1.59, 1.81))) return 0; return vl ? [1.15, 1.37].find((y) => box(q, 0.27, 0.4, 0.16, y - 0.16, y + 0.16)) : 1; };
              const a1 = fit(a) ? a : rng.side(() => { for (let k = 0; k < 60; k++) { const q = rng.range(0.4, len - 0.4); if (fit(q)) return q; } }); if (a1 === undefined) return; const vy = fit(a1);
              b.tube(m, wp(a1, 0.2, 0), wp(a1, 0.2, y0), 0.045, { seg: 8 }); b.torus('rust', wp(a1, 0.2, 0.05), UP, 0.05, 0.03, 10); { const q = wp(a1, 0.2, 0); this.post(q.x, area.y, q.z, 0.05, area.y + y0, 'pipe'); } area.wallUsed.push([s, a1, 0.2]);
              if (vl) { b.tube('rust', wp(a1, 0.2, vy), wp(a1, 0.36, vy), 0.018, { seg: 6 }); this.valve(area, wp(a1, 0.34, vy), out, 0.13); }
              if (gg) { b.tube('pipe', wp(a1, 0.22, 1.7), wp(a1, 0.27, 1.7), 0.09, { seg: 16 }); this.gauge(area, wp(a1, 0.274, 1.7), out, 0.13); }
              if (lk) { const [y, g] = lk, a = a1, u = V().crossVectors(UP, out), dr = out.clone().multiplyScalar(Math.cos(g)).addScaledVector(u, Math.sin(g)); this.leaks.push({ p: wp(a, 0.2, y).addScaledVector(dr, 0.05), d: dr, area }); b.torus('dark', wp(a, 0.2, y).addScaledVector(dr, 0.043), dr, 0.012, 0.006, 8); }
            });
          }
        }
        // low big pipe on a wall without doors
        if (!doorsHere.length && len > 6 && !corridor && Math.min(r.w, r.h) > 1 && rng.chance(0.42) && !(r.kind === 'pool')) {
          const rad = rng.range(0.38, 0.5), cells = this.rectCells(area, ...minmax(wp(0, 0.1, 0), wp(len, 1.35, 0)));
          if (cells.every((i) => area.occ[i] !== 1)) {
            const old = cells.map((i) => area.occ[i]); cells.forEach((i) => (area.occ[i] = 1));
            if (this.connected(area)) { this.bigPipe(area, wp(0, rad + 0.25, rad + 0.14), wp(len, rad + 0.25, rad + 0.14), rad, out, !spawnRoom && rng.chance(0.4), rng.pick(['rust', 'pipe', 'paint', 'pipeOld'])); area.tallBlock.add(s); area.wallUsed.push([s, len / 2, len]); continue; }
            cells.forEach((i, k) => (area.occ[i] = old[k]));
          }
        }
        // vent boxes with a grille
        if (vents < 2 && !spawnRoom && rng.chance(0.135)) vents++;
      }
      // pipe across the room
      const dX = area.duct?.some((q) => q < 2), dZ = area.duct?.some((q) => q > 1); // it runs alongside a square duct, never into one
      if (!corridor && rng.chance(0.5) && r.kind !== 'atrium' && r.kind !== 'pool' && !(dX && dZ)) {
        const alongX = dX ? false : dZ ? true : rng.chance(0.5), rad = rng.range(0.2, 0.36), y = top - rad - 0.28;
        if (alongX) { const z = rng.range(r.z0 + 1.6, r.z1 - 1.6); this.bigPipe(area, V(r.x0, y, z), V(r.x1, y, z), rad, V(0, 0, rng.sign()), !spawnRoom && rad > 0.29 && rng.chance(0.22), rng.pick(['rust', 'pipe'])); } else { const x = rng.range(r.x0 + 1.6, r.x1 - 1.6); this.bigPipe(area, V(x, y, r.z0), V(x, y, r.z1), rad, V(rng.sign(), 0, 0), !spawnRoom && rad > 0.29 && rng.chance(0.22), rng.pick(['rust', 'pipe'])); }
      }
      for (const put of late) put();
      // the vent boxes, once every pipe of this room is up
      for (let k = 0; k < vents; k++) { const hi = rng.chance(0.5); for (let t = 0; t < 24; t++) {
        const s = rng.int(0, 3), len = wallLen(r, s), a = rng.range(1, len - 1), n = sideNormal(s), wp = (u, c, y) => { const q = wallPoint(r, s, u, c); return V(q[0], area.y + y, q[1]); }; if (r.kind === 'pool' && s === L.pool.side) continue;
        if (area.doors.some((d) => this.sideOf(r, d) === s && Math.abs((s < 2 ? d.pz - r.z0 : d.px - r.x0) - a) < 1.6) || area.wallUsed.some(([q, u, c]) => q === s && Math.abs(u - a) < c + 0.5)) continue;
        if (this.vent(area, s, a, hi && t < 14 ? 2.75 : 0, V(n[0], 0, n[1]), wp)) { area.wallUsed.push([s, a, 0.55]); break; }
      } }
      // ceiling beams
      if (!r.dbl) for (let i = 1; i < r.w; i++) { const x = r.x0 + i * C; b.box('rust', x - 0.07, top - 0.2, r.z0, x + 0.07, top, r.z1, 'T'); this.runs.push({ x0: x - 0.07, x1: x + 0.07, y0: top - 0.2, y1: top, z0: r.z0, z1: r.z1 }); }
    }
    // caved-in floors and ceiling recesses decided earlier
    for (const h of this.caves) this.cavern(h);
    for (const h of this.ceilHoles.values()) {
      const top = h.area.level ? TOP : CEIL;
      b.zone = h.area.zone.key;
      for (const s of [-1, 1]) if (rng.chance(0.8)) { const x = h.x + s * 0.24, r = h.area.room, z0 = Math.max(h.z - 1.6, r.z0), z1 = Math.min(h.z + 1.6, r.z1); b.tube('rust', V(x, top - 0.14, z0), V(x, top - 0.14, z1), 0.075, { seg: 10 }); this.runs.push({ x0: x - 0.075, x1: x + 0.075, y0: top - 0.22, y1: top - 0.06, z0, z1 }); }
      this.addSpot({ type: 'ceiling', area: h.area, pos: V(h.x, top + 0.38, h.z), face: V(0, -1, 0), r: 0.6 });
    }
    this.poolSpot();
  }
  valve(area, p, out, R) {
    const parts = [new THREE.TorusGeometry(R, R * 0.14, 6, 18)]; for (let i = 0; i < 3; i++) { const q = new THREE.CylinderGeometry(R * 0.09, R * 0.09, R * 2, 5); q.rotateZ((i * Math.PI) / 3); parts.push(q); } parts.push(new THREE.SphereGeometry(R * 0.22, 8, 6));
    const m = new THREE.Mesh(mergeGeometries(parts), this.b.clean.has(area.zone.key) ? mats.dOld : mats.dRed); m.position.copy(p); m.lookAt(p.clone().add(out)); m.castShadow = true; this.group.add(m); this.valves.push({ p: p.clone(), out: out.clone(), m, area, open: true }); this.keep(p, out, R * 1.14, 0.04);
  }
  // Nothing else is put where a wheel or a dial is.
  keep(p, out, R, d) { const x = Math.abs(out.z) * R + Math.abs(out.x) * d, z = Math.abs(out.x) * R + Math.abs(out.z) * d; this.runs.push({ x0: p.x - x, x1: p.x + x, y0: p.y - R, y1: p.y + R, z0: p.z - z, z1: p.z + z, valve: true }); }
  // How high a thin upright pipe gets from here before it meets something.
  climb(p, r, y1) { let y = p.y; while (y + 0.05 < y1 && this.clearBox(p.x - r, y + 0.01, p.z - r, p.x + r, y + 0.05, p.z + r, 0)) y += 0.05; return y + 0.05 < y1 ? y + 0.03 : y1; }
  gauge(area, p, out, R) {
    const g = new THREE.Group(), f = new THREE.Mesh(new THREE.CircleGeometry(R * 0.5, 20), mats.gaugeB), n = new THREE.Mesh(new THREE.BoxGeometry(R * 0.05, R * 0.4, 0.004).translate(0, R * 0.17, 0), mats.red); n.position.z = 0.006; g.add(f, n); g.position.copy(p); g.lookAt(p.clone().add(out)); this.group.add(g);
    this.gauges.push({ p: p.clone(), out: out.clone(), n, area, v: 1 }); n.rotation.z = 0.2; this.keep(p, out, 0.09, 0.03);
  }
  sideOf(r, d) { return d.axis === 'x' ? (Math.abs(d.px - r.x1) < 0.01 ? 1 : 0) : Math.abs(d.pz - r.z1) < 0.01 ? 3 : 2; }
  vent(area, s, a, y, out, wp) {
    const { b, rng } = this, w = 0.9, h = 0.72, d = 0.72;
    const A = wp(a - w / 2, WT, y), Z = wp(a + w / 2, WT + d, y + h), [x0, z0, x1, z1] = minmax(A, Z); if (!this.clearBox(x0, y > 2 ? A.y - 0.45 : A.y + 0.12, z0, x1, Z.y, z1, 0.1)) return null;
    if (y < 2) {
      const cells = this.rectCells(area, x0, z0, x1, z1);
      if (cells.some((i) => area.occ[i])) return null;
      cells.forEach((i) => (area.occ[i] = 1));
      if (!this.connected(area)) { cells.forEach((i) => (area.occ[i] = 0)); return null; }
    }
    const front = { 0: 'E', 1: 'W', 2: 'S', 3: 'N' }[s];
    b.zone = area.zone.key;
    const kind = y > 2 ? 'metal' : rng.weighted({ metal: 3, wood: 3, cage: 2.4 }); b.box(kind === 'wood' ? 'wood' : kind === 'cage' ? 'grate' : 'paint', x0, A.y, z0, x1, Z.y, z1, front + (kind === 'cage' ? 'B' : ''));
    const i = 0.03, inner = { 0: 'x1', 1: 'x0', 2: 'z1', 3: 'z0' }[s];
    const g = { x0: x0 + i, x1: x1 - i, z0: z0 + i, z1: z1 - i }; g[inner] = { x0, x1, z0, z1 }[inner];
    if (kind !== 'cage') { this.holeSides('dark', g, A.y + i, Z.y - i, [1, 0, 3, 2][s]); b.quad('dark', V(x0, Z.y - i, z0), V(x1 - x0, 0, 0), V(0, 0, z1 - z0)); } else for (const Y of [A.y + 0.015, Z.y - 0.015]) { b.tube('rust', V(x0, Y, z0), V(x1, Y, z0), 0.016, { seg: 5 }); b.tube('rust', V(x0, Y, z1), V(x1, Y, z1), 0.016, { seg: 5 }); b.tube('rust', V(x0, Y, z0), V(x0, Y, z1), 0.016, { seg: 5 }); b.tube('rust', V(x1, Y, z0), V(x1, Y, z1), 0.016, { seg: 5 }); }
    b.quad('dark', V(x0, A.y + i, z1), V(x1 - x0, 0, 0), V(0, 0, z0 - z1));
    let cover; if (kind === 'wood') { const l = []; for (let k = 0; k < 5; k++) l.push(boxUV(w * rng.range(0.96, 1), h / 5 - rng.range(0.012, 0.03), 0.018).rotateZ(rng.range(-0.02, 0.02)).translate(0, -h / 2 + (k + 0.5) * (h / 5), 0)); for (const s of [-1, 1]) l.push(boxUV(0.07, h * 0.98, 0.02).translate(s * w * 0.4, 0, 0.019)); cover = new THREE.Mesh(mergeGeometries(l), mats.dWood); cover.receiveShadow = true; } else { cover = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mats.dGrate);
    const uv = cover.geometry.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getY(k) * 1.4, uv.getX(k) * 0.9); }
    cover.position.copy(wp(a, WT + d + 0.005, y + h / 2)); cover.lookAt(cover.position.clone().add(out)); cover.castShadow = true;
    this.group.add(cover);
    if (y > 2) { // held up by two brackets on the wall, and by rods where the ceiling is near
      const top = this.topAt(area, (x0 + x1) / 2, (z0 + z1) / 2); for (const e of [-0.33, 0.33]) { b.tube('rust', wp(a + e, WT, y - 0.02), wp(a + e, WT + d - 0.04, y - 0.02), 0.022, { seg: 6 }); b.tube('rust', wp(a + e, WT, y - 0.42), wp(a + e, WT + d - 0.12, y - 0.02), 0.018, { seg: 6 }); if (top < 5) b.tube('rust', wp(a + e, WT + d - 0.08, y + h - 0.01), wp(a + e, WT + d - 0.08, top), 0.014, { seg: 5 }); }
    }
    const c = this.col(x0, A.y, z0, x1, Z.y, z1, kind === 'wood' ? 'wood' : 'duct', { noFloor: y > 2 }); if (y < 2) (this.boxes ??= []).push({ cover, h, area, n: out.clone(), f: wp(a, WT + d + 0.22, 0) });
    c.spot = this.addSpot({ type: 'vent', area, pos: wp(a, WT + d * 0.5, y + h * 0.42), face: out.clone(), cover, r: 0.55, high: y > 2, solid: kind === 'wood' });
    return c.spot;
  }
  // Where the upper floor came down: broken slab, bent rebar, and sometimes a few boards to cross on.
  cavern(h) {
    const { b, rng } = this, a = h.area, low = this.zones.get(a.room.id * 2), y = a.y, W = h.x1 - h.x0; b.zone = a.zone.key;
    const edge = () => { const i = rng.int(0, 27), [o, q] = this.edgePt(h, i, y); return { o, q, n: V(h.x - q.x, 0, h.z - q.z).normalize() }; };
    for (let i = 0; i < 9; i++) { const { q, n } = edge(), p = q.clone().addScaledVector(n, -0.05).setY(y - rng.range(0.1, 0.24)), e = p.clone().addScaledVector(n, rng.range(0.12, 0.42)).add(V(0, rng.range(-0.32, 0.03), 0)), m = p.clone().lerp(e, 0.55).add(V(0, 0.05, 0)); b.tube('rust', p, m, 0.008, { seg: 5 }); b.tube('rust', m, e, 0.008, { seg: 5 }); }
    for (let i = 0; i < 16; i++) { const { q, n } = edge(), k = rng.range(0.06, 0.24); b.boxAt('concrete', q.x - n.x * rng.range(-0.04, 0.3), y + 0.012, q.z - n.z * rng.range(-0.04, 0.3), k, rng.range(0.02, 0.06), k * 0.7, rng.range(0, 3), rng.range(-0.2, 0.2)); }
    const cracks = (yy, up) => { for (let i = 0; i < 6; i++) { const { o, n } = edge(), k = rng.range(0.6, 1), p = o.clone().addScaledVector(n, -k * 0.42); if (p.x > a.room.x0 + 0.3 && p.x < a.room.x1 - 0.3 && p.z > a.room.z0 + 0.3 && p.z < a.room.z1 - 0.3) b.decal('crack', p.setY(yy), V(0, up, 0), n.clone().applyAxisAngle(UP, rng.range(-0.4, 0.4)), k, k); } }; cracks(y + 0.006, 1);
    const planks = rng.chance(0.68), cave = h.kind === 'cave';
    if (planks) {
      const alongX = rng.chance(0.5), n = rng.int(3, 5), g = new THREE.Group(), pw = rng.range(0.17, 0.24), gap = rng.range(0.02, 0.07), tot = n * (pw + gap), c0 = rng.range(-1, 1) * Math.max(0, W / 2 - tot / 2 - 0.1);
      for (let i = 0; i < n; i++) { const m = new THREE.Mesh(boxUV(alongX ? W + rng.range(0.3, 0.8) : pw, 0.035, alongX ? pw : W + rng.range(0.3, 0.8)), mats.dWood), o = c0 - tot / 2 + (i + 0.5) * (pw + gap); m.position.set(h.x + (alongX ? rng.range(-0.1, 0.1) : o), y + 0.02 + (i % 2) * 0.004, h.z + (alongX ? o : rng.range(-0.1, 0.1))); m.rotation.y = rng.range(-0.06, 0.06); m.castShadow = m.receiveShadow = true; g.add(m); }
      this.group.add(g); const weak = { kind: 'floor', mesh: g, cols: [], strength: rng.chance(0.45) ? rng.range(0.35, 1.1) : 9e9, load: 0 }, q = tot / 2; weak.cols.push(alongX ? this.col(h.x0, y - 0.03, h.z + c0 - q, h.x1, y + 0.035, h.z + c0 + q, 'wood', { weak: weak.strength > 1e9 ? null : weak }) : this.col(h.x + c0 - q, y - 0.03, h.z0, h.x + c0 + q, y + 0.035, h.z1, 'wood', { weak: weak.strength > 1e9 ? null : weak })); h.boards = weak; if (weak.strength < 1e9) this.weak.push(weak);
    }
    if (cave) { // rubble to climb out on, and the hanging slab seen from the room below
      const cx = rng.sign(), cz = rng.sign(), x = h.x + cx * (W / 2 - 0.3), z = h.z + cz * (W / 2 - 0.3); b.boxAt('concrete', x, h.lo + 0.2, z, 0.62, 0.44, 0.62, rng.range(-0.2, 0.2)); this.col(x - 0.3, h.lo, z - 0.3, x + 0.3, h.lo + 0.42, z + 0.3, 'concrete');
      for (let i = 0; i < 26; i++) { const k = rng.range(0.06, 0.26); b.boxAt(rng.chance(0.85) ? 'concrete' : 'wood', h.x + rng.range(-0.46, 0.46) * W, h.lo + k * 0.3, h.z + rng.range(-0.46, 0.46) * W, k * 1.3, k, k, rng.range(0, 3), rng.range(-0.6, 0.6), rng.range(-0.5, 0.5)); }
      if (low) { b.zone = low.key; const e = 0.1; b.box('concrete', h.x0 - e, h.lo - 0.16, h.z0 - e, h.x1 + e, CEIL, h.z1 + e, 'T'); for (let i = 0; i < 22; i++) { const s = rng.int(0, 3), u = rng.range(-0.5, 0.5) * W, o = W / 2 + 0.12, k = rng.range(0.2, 0.6); b.boxAt('concrete', h.x + (s < 2 ? (s ? o : -o) : u), rng.range(h.lo - 0.2, CEIL - 0.1), h.z + (s < 2 ? u : s === 2 ? o : -o), k, k * 0.7, k * 0.6, rng.range(0, 3), rng.range(-0.8, 0.8), rng.range(-0.8, 0.8)); } for (let i = 0; i < 8; i++) { const p = V(h.x + rng.range(-0.5, 0.5) * W, h.lo - 0.12, h.z + rng.range(-0.5, 0.5) * W); b.tube('rust', p, p.clone().add(V(rng.range(-0.2, 0.2), rng.range(-0.5, -0.15), rng.range(-0.2, 0.2))), 0.008, { seg: 5 }); } b.decal('crack', V(h.x, CEIL - 0.006, h.z), V(0, -1, 0), V(0, 0, 1), W * 1.9, W * 1.9); }
      const f = V(-cx * 0.35, 0.94, -cz * 0.35).normalize(), c = this.cols.find((q) => q.y1 === h.lo && q.x0 < h.x && q.x1 > h.x && q.z0 < h.z && q.z1 > h.z), sp = this.addSpot({ type: 'cave', area: a, pos: V(h.x - cx * 0.35, h.lo + 0.36, h.z - cz * 0.35), face: f, r: 0.75, scale: 0.9, cover: h.boards ? h.boards.mesh : null, coverCol: h.boards ? h.boards.cols[0] : null }); if (c) c.spot = sp; if (h.boards) h.boards.cols[0].spot = sp;
    } else if (low) { // what fell lies in a heap below
      b.zone = low.key; for (let i = 0; i < 30; i++) { const k = rng.range(0.07, 0.42), t = rng.range(0, 6.28), d = rng.f() ** 1.4 * W * 0.75; b.boxAt(rng.chance(0.86) ? 'concrete' : 'wood', h.x + Math.cos(t) * d, k * 0.25 + Math.max(0, 0.22 - d * 0.25), h.z + Math.sin(t) * d, k * 1.4, k * 0.7, k, rng.range(0, 3), rng.range(-0.5, 0.5), rng.range(-0.5, 0.5)); } cracks(CEIL - 0.006, -1); for (let i = 0; i < 6; i++) { const { q } = edge(); b.tube('rust', q.clone().setY(CEIL + 0.05), q.clone().add(V(rng.range(-0.1, 0.1), 0, rng.range(-0.1, 0.1))).setY(CEIL - rng.range(0.2, 0.7)), 0.008, { seg: 5 }); }
    }
  }
  poolSpot() {
    const { b, L, rng } = this, p = L.pool, area = this.areas.find((a) => a.room.id === p.room && a.level === 0);
    b.zone = area.zone.key;
    for (const k of [0, 1]) {
      const z = rng.range(p.z0 + 2, p.z1 - 3), y = rng.range(-1.5, -2.9), x = k ? p.x1 : p.x0, s = k ? -1 : 1, r = 0.42;
      b.tube('rust', V(x, y, z), V(x + s * 0.7, y, z), r, { seg: 20 }); b.tube('dark', V(x, y, z), V(x + s * 0.7, y, z), r * 0.93, { seg: 20, inside: true });
      b.torus('rust', V(x + s * 0.7, y, z), V(1, 0, 0), r, 0.06, 20);
      const cover = new THREE.Group();
      for (let i = -2; i <= 2; i++) { const l = Math.sqrt(1 - (i / 2.9) ** 2) * r * 2, m = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, l, 6), mats.dRust); m.position.set(x + s * 0.7, y, z + i * 0.14); cover.add(m); }
      this.group.add(cover);
      const c = this.col(k ? x - 0.7 : x, y - r, z - r, k ? x : x + 0.7, y + r, z + r, 'pipe');
      c.spot = this.addSpot({ type: 'drain', area, pos: V(x + s * 0.32, y, z), face: V(s, 0, 0), cover, r: 0.55 });
    }
  }

  // ---- machinery and furniture ---------------------------------------------------------
  frame(p) {
    const { b } = this, R = p.rot, y = p.y;
    const t = (x, z) => (R === 0 ? [x, z] : R === 1 ? [z, -x] : R === 2 ? [-x, -z] : [-z, x]);
    const pt = (x, yy, z) => { const q = t(x, z); return V(p.x + q[0], y + yy, p.z + q[1]); };
    const dir = (x, yy, z) => { const q = t(x, z); return V(q[0], yy, q[1]); };
    return {
      pt, dir, yaw: (R * Math.PI) / 2,
      box: (m, x0, y0, z0, x1, y1, z1, sk) => { const a = pt(x0, y0, z0), c = pt(x1, y1, z1), [ax, az, bx, bz] = minmax(a, c); b.box(m, ax, a.y, az, bx, c.y, bz, sk); },
      tube: (m, a, c, r, o) => b.tube(m, pt(...a), pt(...c), r, o),
      torus: (m, c, n, r, q, s) => b.torus(m, pt(...c), dir(...n), r, q, s),
      col: (x0, y0, z0, x1, y1, z1, m = 'metal', e) => { const a = pt(x0, y0, z0), c = pt(x1, y1, z1), [ax, az, bx, bz] = minmax(a, c); return this.col(ax, a.y, az, bx, c.y, bz, m, e); },
      decal: (m, c, n, w, h) => b.decal(m, pt(...c), dir(...n), UP, w, h),
      surf: (x, yy, z) => this.surfaces.push({ p: pt(x, yy, z), area: p.area }),
    };
  }
  furnish() {
    const { rng, b, L } = this;
    const sets = {
      pump: ['pump', 'pump', 'pump', 'tank', 'barrels', 'cabinet', 'pump', 'crates'],
      boiler: ['boiler', 'boiler', 'tank', 'pump', 'barrels', 'crates', 'cabinet'],
      storage: ['shelf', 'shelf', 'crates', 'shelf', 'barrels', 'crates', 'lockers', 'shelf', 'crates'],
      lab: ['bench', 'shelf', 'desk', 'tank', 'bench', 'cabinet', 'barrels'],
      electrical: ['cabinet', 'cabinet', 'cabinet', 'console', 'cabinet', 'crates', 'cabinet'],
      sewage: ['tank', 'pump', 'barrels', 'tank', 'crates', 'barrels'],
      chemical: ['tank', 'barrels', 'barrels', 'shelf', 'tank', 'bench', 'barrels'],
      workshop: ['bench', 'bench', 'shelf', 'crates', 'lockers', 'pump', 'desk'],
      waste: ['barrels', 'barrels', 'crates', 'barrels', 'tank', 'barrels'],
      control: ['console', 'console', 'desk', 'cabinet', 'cabinet', 'lockers'],
      bunk: ['bed', 'bed', 'lockers', 'bed', 'desk', 'lockers', 'bed'],
      office: ['desk', 'desk', 'shelf', 'lockers', 'desk', 'shelf'],
      vents: ['tank', 'cabinet', 'crates', 'pump'],
      corridor: ['lockers', 'barrels', 'crates', 'cabinet'],
      atrium: ['crates', 'barrels', 'pump', 'cabinet', 'crates', 'lockers', 'tank', 'barrels'],
      pool: ['lockers', 'pump', 'crates', 'barrels', 'lockers'],
    };
    for (const a of this.areas) {
      b.zone = a.zone.key;
      const cells = a.room.w * a.room.h, list = sets[a.kind] || sets.storage;
      let n = Math.min(list.length, Math.round(cells * 0.75) + 1);
      if (a.room.dbl) n = a.level ? (a.room.kind === 'pool' ? 1 : 5) : 6; if (a.zone.is === 'secret') continue; if (a.zone.bare) n = Math.min(n, 1); if (a.zone.is === 'drowned') n = Math.min(n, 2);
      for (let i = 0; i < n; i++) this['p_' + list[i % list.length]](a);
      this.debris(a, a.zone.bare ? 2 : a.room.dbl ? 26 : 6 + cells * 2);
    }
  }
  p_pump(a) {
    const p = this.place(a, 2.4, 1.2, { wall: this.rng.chance(0.4), h: 2.3 }); if (!p) return;
    const f = this.frame(p), { rng, b } = this;
    f.box('concrete', -1.15, 0, -0.5, 1.15, 0.18, 0.5, 'B');
    f.box('rust', -1.05, 0.18, -0.36, 1.05, 0.28, 0.36, 'B');
    f.tube('paint', [-0.95, 0.66, 0], [0.05, 0.66, 0], 0.33, { seg: 20, caps: true });
    for (let i = 0; i < 7; i++) f.torus('paint', [-0.85 + i * 0.13, 0.66, 0], [1, 0, 0], 0.34, 0.017, 20);
    f.box('paint', -0.7, 0.98, -0.14, -0.35, 1.14, 0.14);
    f.tube('pipe', [0.05, 0.66, 0], [0.42, 0.66, 0], 0.07);
    f.tube('rust', [0.42, 0.72, 0], [0.8, 0.72, 0], 0.42, { seg: 22, caps: true }); f.torus('rust', [0.61, 0.72, 0], [1, 0, 0], 0.42, 0.07, 22);
    f.tube('pipe', [0.8, 0.72, 0], [1.12, 0.72, 0], 0.16); this.flange(f.pt(0.98, 0.72, 0), f.dir(1, 0, 0), 0.16);
    f.tube('pipe', [0.61, 1.1, 0], [0.61, 2.2, 0], 0.13, { caps: true }); this.flange(f.pt(0.61, 1.35, 0), UP, 0.13);
    this.valve(a, f.pt(0.61, 1.75, 0.24), f.dir(0, 0, 1), 0.17); f.tube('rust', [0.61, 1.75, 0], [0.61, 1.75, 0.25], 0.025);
    if (p.wall) { f.tube('pipe', [0.61, 2.1, 0], [0.61, 2.1, -0.665], 0.11); this.flange(f.pt(0.61, 2.1, -0.6), f.dir(0, 0, 1), 0.11); } else this.riser(a, 'pipe', f.pt(0.61, 0, 0), 2.1, 0.13); // into the wall behind, or up to the ceiling
    f.col(-1.1, 0, -0.45, 1.15, 1.1, 0.45, 'metal'); f.col(0.45, 1.1, -0.15, 0.77, 2.25, 0.15, 'pipe');
    if (rng.chance(0.4)) { // still turning after all this time
      const w = new THREE.Group(), rim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 18), mats.dRust); w.add(rim);
      for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.02), mats.dRust); s.rotation.z = (i * Math.PI) / 3; w.add(s); }
      w.position.copy(f.pt(-1.02, 0.66, 0)); w.rotation.y = f.yaw + Math.PI / 2; this.group.add(w);
      const sp = rng.range(2, 6); this.anims.push((dt) => (w.rotation.z += dt * sp));
      this.sounds.push({ type: 'pump', pos: f.pt(0, 0.7, 0), rate: rng.range(0.8, 1.5), vol: 0.5 });
    }
  }
  p_boiler(a) {
    const p = this.place(a, 3.3, 1.8, { wall: this.rng.chance(0.5), h: 2.6 }); if (!p) return this.p_tank(a);
    const f = this.frame(p), { b } = this;
    f.box('concrete', -1.6, 0, -0.75, 1.6, 0.14, 0.75, 'B');
    for (const x of [-1.05, 1.05]) f.box('rust', x - 0.12, 0.14, -0.6, x + 0.12, 0.62, 0.6, 'B');
    f.tube('rust', [-1.45, 1.12, 0], [1.45, 1.12, 0], 0.74, { seg: 28, caps: true });
    for (const x of [-1.4, -0.5, 0.4, 1.35]) f.torus('pipe', [x, 1.12, 0], [1, 0, 0], 0.745, 0.028, 28);
    f.tube('paint', [1.45, 1.12, 0], [1.53, 1.12, 0], 0.5, { seg: 22, caps: true }); f.box('rust', 1.5, 0.95, -0.2, 1.57, 1.3, 0.2);
    this.riser(a, 'pipe', f.pt(-0.7, 0, 0), 1.8, 0.17); this.flange(f.pt(-0.7, 2.1, 0), UP, 0.17);
    f.tube('pipe', [0.6, 1.8, 0], [0.6, 2.5, 0], 0.08); f.torus('paintRed', [0.6, 2.52, 0], [0, 1, 0], 0.15, 0.02, 16);
    b.decal('gauge', f.pt(0.95, 1.55, 0.62), f.dir(0, 0.35, 0.94).normalize(), UP, 0.22, 0.22);
    { const c = f.col(-1.55, 0, -0.75, 1.6, 1.85, 0.75, 'tank'); this.nook(a, c, f, [0.05, 2.02, -0.3], [0, -0.15, 1], 0.9, 0.4, { pose: 'lie', axis: [1, 0, 0], low: 0.16 }); }
    this.sounds.push({ type: 'rumble', pos: f.pt(0, 1, 0), vol: 0.4 });
  }
  p_tank(a) {
    const p = this.place(a, 1.7, 1.7, { h: 3.4 }); if (!p) return;
    const { rng, b } = this, r = rng.range(0.62, 0.78), h = rng.range(2.1, 2.7), f = this.frame(p), holed = a.room.id !== this.L.spawn && rng.chance(0.28);
    const mat = rng.pick(['rust', 'paint', 'paintYellow', 'rust']), c = f.pt(0, 0, 0);
    b.tube('rust', c.clone(), c.clone().setY(c.y + 0.12), r + 0.07, { seg: 24, caps: true });
    const col = this.post(p.x, a.y, p.z, r, a.y + h, 'tank');
    if (holed) {
      const t = rng.range(0.55, 1.75), ang = rng.range(0, 6.283), d = V(Math.cos(ang), 0, 0), bz = V().crossVectors(UP, V(1, 0, 0)); d.addScaledVector(bz, Math.sin(ang));
      b.tube('shell', c.clone().setY(c.y + 0.1), c.clone().setY(c.y + h), r, { hole: { t, ang, size: rng.range(0.15, 0.24) } });
      b.tube('dark', c.clone().setY(c.y + 0.1), c.clone().setY(c.y + h), r * 0.97, { inside: true, hole: { t, ang, size: 0.27 }, seg: 20 });
      b.disc('dark', c.clone().setY(c.y + h - 0.02), V(0, -1, 0), r); b.disc('dark', c.clone().setY(c.y + 0.13), UP, r);
      col.spot = this.addSpot({ type: 'tank', area: a, pos: V(p.x, a.y + 0.1 + t, p.z).addScaledVector(d, r * 0.42), face: d, r: 0.55 });
    } else b.tube(mat, c.clone().setY(c.y + 0.1), c.clone().setY(c.y + h), r, { seg: 24 });
    b.tube(holed ? 'rust' : mat, c.clone().setY(c.y + h), c.clone().setY(c.y + h + 0.28), r, { seg: 24, r1: 0.16 });
    for (const y of [0.35, h * 0.5, h - 0.05]) if (!holed || Math.abs(y - 0.7) > 0) b.torus('pipe', c.clone().setY(c.y + y), UP, r + 0.005, 0.02, 26);
    this.riser(a, 'pipe', c, h + 0.2, 0.11);
    if (rng.chance(0.5)) f.decal(rng.pick(['signTox', 'signRad', 'signVolt']), [0, 1.7, r + 0.015], [0, 0, 1], 0.36, 0.36);
  }
  p_lockers(a) {
    const n = this.rng.int(2, 4), w = 0.5, p = this.place(a, n * w + 0.05, 0.55, { wall: true }); if (!p) return;
    const { rng, b } = this, f = this.frame(p), hide = a.room.id !== this.L.spawn && rng.chance(0.38) ? rng.int(0, n - 1) : -1, H1 = 1.92, W = w - 0.02, skin = this.b.clean.has(a.zone.key) ? mats.dDoor2 : mats.dPaint;
    for (let i = 0; i < n; i++) {
      const x0 = -n * w / 2 + i * w, x1 = x0 + W, m = 'paint'; f.box('rust', x0 + 0.01, 0, -0.24, x1 - 0.01, 0.05, 0.2);
      f.box(m, x0, 0.05, -0.25, x0 + 0.02, H1, 0.24); f.box(m, x1 - 0.02, 0.05, -0.25, x1, H1, 0.24); f.box(m, x0 + 0.02, H1 - 0.02, -0.25, x1 - 0.02, H1, 0.24); f.box(m, x0 + 0.02, 0.05, -0.25, x1 - 0.02, H1 - 0.02, -0.23); f.box(m, x0 + 0.02, 0.05, -0.23, x1 - 0.02, 0.07, 0.22);
      const roomy = i !== hide && rng.chance(0.45); if (i !== hide && !roomy) f.box(m, x0 + 0.02, 1.36, -0.23, x1 - 0.02, 1.38, 0.2);
      const parts = [], add = (cw, ch, x, y, z = 0, d = 0.02) => parts.push(boxUV(cw, ch, d).translate(x + W / 2, y, z)); // louvred door, hung on its left edge
      add(W, 1.28, 0, 0.7); add(W, 0.17, 0, 1.82); add(0.09, 0.395, -W / 2 + 0.045, 1.5375); add(0.09, 0.395, W / 2 - 0.045, 1.5375); for (let k = 0; k < 4; k++) add(W - 0.18, 0.035, 0, 1.39 + k * 0.1, -0.002, 0.014); add(0.03, 0.15, W / 2 - 0.07, 1.02, 0.024, 0.028);
      const door = new THREE.Mesh(mergeGeometries(parts), skin); door.castShadow = door.receiveShadow = true; const cover = new THREE.Group(); cover.add(door); cover.position.copy(f.pt(x0, 0, 0.252)); cover.rotation.y = f.yaw; this.group.add(cover);
      const c = f.col(x0, 0, -0.26, x1, H1, 0.25, 'duct'), L = { door: cover, yaw: f.yaw, c, area: a, open: false, ang: 0, p: f.pt((x0 + x1) / 2, 1.05, 0.27), shelf: f.pt((x0 + x1) / 2, 1.39, 0.02), low: f.pt((x0 + x1) / 2, 0.08, 0.02), front: f.dir(0, 0, 1), roomy, in: f.pt((x0 + x1) / 2, 0, 0.02) }; c.locker = L; this.lockers.push(L);
      if (i !== hide && rng.chance(0.14)) { L.open = true; L.ang = 1; cover.rotation.y = f.yaw - 1.9; }
      if (i === hide || (roomy && a.room.id !== this.L.spawn)) { L.spot = c.spot = this.addSpot({ type: 'locker', area: a, pos: f.pt((x0 + x1) / 2, 1.42, 0.0), face: f.dir(0, 0, 1), cover, r: 0.4, scale: 0.62, solid: true, locker: L }); }
    }
  }
  // A gap that was never meant for hiding: under a desk, on a boiler, among the shelves.
  nook(a, c, f, pos, face, scale, p, more) { if (c.spot || a.room.id === this.L.spawn || a.zone.flood || !this.rng.chance(p)) return; c.spot = this.addSpot({ type: 'nook', area: a, pos: f.pt(...pos), face: f.dir(...face).normalize(), r: 0.62, scale, y: pos[1], ...(more ? { ...more, axis: f.dir(...more.axis) } : {}) }); }
  p_shelf(a) {
    const wall = this.rng.chance(0.75), p = this.place(a, 1.9, 0.6, { wall }); if (!p) return;
    const { rng, b } = this, f = this.frame(p), at = rng.side(() => rng.range(-0.55, 0.55)); // where along a free-standing one there is room for a head
    for (const x of [-0.92, 0.92]) for (const z of [-0.25, 0.25]) f.box('rust', x - 0.02, 0, z - 0.02, x + 0.02, 2, z + 0.02);
    for (const y of [0.15, 0.75, 1.35, 1.95]) {
      f.box('paint', -0.93, y, -0.26, 0.93, y + 0.03, 0.26);
      for (let x = -0.75; x < 0.8; x += rng.range(0.25, 0.6)) {
        if (rng.chance(0.35)) continue;
        const k = rng.int(0, 2), h = rng.range(0.1, 0.32), q = f.pt(x, y + 0.03, rng.range(-0.1, 0.1)), bare = !wall && y === 1.35 && Math.abs(x - at) < 0.5; // nothing stands near that
        if (k === 0) { const v = [rng.pick(['wood', 'paint', 'rust']), q.x, q.y + h / 2, q.z, rng.range(0.15, 0.34), h, rng.range(0.15, 0.3), f.yaw + rng.range(-0.3, 0.3)]; if (!bare) b.boxAt(...v); }
        else if (h < 0.2 && rng.chance(0.6)) { if (!bare) (this.shelfCans ??= []).push({ p: q.clone(), area: a }); }
        else { const v = [rng.pick(['rust', 'pipe', 'paintRed', 'paintYellow']), q, q.clone().add(V(0, h, 0)), rng.range(0.04, 0.09), { seg: 10, caps: true }]; if (!bare) b.tube(...v); }
      }
      if (y > 0.5 && y < 1.5) { const u = rng.range(-0.7, 0.7); f.surf(!wall && y === 1.35 && Math.abs(u - at) < 0.5 ? (at > 0 ? -0.72 : 0.72) : u, y + 0.03, 0.17); }
    }
    this.webAt.push({ a, p: f.pt(rng.range(-0.5, 0.5), rng.pick([0.76, wall ? 1.36 : 0.76]), 0.2), n: f.dir(0, 0, 1), w: 0.9 });
    const c = f.col(-0.94, 0, -0.27, 0.94, 2, 0.27, 'metal'); rng.range(-0.4, 0.4); if (a.room.id === this.L.spawn) return; if (!a.zone.flood) rng.chance(0.3);
    if (!wall) c.spot = this.addSpot({ type: 'nook', shelf: true, pose: 'stand', area: a, pos: f.pt(at, 1.53, 0), mid: f.pt(at, 0, 0), face: f.dir(0, 0, 1), r: 0.62, scale: 1 });
  }
  p_crates(a) {
    const s = this.rng.range(0.7, 1), p = this.place(a, s, s, { wall: this.rng.chance(0.5) }); if (!p) return;
    const { rng } = this, f = this.frame(p), k = s / 2 - 0.03, two = rng.chance(0.35);
    const crate = (y, k, h) => { f.box('wood', -k, y, -k, k, y + h, k, 'B'); for (const q of [-k, k - 0.07]) { f.box('wood', q, y, k, q + 0.07, y + h, k + 0.02); f.box('wood', q, y, -k - 0.02, q + 0.07, y + h, -k); } f.box('wood', -k, y + h - 0.08, k, k, y + h, k + 0.025); f.box('wood', -k, y, k, k, y + 0.08, k + 0.025); };
    const h = s * 0.85; crate(0, k, h); if (two) crate(h, k * 0.75, h * 0.7); else f.surf(0, h, 0);
    f.col(-k, 0, -k, k, two ? h * 1.7 : h, k, 'wood');
  }
  barrel(x, y, z, mat, tipped, yaw = 0) {
    const { b } = this, d = tipped ? V(Math.cos(yaw), 0, Math.sin(yaw)) : UP, r = 0.29, L0 = 0.88, o = tipped ? V(x, y + r, z).addScaledVector(d, -L0 / 2) : V(x, y, z);
    b.tube(mat, o, o.clone().addScaledVector(d, L0), r, { seg: 18, caps: true });
    for (const t of [0.02, 0.3, 0.6, L0 - 0.02]) b.torus(mat, o.clone().addScaledVector(d, t), d.clone(), r, 0.014, 20);
  }
  p_barrels(a) {
    const { rng, b } = this, n = rng.int(1, 4), safe = a.room.id === this.L.spawn;
    let kind = safe ? 'plain' : rng.weighted({ plain: 5, oil: 2.6, tox: 1.9, rad: 1.2, boom: 0.8, waste: this.wasted ? 0 : 0.28 });
    if (a.kind === 'waste' && rng.chance(0.5)) kind = rng.pick(['tox', 'rad']); if (kind === 'waste') this.wasted = true;
    let first = null; const flat = !a.zone.flood;
    for (let i = 0; i < n; i++) {
      const special = i === 0 || kind === 'tox' || kind === 'rad', k = special ? kind : 'plain', yaw = rng.range(0, 6), tipped = k === 'waste' || (k === 'oil' ? rng.chance(0.5) : i > 0 && k !== 'boom' && rng.chance(0.3));
      const p = this.place(a, tipped ? 1.08 : 0.7, tipped ? 1.08 : 0.7, { wall: rng.chance(0.6), tries: 12, h: 1 }); if (!p) continue; const m = { tox: 'paint', rad: 'paintYellow', oil: 'pipeOld', waste: 'paintYellow', boom: 'paintRed' }[k] || rng.pick(['rust', 'paintRed', 'rust', 'paint', 'pipeOld']);
      const B = { kind: k, x: p.x, y: a.y, z: p.z, area: a, tipped }; B.c = this.post(p.x, a.y, p.z, 0.3, a.y + (tipped ? 0.55 : 0.88), 'tank', { barrel: B }); this.barrels.push(B); b.zone = a.zone.key;
      if (k === 'boom' || k === 'oil') { // these can go up, so they are their own objects
        const parts = [new THREE.CylinderGeometry(0.29, 0.29, 0.88, 18)]; for (const t of [0.02, 0.3, 0.6, 0.86]) parts.push(new THREE.TorusGeometry(0.29, 0.014, 6, 20).rotateX(Math.PI / 2).translate(0, t - 0.44, 0)); const g = mergeGeometries(parts), uv = g.attributes.uv; for (let q = 0; q < uv.count; q++) uv.setXY(q, uv.getX(q) * 1.2, uv.getY(q) * 0.6);
        const o = new THREE.Mesh(g, k === 'boom' ? mats.dRed : mats.dOil); o.castShadow = o.receiveShadow = true; B.mesh = new THREE.Group(); B.mesh.add(o); { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.294, 0.294, 0.3, 10, 1, true, -0.55, 1.1), k === 'boom' ? mats.signFire : mats.signOil); B.mesh.add(s); } B.mesh.position.set(p.x, a.y + (tipped ? 0.3 : 0.44), p.z); B.mesh.rotation.set(tipped ? Math.PI / 2 : 0, 0, 0); if (tipped) B.mesh.rotation.z = yaw; else B.mesh.rotation.y = this.frame(p).yaw; this.group.add(B.mesh);
      } else this.barrel(p.x, a.y, p.z, m, tipped, yaw);
      if (!tipped && (k === 'tox' || k === 'rad')) this.frame(p).decal(k === 'rad' ? 'signRad' : 'signTox', [0, 0.48, 0.305], [0, 0, 1], 0.26, 0.26);
      if (flat && ((k === 'oil' && (tipped || rng.chance(0.4))) || k === 'waste')) { const s = k === 'waste' ? 2.6 : rng.range(1.7, 2.9), t = rng.range(0, 6.28), x = clamp(p.x + Math.cos(t) * 0.5, a.room.x0 + s * 0.4, a.room.x1 - s * 0.4), z = clamp(p.z + Math.sin(t) * 0.5, a.room.z0 + s * 0.4, a.room.z1 - s * 0.4); b.decal(k === 'waste' ? 'waste' : 'oil', V(x, a.y + 0.0165, z), UP, V(Math.cos(yaw), 0, Math.sin(yaw)), s, s); this.hazards.push({ type: k === 'waste' ? 'goo' : 'oil', x, y: a.y, z, r: s * 0.38, zone: a.zone, area: a }); }
      if (k === 'waste') { a.zone.lights.push({ x: p.x, y: a.y + 0.5, z: p.z, c: [0.35, 1, 0.12], I: 2.4, soft: 0.5 }); this.hazards.push({ type: 'radiation', hot: true, x: p.x, y: a.y, z: p.z, r: 4.6, zone: a.zone }); }
      if ((k === 'tox' || k === 'rad') && !first) first = p;
    }
    if (first) this.hazards.push({ type: kind === 'rad' ? 'radiation' : 'toxic', x: first.x, y: a.y, z: first.z, r: kind === 'rad' ? 3.6 : 2.3, zone: a.zone });
  }
  p_cabinet(a) {
    const p = this.place(a, 1.0, 0.5, { wall: true, h: 2.1, ok: (q) => { const f = this.frame(q), [x0, z0, x1, z1] = minmax(f.pt(-0.33, 0, -0.15), f.pt(0.33, 0, -0.02)); return this.clearBox(x0, a.y + 2.07, z0, x1, a.y + CEIL - 0.22, z1, 0); } }) || this.place(a, 1.0, 0.5, { wall: true, h: 2.1 }); if (!p) return;
    const { rng, b } = this, f = this.frame(p);
    f.box('paint', -0.48, 0, -0.22, 0.48, 2.05, 0.2, 'B'); f.box('dark', -0.005, 0.1, 0.2, 0.005, 1.95, 0.206);
    for (const s of [-1, 1]) { f.box('rust', s * 0.06 - 0.012, 0.95, 0.2, s * 0.06 + 0.012, 1.15, 0.235); for (let i = 0; i < 5; i++) f.box('dark', s * 0.25 - 0.13, 0.3 + i * 0.05, 0.198, s * 0.25 + 0.13, 0.32 + i * 0.05, 0.206); }
    f.decal('signVolt', [0.24, 1.5, 0.21], [0, 0, 1], 0.24, 0.24);
    for (let i = 0; i < 4; i++) { const x = -0.3 + i * 0.2, y = this.climb(f.pt(x, 2.06, -0.08), 0.022, a.y + CEIL - 0.21) - a.y; f.tube('pipe', [x, 2.05, -0.05], y > CEIL - 0.22 ? [x, CEIL, -0.12] : [x, y, -0.08], 0.022, { seg: 6 }); }
    const q = { p: f.pt(0, 1.2, 0.26), out: f.dir(0, 0, 1), area: a, live: true }; f.col(-0.5, 0, -0.24, 0.5, 2.05, 0.21, 'duct', { volt: q }); this.voltage.push(q);
    if (rng.chance(0.4)) { q.hum = { type: 'hum', pos: f.pt(0, 1, 0), vol: 0.22 }; this.sounds.push(q.hum); }
  }
  p_desk(a) {
    const p = this.place(a, 1.5, 0.75, { wall: this.rng.chance(0.7) }); if (!p) return;
    const { rng, b } = this, f = this.frame(p);
    f.box('wood', -0.74, 0.72, -0.36, 0.74, 0.77, 0.36); f.box('paint', -0.72, 0, -0.33, -0.3, 0.72, 0.32); for (const y of [0.2, 0.43, 0.66]) f.box('rust', -0.58, y, 0.32, -0.44, y + 0.02, 0.34);
    for (const z of [-0.3, 0.3]) f.box('rust', 0.66, 0, z - 0.02, 0.7, 0.72, z + 0.02);
    if (rng.chance(0.7)) { f.box('paint', 0.05, 0.8, -0.3, 0.5, 1.15, 0.08); f.box('dark', 0.09, 0.84, 0.08, 0.46, 1.11, 0.085); f.box('rust', 0.17, 0.77, -0.2, 0.38, 0.8, 0.0); }
    f.surf(-0.35, 0.77, 0.05); f.surf(0.6, 0.77, 0.2);
    this.nook(a, f.col(-0.74, 0, -0.36, 0.74, 0.77, 0.36, 'wood'), f, [0.17, 0.36, -0.02], [0, 0.1, 1], 0.8, 0.5);
    const c = f.pt(rng.range(-0.3, 0.4), 0, 0.75), seat = this.rectCells(a, c.x - 0.3, c.z - 0.3, c.x + 0.3, c.z + 0.3).filter((i) => a.occ[i] !== 1); if (rng.chance(0.6) && [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]].every(([x, z]) => c.x + x > a.room.x0 + 0.2 && c.x + x < a.room.x1 - 0.2 && c.z + z > a.room.z0 + 0.2 && c.z + z < a.room.z1 - 0.2) && this.clearBox(c.x - 0.25, a.y + 0.05, c.z - 0.25, c.x + 0.25, a.y + 0.5, c.z + 0.25, -0.1) && !a.put.some((q) => q.own !== p.x + p.z && q.x0 < c.x + 0.25 && q.x1 > c.x - 0.25 && q.z0 < c.z + 0.25 && q.z1 > c.z - 0.25) /* nor on the base of a machine */) { seat.forEach((i) => (a.occ[i] = Math.max(a.occ[i], 2))); const yw = rng.range(0, 6); b.boxAt('rust', c.x, a.y + 0.25, c.z, 0.4, 0.04, 0.4, yw, 1.3); b.boxAt('rust', c.x, a.y + 0.05, c.z, 0.42, 0.04, 0.45, yw); }
  }
  p_bench(a) {
    const p = this.place(a, 2, 0.75, { wall: true }); if (!p) return;
    const { rng, b } = this, f = this.frame(p);
    let side = 0; f.box('plate', -0.98, 0.86, -0.36, 0.98, 0.91, 0.36); for (const x of [-0.93, 0.93]) for (const z of [-0.32, 0.32]) f.box('rust', x - 0.03, 0, z - 0.03, x + 0.03, 0.86, z + 0.03);
    f.box('plate', -0.95, 0.25, -0.33, 0.95, 0.28, 0.33); f.box('rust', 0.55, 0.91, -0.1, 0.8, 1.08, 0.1); f.tube('pipe', [0.67, 1.0, 0.1], [0.67, 1.0, 0.34], 0.02);
    for (let i = 0; i < 6; i++) { const q = f.pt(rng.range(-0.9, 0.4), 0.93, rng.range(-0.3, 0.3)); b.boxAt(rng.pick(['rust', 'pipe', 'wood']), q.x, q.y, q.z, rng.range(0.05, 0.25), 0.04, rng.range(0.03, 0.09), rng.range(0, 3)); }
    f.surf(-0.5, 0.91, 0.12); f.surf(0.2, 0.91, 0.15);
    this.nook(a, f.col(-0.98, 0, -0.36, 0.98, 0.91, 0.36, 'metal'), f, [(side = end(rng.range(-0.5, 0.5), 0.3, 0.5)), 0.55, -0.02], [0, 0.1, 1], 0.72, 0.4, { pose: 'lie', axis: [-Math.sign(side), 0, 0], low: 0.27, h: 0.58 });
  }
  p_bed(a) {
    const p = this.place(a, 0.95, 2.05, { wall: true }); if (!p) return;
    const { rng } = this, f = this.frame(p), hi = rng.chance(0.4);
    for (const x of [-0.44, 0.44]) for (const z of [-0.98, 0.98]) f.tube('rust', [x, 0, z], [x, hi ? 1.7 : 0.8, z], 0.022, { seg: 7 });
    for (const y of hi ? [0.4, 1.25] : [0.4]) { f.box('rust', -0.45, y, -0.99, 0.45, y + 0.04, 0.99); f.box('wood', -0.42, y + 0.04, -0.95, 0.42, y + 0.16, 0.93); }
    f.surf(0, 0.56, 0.5);
    this.nook(a, f.col(-0.46, 0, -1, 0.46, hi ? 1.45 : 0.56, 1, 'metal'), f, [0.2, 0.21, 0.55], [0.5, 0.1, 0.87], 0.48, 0.45, { pose: 'lie', axis: [0, 0, -1], low: 0.21, h: 0.4 });
  }
  p_console(a) {
    const p = this.place(a, 2, 0.8, { wall: true }); if (!p) return;
    const { rng, b } = this, f = this.frame(p);
    f.box('paint', -1, 0, -0.38, 1, 0.8, 0.2, 'B'); f.box('paint', -1, 0.8, -0.38, 1, 1.5, -0.12, 'B');
    const q = f.pt(0, 0.9, 0.1); b.boxAt('paint', q.x, q.y - 0.04, q.z, 2, 0.05, 0.56, f.yaw, 0.32);
    for (let i = 0; i < 22; i++) { const x = rng.range(-0.9, 0.9), z = rng.range(-0.08, 0.28), e = f.pt(x, 0.955 - (z - 0.1) * 0.33, z); b.tube(rng.pick(['paintRed', 'rust', 'pipe', 'paintYellow']), e, e.clone().add(V(0, 0.03, 0)), rng.range(0.012, 0.028), { seg: 8, caps: true }); }
    for (let i = 0; i < 4; i++) f.decal('gauge', [-0.7 + i * 0.45, 1.24, -0.11], [0, 0, 1], 0.24, 0.24);
    f.col(-1, 0, -0.38, 1, 1.0, 0.36, 'metal'); f.col(-1, 1, -0.38, 1, 1.5, -0.12, 'metal');
  }
  // Loose sheets, scraps and card, one to three together.
  litter(s, a, yw) {
    const { rng, b } = this, r = a.room;
    for (let j = 0, m = rng.int(1, 3); j < m; j++) {
      const c = rng.int(0, 3), l = rng.range(0.13, 0.27), w = l * rng.range(0.7, 0.85), t = yw + rng.range(-1.5, 1.5), x = s.x + (j ? rng.range(-0.3, 0.3) : 0), z = s.z + (j ? rng.range(-0.3, 0.3) : 0); if (x < r.x0 + 0.3 || x > r.x1 - 0.3 || z < r.z0 + 0.3 || z > r.z1 - 0.3 || (j && this.solidAt(a, x, z))) continue;
      const u = V(Math.cos(t) * w, 0, Math.sin(t) * w), v = V(Math.sin(t) * l, 0, -Math.cos(t) * l), x0 = (c % 2) * 0.5, y0 = (c >> 1) * 0.5;
      b.card('litter', V(x - v.x / 2, a.y + 0.011 + j * 0.002, z - v.z / 2), u, v, UP, [x0, y0, x0 + 0.5, y0 + 0.5]);
    }
  }
  debris(a, n) {
    const { rng, b } = this, r = a.room; a.slips = a.slips || [];
    for (let i = 0; i < n; i++) {
      const s = this.freeSpot(a, 0.1, { mark: false, tries: 6, allowReserved: true }); if (!s) continue;
      /* 0 pebbles and 3 loose pipe can trip you, so they are few; the rest only lies there: 1 broken concrete, 4 wood, 5 rusty plate, 6 paper */
      const k = +rng.weighted({ 0: 12.2, 1: 31, 3: 12.8, 4: 16.5, 5: 18.5, 6: 9 }), yw = rng.range(0, 6.28);
      if (k === 6) { this.litter(s, a, yw); continue; }
      if (k === 1) { for (let j = 0, m = rng.int(2, 5); j < m; j++) { const q = rng.range(0.02, 0.09); b.boxAt('concrete', s.x + rng.range(-0.3, 0.3), a.y + q * 0.3, s.z + rng.range(-0.3, 0.3), q * 1.5, q, q * 1.2, rng.range(0, 3), rng.range(-0.4, 0.4)); } continue; }
      if (!k) a.slips.push({ x: s.x, z: s.z, r: 0.24, stone: true });
      if (!k) for (let j = 0; j < rng.int(2, 5); j++) this.pebbles.add(s.x + rng.range(-0.3, 0.3), a.y, s.z + rng.range(-0.3, 0.3), rng.range(0.012, 0.045), rng); else if (k === 3) { const l = rng.range(0.3, 1.1), d = V(Math.cos(yw), 0, Math.sin(yw)).multiplyScalar(l), q = rng.range(0.02, 0.045); if ([0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84, 1].some((t) => this.solidAt(a, s.x + d.x * t, s.z + d.z * t))) continue; a.slips.push({ x: s.x, z: s.z, x2: s.x + d.x, z2: s.z + d.z, r: 0.11 }); b.tube('rust', V(s.x, a.y + q, s.z), V(s.x + d.x, a.y + q, s.z + d.z), q, { seg: 8 }); } else if (k === 4) b.boxAt('wood', s.x, a.y + 0.02, s.z, rng.range(0.1, 0.18), 0.03, rng.range(0.3, 0.6), yw);
      else b.boxAt('rust', s.x, a.y + 0.01, s.z, rng.range(0.1, 0.4), 0.012, rng.range(0.1, 0.3), yw, rng.range(-0.05, 0.05));
    }
  }
  solidAt(a, x, z) { const c = this.rectCells(a, x - 0.05, z - 0.05, x + 0.05, z + 0.05); return !c.length || a.occ[c[0]] === 1; }

  // ---- light -----------------------------------------------------------------------------
  lighting() {
    const { rng, b, L } = this;
    const warm = [1, 0.72, 0.4], green = [0.62, 0.95, 0.72], cold = [0.7, 0.88, 1], red = [1, 0.16, 0.08];
    const lamp = (zone, x, y, z, col, I, on, flick) => {
      const r = zone.room, top = y, X0 = x, Z0 = z; let low = 0.32; if (!r.dbl) { // under the beam, not in it; beside a pipe, not in it; never in a hole
        const hs = [...(zone.level ? [] : [...this.floorHoles.values()].filter((h) => h.area.room === r).map((h) => ({ x0: h.x0 - 0.35, x1: h.x1 + 0.35, z0: h.z0 - 0.35, z1: h.z1 + 0.35 }))), ...[...this.ceilHoles.values()].filter((h) => h.area.zone === zone)];
        const fit = (X, Z) => { const u = (X - r.x0) / C, i = Math.round(u), beam = i > 0 && i < r.w && Math.abs(u - i) * C < 0.24; const xx = beam ? r.x0 + i * C : X, yy = beam ? top - 0.2 : top; return xx > r.x0 + 0.5 && xx < r.x1 - 0.5 && Z > r.z0 + 0.5 && Z < r.z1 - 0.5 && !hs.some((h) => xx > h.x0 - 0.35 && xx < h.x1 + 0.35 && Z > h.z0 - 0.35 && Z < h.z1 + 0.35) && this.clearBox(xx - 0.26, yy - 0.38, Z - 0.26, xx + 0.26, yy - 0.04, Z + 0.26, 0.02) ? [xx, yy, Z] : null; };
        // where it hung in 1.0.0; a pipe that runs just under it only shortens the cage
        const over = (X, Z) => hs.some((h) => X > h.x0 - 0.15 && X < h.x1 + 0.15 && Z > h.z0 - 0.15 && Z < h.z1 + 0.15), bar = (X) => { const u = (X - r.x0) / C, i = Math.round(u); return i > 0 && i < r.w && Math.abs(u - i) * C < 0.22; };
        const tight = (X, Z) => { if (bar(X) || over(X, Z)) return null; for (const l of [0.32, 0.285]) if (!(l < 0.3 && this.collars?.some((c) => Math.abs(c.y - top) < 1 && dist2(c.x, c.z, X, Z) < 0.3)) && this.clearBox(X - 0.11, top - l - 0.008, Z - 0.11, X + 0.11, top - 0.02, Z + 0.11, 0)) { low = l; return [X, top, Z]; } return null; };
        let q = tight(x, z) || (bar(x) && !over(x, z) ? fit(x, z) : null) || tight(x + 0.25, z) || tight(x - 0.25, z); for (let k = 0; k < 160 && !q; k++) { const t = k * 2.4, d = k * 0.025; q = fit(x + Math.cos(t) * d, z + Math.sin(t) * d); } if (q) [x, y, z] = q;
      }
      b.zone = zone.key;
      b.tube('rust', V(x, y - 0.1, z), V(x, y, z), 0.13, { seg: 12, caps: true }); if (r.kind === 'atrium' && y > CEIL + 1) b.tube('rust', V(x, y - 0.01, z), V(x, TOP - 0.4, z), 0.035, { seg: 8 }); // up to the truss above it
      b.tube(on && !flick ? (col === red ? 'lampRed' : col === warm ? 'lampOn' : 'lampOnG') : 'lampOff', V(x, y - 0.28, z), V(x, y - 0.1, z), 0.07, { seg: 10, caps: true });
      for (let i = 0; i < 4; i++) { const t = (i / 4) * 6.28; b.tube('rust', V(x + Math.cos(t) * 0.1, y - 0.1, z + Math.sin(t) * 0.1), V(x + Math.cos(t) * 0.09, y - low, z + Math.sin(t) * 0.09), 0.007, { seg: 4 }); }
      b.torus('rust', V(x, y - low, z), UP, 0.09, 0.008, 12); b.torus('rust', V(x, y - 0.2, z), UP, 0.1, 0.008, 12);
      const mesh = V(x, y - 0.19, z); if (!r.dbl) { y = top; if (dist2(x, z, X0, Z0) < 1) (x = X0), (z = Z0); } // the light itself comes from exactly where it did in 1.0.0
      if (on && !flick) zone.lights.push({ x, y: y - 0.35, z, c: col, I });
      if (flick) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.18, 10), new THREE.MeshBasicMaterial({ color: 0 })); m.position.copy(mesh); this.group.add(m); this.flickers.push({ p: V(x, y - 0.4, z), c: new THREE.Color(...col), mesh: m, zone, v: 0, t: 0 }); }
    };
    for (const zone of this.zones.values()) {
      const r = zone.room, top = zone.y1, col = rng.pick([warm, warm, green, cold]);
      if (r.dbl) {
        const y = top - 0.5;
        if (r.kind === 'atrium') for (const [i, j] of [[0.2, 0.2], [0.8, 0.8], [0.2, 0.8], [0.8, 0.2]]) lamp(zone, r.x0 + (r.x1 - r.x0) * i, y, r.z0 + (r.z1 - r.z0) * j, warm, 3.3, rng.chance(0.75), rng.chance(0.2));
        else for (const t of [0.22, 0.78]) lamp(zone, r.cx, top, r.z0 + (r.z1 - r.z0) * t, green, 3.6, true, false);
        if (r.kind === 'atrium') for (let i = 0; i < 4; i++) { const t = (i * Math.PI) / 2 + 0.4, q = L.atrium.R + 2; lamp(zone, r.cx + Math.cos(t) * q, CEIL, r.cz + Math.sin(t) * q, i & 1 ? red : green, 1.9, rng.chance(0.75), false); }
        if (r.kind === 'pool') for (const l of this.deepLamps) zone.lights.push({ x: l.x, y: l.y, z: l.z, c: [0.35, 1, 0.75], I: 6.5, soft: 0.1, deep: l.y < -15 }); // the lowest one came with the deeper pool: it stays under water, so the room above is as bright as in 1.0.0
        continue;
      }
      const long = Math.max(r.w, r.h), n = long > 2 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, x = r.w >= r.h ? r.x0 + (r.x1 - r.x0) * t : r.cx + 0.7, z = r.w >= r.h ? r.cz + 0.7 : r.z0 + (r.z1 - r.z0) * t;
        const spawnHere = r.id === L.spawn && zone.level === 0 && i === 0;
        const on = !zone.dark && (spawnHere || rng.chance(0.58));
        lamp(zone, x, top, z, rng.chance(0.13) && !spawnHere ? red : col, 2.1, on, on && !spawnHere && rng.chance(0.24));
      }
    }
    // Light that spills through doorways into the next room.
    const spill = [];
    for (const d of L.doors) for (const [from, to] of [[d.a, d.b], [d.b, d.a]]) {
      const zf = this.zones.get(from * 2 + (L.rooms[from].dbl ? 0 : d.level)), zt = this.zones.get(to * 2 + (L.rooms[to].dbl ? 0 : d.level));
      const y = d.level * H + 1.7, c = [0, 0, 0];
      for (const l of zf.lights) { const q = (l.x - d.px) ** 2 + (l.y - y) ** 2 + (l.z - d.pz) ** 2; if (q < 160) for (let i = 0; i < 3; i++) c[i] += (l.c[i] * l.I) / (1 + q * 0.16); }
      if (c[0] + c[1] + c[2] < 0.05) continue;
      const rm = L.rooms[to], off = 0.35, x = d.axis === 'x' ? d.px + Math.sign(rm.cx - d.px) * off : d.px, z = d.axis === 'z' ? d.pz + Math.sign(rm.cz - d.pz) * off : d.pz;
      spill.push([zt, { x, y, z, c, I: 1.1, soft: 0.5 }]);
    }
    for (const [z, l] of spill) z.lights.push(l);
  }
  bake(bk) {
    const zone = this.zones.get(bk.zone), n = bk.pos.length / 3, out = new Float32Array(n * 4), P = bk.pos, Q = bk.nor;
    const pool = this.L.pool, isPool = zone.room.kind === 'pool';
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = Q[i * 3], ny = Q[i * 3 + 1], nz = Q[i * 3 + 2];
      let r = 0, g = 0, b = 0;
      for (const l of zone.lights) {
        if (l.deep && y > -0.3) continue;
        const dx = l.x - x, dy = l.y - y, dz = l.z - z, q = dx * dx + dy * dy + dz * dz, d = Math.sqrt(q) || 1e-3;
        const dot = (dx * nx + dy * ny + dz * nz) / d, w = Math.max(0, dot * 0.8 + 0.2);
        const k = (l.I * w) / (1 + q * (l.soft || 0.16));
        r += l.c[0] * k; g += l.c[1] * k; b += l.c[2] * k;
      }
      // corner darkening against the zone's own box
      let ao = 1;
      const pl = (dist, along) => { if (along < 0.8) ao *= 0.42 + 0.58 * smooth(0, 1.1, dist); };
      if (y > -0.2) {
        pl(x - zone.x0 - WT, Math.abs(nx)); pl(zone.x1 - WT - x, Math.abs(nx)); pl(z - zone.z0 - WT, Math.abs(nz)); pl(zone.z1 - WT - z, Math.abs(nz));
        pl(y - zone.y0, Math.abs(ny)); pl(zone.y1 - y, Math.abs(ny));
        if (zone.room.kind === 'atrium' && y < CEIL + 0.01 && y > 3) ao *= 0.7;
      } else if (!isPool) ao = 0.25; else if (y < -0.4) { const e = Math.min(x - pool.x0, pool.x1 - x, z - pool.z0, pool.z1 - z); ao *= 0.65 + 0.35 * smooth(0, 1.5, Math.abs(e)); }
      const m = ao * 0.6;
      out[i * 4] = r * m; out[i * 4 + 1] = g * m; out[i * 4 + 2] = b * m; out[i * 4 + 3] = ao;
    }
    return out;
  }
  finish() { this.pebbles.finish(); this.chains.finish(); this.meshes = this.b.finish(this.group, (bk) => this.bake(bk)); return this.meshes; }
  lightAt(x, y, z, out) {
    const zone = this.zoneAt(x, y, z); out.setRGB(0, 0, 0);
    if (zone) for (const l of zone.lights) { if (l.deep && y > -0.3) continue; const q = (l.x - x) ** 2 + (l.y - y) ** 2 + (l.z - z) ** 2, k = (l.I * 0.36) / (1 + q * (l.soft || 0.16)); out.r += l.c[0] * k; out.g += l.c[1] * k; out.b += l.c[2] * k; }
    return out;
  }
  // Break something that was never going to hold.
  collapse(w) {
    if (w.broken) return;
    w.broken = true; for (const c of w.cols) c.on = false;
    const m = w.mesh; if (!m) return;
    let vy = 0; const spin = [Math.random() - 0.5, Math.random() - 0.5], floor = w.cols[0].y1 - 12;
    const g = this.groundAt((w.cols[0].x0 + w.cols[0].x1) / 2, (w.cols[0].z0 + w.cols[0].z1) / 2, w.cols[0].y0 - 0.1).y;
    const y0 = m.position.y, off = w.kind === 'floor' ? w.cols[0].y1 : y0;
    let t = 0;
    this.anims.push((dt) => {
      t += dt; vy -= 11 * dt; m.position.y += vy * dt;
      if (w.kind !== 'floor') { m.rotation.x += spin[0] * dt * 6; m.rotation.z += spin[1] * dt * 6; }
      if (m.position.y - y0 + off < Math.max(g, floor) + 0.05 || t > 4) { m.position.y = y0 - off + Math.max(g, floor) + 0.04; m.rotation.x = m.rotation.z = 0; w.onLand?.(); return true; }
    });
  }
}

function rayBox(o, d, c, max) {
  let t0 = 0, t1 = max, ax = -1, sg = 0;
  for (const [k, a, b] of [['x', c.x0, c.x1], ['y', c.y0, c.y1], ['z', c.z0, c.z1]]) {
    const v = d[k];
    if (Math.abs(v) < 1e-7) { if (o[k] < a || o[k] > b) return null; continue; }
    let n = (a - o[k]) / v, f = (b - o[k]) / v, s = -1;
    if (n > f) { [n, f] = [f, n]; s = 1; }
    if (n > t0) { t0 = n; ax = k; sg = s; }
    if (f < t1) t1 = f;
    if (t0 > t1) return null;
  }
  if (ax === -1) return null; // started inside
  const n = V(0, 0, 0); n[ax] = sg;
  return { t: t0, n };
}
const minmax = (a, c) => [Math.min(a.x, c.x), Math.min(a.z, c.z), Math.max(a.x, c.x), Math.max(a.z, c.z)];
export function boxUV(w, h, d, s = 1.4) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const X = Math.abs(n.getX(i)), Y = Math.abs(n.getY(i)), u = X > 0.5 ? d : w, v = Y > 0.5 ? d : h;
    uv.setXY(i, (uv.getX(i) * u) / s, (uv.getY(i) * v) / s);
  }
  return g;
}
