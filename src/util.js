// Seeded randomness and small maths helpers.
export class Rng {
  constructor(seed) { this.s = (seed >>> 0) || 1; }
  f() {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  // Rolls for what 1.1.0 adds come from their own stream, so the 1.0.0 building underneath stays the same.
  side(fn) { const s = this.s; this.s = this.t ?? (Math.imul(s, 48271) >>> 0 || 7); try { return fn(); } finally { this.t = this.s; this.s = s; } }
  range(a, b) { return a + (b - a) * this.f(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  chance(p) { return this.f() < p; }
  pick(a) { return a[Math.floor(this.f() * a.length)]; }
  sign() { return this.f() < 0.5 ? -1 : 1; }
  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.f() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  weighted(obj) {
    const ks = Object.keys(obj);
    let t = 0;
    for (const k of ks) t += obj[k];
    let r = this.f() * t;
    for (const k of ks) { r -= obj[k]; if (r <= 0) return k; }
    return ks[ks.length - 1];
  }
}
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const pickr = (a) => a[Math.floor(Math.random() * a.length)];
