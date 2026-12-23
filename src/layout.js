// Random facility layout. Pure logic, no rendering, so it can be tested in node.
import { Rng, dist2 } from './util.js';

export const C = 4;        // cell size (m)
export const N = 12;       // facility is N x N cells
export const H = 4.5;      // storey height
export const CEIL = 4.2;   // ceiling height inside a storey
export const TOP = 8.7;    // ceiling of the upper storey
export const DOOR_W = 1.5;
export const DOOR_H = 2.4;
export const STEPS = 18;
export const RISE = H / STEPS;
export const TREAD = 0.3;
export const WATER_Y = -0.02;    // the shaft is full to the brim
export const POOL_BOTTOM = -26;

const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]]; // side 0:x0 1:x1 2:z0 3:z1

// Point on a room wall: a = distance along the wall, b = distance into the room.
export function wallPoint(r, side, a, b, flip = false) {
  const len = side < 2 ? r.z1 - r.z0 : r.x1 - r.x0;
  if (flip) a = len - a;
  if (side === 0) return [r.x0 + b, r.z0 + a];
  if (side === 1) return [r.x1 - b, r.z0 + a];
  if (side === 2) return [r.x0 + a, r.z0 + b];
  return [r.x0 + a, r.z1 - b];
}
export const wallLen = (r, side) => (side < 2 ? r.z1 - r.z0 : r.x1 - r.x0);
export const sideNormal = (side) => [-DIRS[side][0], -DIRS[side][1]];

export function generate(seed) {
  for (let k = 0; k < 200; k++) {
    const L = attempt(new Rng(seed + k * 7919));
    if (L) { L.seed = seed; return L; }
  }
  throw new Error('layout generation failed');
}

function attempt(rng) {
  const own = Array.from({ length: N }, () => new Array(N).fill(-1));
  const rooms = [];
  const add = (x, z, w, h, extra) => {
    const r = {
      id: rooms.length, x, z, w, h, dbl: false, upper: false,
      x0: x * C, z0: z * C, x1: (x + w) * C, z1: (z + h) * C,
      doors: [[], []], ...extra,
    };
    r.cx = (r.x0 + r.x1) / 2; r.cz = (r.z0 + r.z1) / 2;
    for (let i = x; i < x + w; i++) for (let j = z; j < z + h; j++) own[i][j] = r.id;
    rooms.push(r);
    return r;
  };
  const free = (x, z, w, h) => {
    if (x < 0 || z < 0 || x + w > N || z + h > N) return false;
    for (let i = x; i < x + w; i++) for (let j = z; j < z + h; j++) if (own[i][j] !== -1) return false;
    return true;
  };

  const atr = add(rng.int(0, N - 5), rng.int(0, N - 5), 5, 5, { kind: 'atrium', dbl: true });
  let pool = null;
  for (let i = 0; i < 80 && !pool; i++) {
    const [w, h] = rng.chance(0.5) ? [4, 5] : [5, 4];
    const x = rng.int(0, N - w), z = rng.int(0, N - h);
    if (free(x, z, w, h)) pool = add(x, z, w, h, { kind: 'pool', dbl: true });
  }
  if (!pool) return null;

  // Fill what is left with rectangles; one-cell-wide leftovers become corridors.
  const flipScan = rng.chance(0.5), grown = rng.side(() => rng.chance(0.5)); // half of all buildings have the exact 1.0.0 rooms
  for (let p = 0; p < N; p++) for (let q = 0; q < N; q++) {
    const x = flipScan ? p : q, z = flipScan ? q : p;
    if (own[x][z] !== -1) continue;
    let tw = rng.int(2, 4), th = rng.int(2, 3);
    const big = grown ? rng.side(() => rng.weighted({ no: 79, hall: 12, cupboard: 9 })) : 'no'; if (rng.chance(0.18)) { if (rng.chance(0.5)) tw = 1; else th = 1; }
    if (big === 'hall') { tw = 5; th = 4; } else if (big === 'cupboard') tw = th = 1; // a hall, or hardly more than a cupboard
    let run = 1; while (free(x, z, run + 1, 1)) run++;
    if (run - tw === 1) tw = run <= 4 ? run : tw - 1 || 1;
    let w = Math.min(run, tw), h = 1;
    while (h < th && free(x, z, w, h + 1)) h++;
    let run2 = h; while (free(x, z, w, run2 + 1)) run2++;
    if (run2 - h === 1 && h < 4 && !(w === 1 && h === 1)) h++;
    add(x, z, w, h, { kind: 'room', fresh: big !== 'no' && (w > 4 || w * h === 1) }); // fresh: a size 1.0.0 never had
  }

  // Every cell edge shared by two rooms, grouped by pair.
  const edges = new Map();
  const eachEdge = (fn) => {
    for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) {
      if (x + 1 < N && own[x][z] !== own[x + 1][z]) fn(own[x][z], own[x + 1][z], x, z, 'x');
      if (z + 1 < N && own[x][z] !== own[x][z + 1]) fn(own[x][z], own[x][z + 1], x, z, 'z');
    }
  };
  // Which wall of `r` a given edge is on, and the distance along that wall.
  const edgeOn = (r, e) => {
    let side;
    if (e.axis === 'x') side = (e.x + 1) * C === r.x1 ? 1 : 0;
    else side = (e.z + 1) * C === r.z1 ? 3 : 2;
    const a = side < 2 ? e.z * C + C / 2 - r.z0 : e.x * C + C / 2 - r.x0;
    return { side, a };
  };
  eachEdge((a, b, x, z, axis) => {
    const k = Math.min(a, b) + ':' + Math.max(a, b);
    if (!edges.has(k)) edges.set(k, { a: Math.min(a, b), b: Math.max(a, b), list: [] });
    edges.get(k).list.push({ x, z, axis });
  });

  // Pool: stairs and balcony hug one interior wall.
  const cands = rng.shuffle([0, 1, 2, 3]).filter((s) => {
    if (s === 0) return pool.x > 0;
    if (s === 1) return pool.x + pool.w < N;
    if (s === 2) return pool.z > 0;
    return pool.z + pool.h < N;
  });
  const pside = cands[0];
  const pflip = rng.chance(0.5);
  const plen = wallLen(pool, pside);
  const along = (e) => { const o = edgeOn(pool, e); return { side: o.side, a: pflip ? plen - o.a : o.a }; };
  const usable = (pair, level) => pair.list.filter((e) => {
    if (pair.a !== pool.id && pair.b !== pool.id) return true;
    const o = along(e);
    if (level === 1) return o.side === pside && o.a > 8;
    return !(o.side === pside && o.a < 8);
  });

  // Upper storey: a connected set that includes the gallery and the pool balcony.
  const adj = (id) => [...edges.values()].filter((p) => (p.a === id || p.b === id) && usable(p, 1).length)
    .map((p) => (p.a === id ? p.b : p.a));
  const prev = new Map([[atr.id, -1]]);
  const queue = [atr.id];
  while (queue.length) {
    const c = queue.shift();
    if (c === pool.id) break;
    for (const n of rng.shuffle(adj(c))) if (!prev.has(n)) { prev.set(n, c); queue.push(n); }
  }
  if (!prev.has(pool.id)) return null;
  const up = new Set([atr.id, pool.id]);
  for (let c = pool.id; c !== -1; c = prev.get(c)) up.add(c);
  const wantUp = rng.int(6, 8);
  for (let i = 0; i < 60 && up.size < wantUp; i++) {
    const n = rng.pick(adj(rng.pick([...up])));
    if (n !== undefined && n !== pool.id) up.add(n);
  }
  for (const id of up) if (!rooms[id].dbl) rooms[id].upper = true;

  // Doors: random spanning tree plus loops, per storey.
  const doors = [];
  const connect = (level, ids) => {
    const par = new Map([...ids].map((i) => [i, i]));
    const find = (i) => { while (par.get(i) !== i) i = par.get(i); return i; };
    const pairs = rng.shuffle([...edges.values()].filter((p) => ids.has(p.a) && ids.has(p.b)));
    for (const p of pairs) {
      const u = usable(p, level);
      if (!u.length) continue;
      const fa = find(p.a), fb = find(p.b);
      if (fa === fb && !rng.chance(0.3)) continue;
      par.set(fa, fb);
      const e = rng.pick(u);
      const d = {
        level, a: p.a, b: p.b, axis: e.axis, x: e.x, z: e.z,
        px: e.axis === 'x' ? (e.x + 1) * C : e.x * C + C / 2,
        pz: e.axis === 'z' ? (e.z + 1) * C : e.z * C + C / 2,
        leaf: rng.chance(0.4),
      };
      doors.push(d);
      rooms[p.a].doors[level].push(d);
      rooms[p.b].doors[level].push(d);
    }
    const root = find([...ids][0]);
    return [...ids].every((i) => find(i) === root);
  };
  if (!connect(0, new Set(rooms.map((r) => r.id)))) return null;
  if (!connect(1, up)) return null;

  // Atrium.
  const R = 6.2;
  const sdir = rng.int(0, 3);
  const [dx, dz] = DIRS[sdir];
  const atrium = { room: atr.id, cx: atr.cx, cz: atr.cz, R, sdir, ladder: 0 };
  atrium.ladder = Math.atan2(dz, dx) + rng.pick([Math.PI * 0.75, Math.PI * 1.25, Math.PI]);

  const stairs = [];
  const mkStairs = (room, fn) => {
    const st = { room, steps: [] };
    let bad = 0; const worn = rng.chance(0.45), spare = rng.side(() => rng.chance(0.33)); // most flights are still whole
    for (let i = 0; i < STEPS; i++) {
      const weak = worn && i > 2 && i < STEPS - 1 && bad < 2 && rng.chance(0.3);
      const gone = worn && !weak && i > 3 && i < STEPS - 2 && bad < 1 && rng.chance(0.1);
      bad = weak || gone ? bad + 1 : 0;
      st.steps.push({ ...fn(i), y: (i + 1) * RISE, weak: weak && !spare, gone: gone && !spare });
    }
    stairs.push(st);
    return st;
  };
  const rect = (ax, az, bx, bz) => ({ x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) });
  mkStairs(atr.id, (i) => {
    const t0 = R - (STEPS - i) * TREAD, t1 = t0 + TREAD + 0.02, w = 0.85;
    return rect(atr.cx + dx * t0 - dz * w, atr.cz + dz * t0 - dx * w, atr.cx + dx * t1 + dz * w, atr.cz + dz * t1 + dx * w);
  }).dir = sdir;
  const A0 = 1.0, A1 = A0 + STEPS * TREAD;
  mkStairs(pool.id, (i) => {
    const p = wallPoint(pool, pside, A0 + i * TREAD, 0.15, pflip), q = wallPoint(pool, pside, A0 + (i + 1) * TREAD + 0.02, 1.8, pflip);
    return rect(...p, ...q);
  }).dir = pside < 2 ? (pflip ? 2 : 3) : (pflip ? 0 : 1);

  const inset = 3.4;
  const poolInfo = {
    room: pool.id, side: pside, flip: pflip, balcony: 2.6, balA: A1, len: plen,
    x0: pool.x0 + inset, x1: pool.x1 - inset, z0: pool.z0 + inset, z1: pool.z1 - inset,
  };

  // Room identities.
  const kinds0 = rng.shuffle(['pump', 'boiler', 'storage', 'lab', 'electrical', 'sewage', 'pump', 'storage', 'chemical', 'workshop', 'waste']);
  const kinds1 = rng.shuffle(['control', 'bunk', 'lab', 'storage', 'office', 'vents', 'bunk', 'office']);
  let k0 = 0, k1 = 0;
  for (const r of rooms) {
    if (r.dbl) { r.kinds = [r.kind, r.kind]; continue; }
    const thin = Math.min(r.w, r.h) === 1 && Math.max(r.w, r.h) > 1;
    r.kinds = [thin ? 'corridor' : kinds0[k0++ % kinds0.length], thin ? 'corridor' : kinds1[k1++ % kinds1.length]];
  }

  // Spawn on the ground floor, away from the pool.
  const plain = rooms.filter((r) => !r.dbl);
  plain.sort((a, b) => dist2(b.cx, b.cz, pool.cx, pool.cz) - dist2(a.cx, a.cz, pool.cx, pool.cz));
  const spawn = rng.pick(plain.slice(0, Math.max(3, plain.length >> 1)));

  // Air quality per zone.
  for (const r of rooms) {
    const mk = () => rng.weighted({ clear: 46, foggy: 12, steamy: 9, dusty: 16, smog: 7, pollen: 6, gas: 1.4 });
    r.air = [mk(), mk()];
    if (r.dbl) r.air = [rng.pick(['clear', 'clear', 'foggy']), 'clear'];
    if (r.id === spawn.id) r.air[0] = 'clear';
  }

  return { rooms, own, doors, stairs, atrium, pool: poolInfo, spawn: spawn.id, rng };
}

export function roomAt(L, x, z) {
  const i = Math.floor(x / C), j = Math.floor(z / C);
  if (i < 0 || j < 0 || i >= N || j >= N) return null;
  return L.rooms[L.own[i][j]];
}
// A zone is one room on one storey; double-height rooms are a single zone.
export function zoneKey(r, y) { return r.id * 2 + (!r.dbl && y >= H - 0.35 ? 1 : 0); }
