// Needs, injuries and illnesses. Every bar reads the same way: empty is good, full is bad.
import { clamp, rnd } from './util.js';

export const STATS = {
  hunger: { name: 'Hunger', color: '#c98a3a', icon: 'M7 2v7a3 3 0 0 0 2 2.8V22h2V11.8A3 3 0 0 0 13 9V2h-1.5v6h-1V2h-1v6h-1V2zM17 2c-2 1-3 4-3 7 0 2 1 3 2 3.5V22h2V2z', what: 'How empty your stomach is. Past 70 your health starts to drain.', up: 'Time, running, swimming, vomiting.', down: 'Eat: canned food, rats, spiders, garbage. Most of it has a price.' },
  thirst: { name: 'Thirst', color: '#4a90b8', icon: 'M12 2s7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13z', what: 'How dehydrated you are. Fills faster than hunger.', up: 'Time, running, fever, steam, vomiting.', down: 'Drink: rain puddles, buckets, the pool. None of it is clean.' },
  radiation: { name: 'Radiation', color: '#c9b52e', icon: 'M12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM8 4.5 10.5 9a3.5 3.5 0 0 0-2 3H3a9 9 0 0 1 5-7.5zM16 4.5a9 9 0 0 1 5 7.5h-5.5a3.5 3.5 0 0 0-2-3zM8 19.7l2.6-4.5a3.5 3.5 0 0 0 2.8 0l2.6 4.5a9 9 0 0 1-8 0z', what: 'Dose absorbed from waste barrels. Clears very slowly.', up: 'Standing near yellow waste barrels. Listen for the clicking.', down: 'Iodine tablets, distance, time.' },
  infection: { name: 'Infection', color: '#7f9a35', icon: 'M12 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4zM4 5.4 5.4 4l2.8 2.8-1.4 1.4zM15.8 17.2l1.4-1.4L20 18.6 18.6 20z', what: 'Bacteria, amoebas and parasites. Illness shows up minutes after exposure.', up: 'Pool water, dirty drinks, rusty nails, used needles, mosquitoes, eating filth.', down: 'Antibiotics. A brain amoeba needs a full course.' },
  breathe: { name: 'Breathe', color: '#9fb4bd', icon: 'M11 3h2v7c3 0 3-3 5-3 3 0 4 6 4 10 0 3-2 4-4 3-3-1-4-3-4-6v-2h-4v2c0 3-1 5-4 6-2 1-4 0-4-3 0-4 1-10 4-10 2 0 2 3 5 3z', what: 'How starved of air you are. When full you suffocate.', up: 'Being underwater, gas, smog, pollen, dust, asbestos, sprinting.', down: 'Clean air. A respirator halves bad air. Asbestos scars never clear.' },
  vision: { name: 'Vision', color: '#b9a7d6', icon: 'M12 5c6 0 10 7 10 7s-4 7-10 7S2 12 2 12s4-7 10-7zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', what: 'How badly your sight is failing: blur, warping, dark edges.', up: 'Steam, gas, acid fumes, fever, a brain infection, blows to the head.', down: 'Time in clean air, painkillers.' },
  bones: { name: 'Bones', color: '#d5cdb6', icon: 'M5 3a3 3 0 0 1 3 3l10 10a3 3 0 1 1-1 5 3 3 0 0 1-3-3L4 8a3 3 0 1 1 1-5z', what: 'Damage to your legs and joints. Past 45 something is broken and you limp.', up: 'Falls, bear traps, collapsing stairs, tripping.', down: 'A splint. Rest helps a little.' },
  energy: { name: 'Energy', color: '#d9a62b', icon: 'M13 2 4 14h6l-1 8 9-12h-6z', what: 'How exhausted you are. When full you cannot run and you swim badly.', up: 'Running, jumping, swimming, hitting things, fever.', down: 'Stand still or crouch. Food helps.' },
  conductivity: { name: 'Conductivity', color: '#58b7d8', icon: 'M12 2s6 7 6 11.5a6 6 0 0 1-12 0C6 9 12 2 12 2zm1 6-4 6h3l-1 4 4-6h-3z', what: 'How wet you are, so how easily current passes through you. It multiplies every shock.', up: 'Pool water, puddles, steam, dripping rain.', down: 'Drying off.' },
  mental: { name: 'Mental state', color: '#a35f8d', icon: 'M12 3a8 8 0 0 0-8 8c0 3 2 5 3 6v4h8v-3h2a2 2 0 0 0 2-2v-3l2-1-2-4a8 8 0 0 0-7-5zm-1 4h2v5h-2zm0 6h2v2h-2z', what: 'How close you are to losing it. When high you hear and see things that are not there.', up: 'Darkness, being watched, blood on the walls, pain, filth.', down: 'Light, a full stomach, reading by a lamp.' },
  poison: { name: 'Poison', color: '#5f9a3c', icon: 'M12 2a8 8 0 0 0-8 8c0 3 1.5 5 4 6v4h8v-4c2.5-1 4-3 4-6a8 8 0 0 0-8-8zM9 9a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm6 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z', what: 'Venom and toxins in your blood. Hurts you from 40 upward.', up: 'Big spiders, poison gas, toxic barrels, eating spiders or garbage.', down: 'Antidote, time.' },
  chemical: { name: 'Chemical', color: '#a9c23a', icon: 'M9 2h6v2h-1v5l6 10a2 2 0 0 1-2 3H6a2 2 0 0 1-2-3l6-10V4H9zm-1 14h8l-2-4h-4z', what: 'Burns and corrosive exposure.', up: 'Spilled acid, battery acid, leaking barrels.', down: 'Rinse off in water, bandages, time.' },
};
export const KEYS = Object.keys(STATS);

const ILL = {
  amoeba: { onset: [100, 170], start: 'Your stomach cramps. Something from the water is inside you.', tick: (s, dt) => { s.raw('infection', 0.32 * dt); s.raw('thirst', 0.05 * dt); }, hurt: 0.12 },
  brain: { onset: [130, 200], start: 'A splitting headache. The walls are moving. Brain amoeba.', tick: (s, dt) => { s.raw('infection', 0.4 * dt); s.raw('mental', 0.2 * dt); s.floor.vision = Math.min(78, (s.floor.vision || 0) + 0.45 * dt); }, hurt: 0.34 },
  malaria: { onset: [90, 180], start: 'Chills, then burning. Malaria.', tick: (s, dt) => { const f = Math.max(0, Math.sin(s.time * 0.09)); s.raw('infection', 0.18 * dt); s.raw('energy', 2.2 * f * dt); s.raw('vision', 2 * f * dt); s.raw('thirst', 0.12 * f * dt); }, hurt: 0.13 },
  tetanus: { onset: [120, 200], start: 'Your jaw is locking up. Tetanus.', tick: (s, dt) => { s.raw('infection', 0.2 * dt); s.raw('energy', 0.7 * dt); s.raw('bones', 0.05 * dt); }, hurt: 0.1 },
  blood: { onset: [80, 160], start: 'The needle mark is black and hot. Blood infection.', tick: (s, dt) => { s.raw('infection', 0.45 * dt); }, hurt: 0.16 },
  gut: { onset: [35, 80], start: 'You are going to be sick.', tick: (s, dt) => { s.raw('infection', 0.12 * dt); if (Math.random() < dt / 28) { s.raw('hunger', 8); s.raw('thirst', 10); s.log('You vomit.', 'bad'); s.onVomit?.(); } }, hurt: 0.05, lasts: 150 },
};

export class Survival {
  constructor(log) {
    this.log = log; this.time = 0; this.health = 100; this.pain = 0; this.dead = false; this.cause = '';
    this.v = Object.fromEntries(KEYS.map((k) => [k, 0])); this.floor = {}; this.said = {}; this.ill = [];
    this.respirator = false; this.painless = 0; this.lastHurt = 99; this.pulse = {};
  }
  raw(k, d) { this.v[k] = clamp(this.v[k] + d, this.floor[k] || 0, 100); }
  add(k, d, quiet) {
    this.raw(k, d);
    if (d > 0) this.pulse[k] = 1;
    if (!quiet && d >= 4) this.say('up' + k, `Your ${STATS[k].name.toLowerCase()} level went up`, 6, d >= 15 ? 'bad' : '');
  }
  say(id, text, gap, cls) { if (this.time - (this.said[id] ?? -999) < gap) return; this.said[id] = this.time; this.log(text, cls); }
  hurt(d, cause) {
    if (this.dead || d <= 0) return;
    if (this.painless > 0) d *= 0.75;
    this.health -= d; this.cause = cause || this.cause; this.pain = Math.min(1, this.pain + d / 22); this.lastHurt = 0;
    this.onHurt?.(d);
    if (this.health <= 0) { this.health = 0; this.dead = true; }
  }
  catch(id) {
    if (this.ill.some((i) => i.id === id)) return;
    this.ill.push({ id, t: rnd(...ILL[id].onset), on: 0 });
  }
  has(id) { return this.ill.some((i) => i.id === id && i.on); }
  cure() {
    let n = 0;
    this.ill = this.ill.filter((i) => { if (i.id === 'brain' && !i.dosed) { i.dosed = true; i.on = Math.min(i.on, 1); return true; } n++; return false; });
    if (!this.ill.some((i) => i.id === 'brain')) this.floor.vision = 0;
    this.raw('infection', -60);
    return n;
  }
  tick(dt, c) {
    this.time += dt; this.lastHurt += dt; this.pain = Math.max(0, this.pain - dt * 0.35); this.painless = Math.max(0, this.painless - dt);
    const v = this.v, r = (k, d) => this.raw(k, d * dt);
    r('hunger', 0.112 + (c.running ? 0.1 : 0) + (c.swimming ? 0.08 : 0));
    r('thirst', 0.165 + (c.running ? 0.16 : 0));
    r('energy', c.running ? 5.5 : c.swimming ? 2.6 : c.still ? -5 : -1.6);
    if (c.air > 0 && !c.under) { r('breathe', c.air * (this.respirator ? 0.45 : 1)); } else if (!c.under) r('breathe', c.running ? 0.8 : -9);
    if (c.under) r('breathe', 4.2);
    r('radiation', -0.05); r('poison', -0.11); r('chemical', c.swimming ? -3 : -0.12); r('bones', -0.025); r('vision', -1.3);
    r('conductivity', c.swimming ? 60 : -1.1);
    if (!this.ill.some((i) => i.on)) r('infection', -0.04);
    r('mental', c.dark ? 0.42 : -0.14); if (this.health < 35) r('mental', 0.1);

    for (const i of this.ill) {
      const d = ILL[i.id];
      if (!i.on) { i.t -= dt; if (i.t <= 0) { i.on = 0.01; this.log(d.start, 'bad'); } continue; }
      i.on += dt; d.tick(this, dt); this.drain(d.hurt * dt * Math.min(1, 0.4 + i.on / 120), i.id === 'brain' ? 'a brain amoeba' : i.id === 'amoeba' ? 'an amoeba infection' : i.id === 'malaria' ? 'malaria' : i.id === 'tetanus' ? 'tetanus' : i.id === 'blood' ? 'blood poisoning' : 'food poisoning');
    }
    this.ill = this.ill.filter((i) => !(ILL[i.id].lasts && i.on > ILL[i.id].lasts));

    const over = (k, a) => Math.max(0, (v[k] - a) / (100 - a));
    let d = 0;
    const take = (k, a, rate, cause) => { const q = over(k, a) * rate; if (q > 0) { d += q; this.drain(q * dt, cause); } };
    take('hunger', 70, 0.45, 'starvation'); take('thirst', 70, 0.65, 'dehydration'); take('radiation', 45, 0.9, 'radiation sickness');
    take('infection', 65, 0.6, 'infection'); take('breathe', 88, 11, c.under ? 'drowning' : 'suffocation'); take('poison', 40, 1.2, 'poison'); take('chemical', 45, 0.9, 'chemical burns');
    if (d === 0 && v.hunger < 55 && v.thirst < 60 && !this.ill.some((i) => i.on) && this.lastHurt > 12) this.health = Math.min(100, this.health + 0.22 * dt);

    const warn = [['hunger', 55, 'You need food'], ['thirst', 50, 'You need water'], ['hunger', 82, 'You are starving'], ['thirst', 82, 'You are dying of thirst'], ['energy', 92, 'You are exhausted'], ['breathe', 60, c.under ? 'You are running out of air' : 'You cannot breathe in here'], ['radiation', 40, 'Your skin prickles. Radiation.'], ['mental', 65, 'You are losing your mind'], ['poison', 45, 'The poison is spreading'], ['infection', 50, 'You feel feverish'], ['vision', 55, 'You can barely see'], ['chemical', 45, 'Your skin is burning'], ['bones', 45, 'Something in your leg is broken']];
    for (const [k, a, t] of warn) if (v[k] > a) this.say('w' + t, t, k === 'breathe' ? 14 : 75, a > 50 ? 'bad' : '');
  }
  drain(d, cause) { if (this.dead) return; this.health -= d; this.cause = cause; if (this.health <= 0) { this.health = 0; this.dead = true; } }
  get limp() { return this.v.bones > 45 ? clamp((this.v.bones - 30) / 60, 0.3, 1) * (this.painless > 0 ? 0.45 : 1) : 0; }
}
