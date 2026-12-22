// Generates many layouts and checks that every room can be reached on both storeys.
import { generate, N } from '../src/layout.js';
let max = 0, up = 0;
const n = 3000;
for (let s = 1; s <= n; s++) {
  const L = generate(s * 31337);
  for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) if (L.own[x][z] < 0) throw new Error(`seed ${s}: hole`);
  for (const level of [0, 1]) {
    const ids = L.rooms.filter((r) => level === 0 || r.dbl || r.upper).map((r) => r.id);
    const seen = new Set([L.atrium.room]), q = [L.atrium.room];
    while (q.length) { const c = q.pop(); for (const d of L.rooms[c].doors[level]) { const o = d.a === c ? d.b : d.a; if (!seen.has(o)) { seen.add(o); q.push(o); } } }
    if (ids.some((i) => !seen.has(i))) throw new Error(`seed ${s}: level ${level} disconnected`);
  }
  max = Math.max(max, L.rooms.length); up += L.rooms.filter((r) => r.upper).length;
}
console.log(`ok: ${n} layouts connected; most rooms ${max}, mean upper rooms ${(up / n).toFixed(1)}`);
