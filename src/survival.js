// Needs, injuries and illnesses. Every bar reads the same way: empty is good, full is bad.
import { clamp, rnd } from './util.js';

export const STATS = {
  hunger: { name: 'Hunger', color: '#c98a3a', icon: 'M7 2v7a3 3 0 0 0 2 2.8V22h2V11.8A3 3 0 0 0 13 9V2h-1.5v6h-1V2h-1v6h-1V2zM17 2c-2 1-3 4-3 7 0 2 1 3 2 3.5V22h2V2z', what: 'How empty your stomach is. Past 70 your health starts to drain.', up: 'Time, running, swimming, vomiting.', down: 'Eat: canned food, rats, spiders, garbage. Most of it has a price.' },
  thirst: { name: 'Thirst', color: '#4a90b8', icon: 'M12 2s7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13z', what: 'How dehydrated you are. Fills faster than hunger.', up: 'Time, running, fever, steam, vomiting.', down: 'Drink: rain puddles, buckets, the pool. None of it is clean.' },
  radiation: { name: 'Radiation', color: '#c9b52e', icon: 'M12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM8 4.5 10.5 9a3.5 3.5 0 0 0-2 3H3a9 9 0 0 1 5-7.5zM16 4.5a9 9 0 0 1 5 7.5h-5.5a3.5 3.5 0 0 0-2-3zM8 19.7l2.6-4.5a3.5 3.5 0 0 0 2.8 0l2.6 4.5a9 9 0 0 1-8 0z', what: 'Dose absorbed from waste barrels. Clears very slowly.', up: 'Yellow waste barrels, and far more from ones that glow green. Listen for the clicking.', down: 'Iodine tablets, distance, time.' },
  infection: { name: 'Infection', color: '#7f9a35', icon: 'M12 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4zM4 5.4 5.4 4l2.8 2.8-1.4 1.4zM15.8 17.2l1.4-1.4L20 18.6 18.6 20z', what: 'Bacteria, amoebas and parasites. Illness shows up minutes after exposure.', up: 'Pool and flood water, dirty drinks, cuts, used needles, bites, sewage, mould, eating filth.', down: 'Antibiotics. A brain amoeba needs a full course.' },
  breathe: { name: 'Breathe', color: '#9fb4bd', icon: 'M11 3h2v7c3 0 3-3 5-3 3 0 4 6 4 10 0 3-2 4-4 3-3-1-4-3-4-6v-2h-4v2c0 3-1 5-4 6-2 1-4 0-4-3 0-4 1-10 4-10 2 0 2 3 5 3z', what: 'How starved of air you are. When full you suffocate.', up: 'Being underwater, gas, smog, pollen, dust, asbestos, sprinting.', down: 'Clean air. A respirator halves bad air. Asbestos scars never clear.' },
  vision: { name: 'Vision', color: '#b9a7d6', icon: 'M12 5c6 0 10 7 10 7s-4 7-10 7S2 12 2 12s4-7 10-7zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', what: 'How badly your sight is failing: blur, warping, dark edges.', up: 'Steam, gas, smoke, acid fumes, fever, pink eye, a brain infection, blows to the head.', down: 'Time in clean air, painkillers.' },
  bones: { name: 'Bones', color: '#d5cdb6', icon: 'M5 3a3 3 0 0 1 3 3l10 10a3 3 0 1 1-1 5 3 3 0 0 1-3-3L4 8a3 3 0 1 1 1-5z', what: 'Damage to your legs and joints. Past 45 something is broken and you limp.', up: 'Falls, bear traps, slipping, hitting metal with your bare hands.', down: 'A splint. Rest helps a little.' },
  energy: { name: 'Energy', color: '#d9a62b', icon: 'M13 2 4 14h6l-1 8 9-12h-6z', what: 'How exhausted you are. When full you cannot run and you swim badly.', up: 'Running, jumping, swimming, hitting things, fever.', down: 'Stand still or crouch. Food helps.' },
  conductivity: { name: 'Conductivity', color: '#58b7d8', icon: 'M12 2s6 7 6 11.5a6 6 0 0 1-12 0C6 9 12 2 12 2zm1 6-4 6h3l-1 4 4-6h-3z', what: 'How wet you are, so how easily current passes through you. It multiplies every shock.', up: 'Pool and flood water, puddles, steam, dripping rain, spraying pipes.', down: 'Drying off.' },
  mental: { name: 'Mental state', color: '#a35f8d', icon: 'M12 3a8 8 0 0 0-8 8c0 3 2 5 3 6v4h8v-3h2a2 2 0 0 0 2-2v-3l2-1-2-4a8 8 0 0 0-7-5zm-1 4h2v5h-2zm0 6h2v2h-2z', what: 'How close you are to losing it. When high you hear and see things that are not there.', up: 'Darkness, being watched, spiders and their webs, corpses, pain, filth, drugs wearing off.', down: 'Light, a full stomach, reading by a lamp.' },
  poison: { name: 'Poison', color: '#5f9a3c', icon: 'M12 2a8 8 0 0 0-8 8c0 3 1.5 5 4 6v4h8v-4c2.5-1 4-3 4-6a8 8 0 0 0-8-8zM9 9a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm6 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z', what: 'Venom and toxins in your blood. Hurts you from 40 upward.', up: 'Black widows, smaller spider bites, poison gas, toxic barrels, dirty syringes, eating spiders or garbage.', down: 'Antidote, time.' },
  chemical: { name: 'Chemical', color: '#a9c23a', icon: 'M9 2h6v2h-1v5l6 10a2 2 0 0 1-2 3H6a2 2 0 0 1-2-3l6-10V4H9zm-1 14h8l-2-4h-4z', what: 'Burns and corrosive exposure.', up: 'Spilled acid, battery acid, leaking barrels, oil, poison ivy.', down: 'Rinse off in water, bandages, time.' },
  temperature: { name: 'Temperature', color: '#d9683a', icon: 'M10 3a2 2 0 0 1 4 0v10.3a5 5 0 1 1-4 0zM11.2 7v7.2a3 3 0 1 0 1.6 0V7z', what: 'How far your body is from a healthy 37 °C, too cold or too hot. Past 55 it hurts you.', up: 'Cold: deep and flooded water, cold spray, being soaked. Hot: steam, boiling water, fire, fever.', down: 'Get dry, keep moving when cold, step away from heat when hot.' },
  hygiene: { name: 'Hygiene', color: '#8a7a52', icon: 'M8 3h8v3h-2v2c3 1 5 3 5 6v7H5v-7c0-3 2-5 5-6V6H8zM8 15v3h8v-3z', what: 'How filthy you are and how far your smell carries. Flies and mosquitoes follow it. Toilet and sleep needs are listed here too.', up: 'Sewage, slime, garbage, bodies, dirty mattresses, not finding a toilet in time.', down: 'Swimming, rain, washing. Use a toilet before you have to. Sleep on a mattress if you find one.' },
  blood: { name: 'Blood loss', color: '#9c1f1c', icon: 'M12 2s7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13zm-3 12a3 3 0 0 0 3 4v-2a1.5 1.5 0 0 1-1.500-2z', what: 'How much blood you have lost. Past 45 the edges go dark, past 80 you are dying of it.', up: 'Cuts, glass, shrapnel, bullets, bites. An opened vein does not stop by itself.', down: 'Bandages for cuts, gauze for a vein, then food, water and time.' },
  skin: { name: 'Burns', color: '#c2563a', icon: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-2 2-5 1-9z', what: 'Skin you have lost to heat, acid, frost or current. Burns let infection in.', up: 'Fire, boiling water, steam, acid, electric shocks, explosions, refrigerant.', down: 'Cold water, bandages, time.' },
  heart: { name: 'Heart', color: '#b8384a', icon: 'M12 21S3 14 3 8.500A4.500 4.500 0 0 1 12 6a4.500 4.500 0 0 1 9 2.500C21 14 12 21 12 21z', what: 'Strain on your heart. Past 85 it starts to misfire, and it can stop.', up: 'Running when exhausted, terror, shocks, stimulants, blood loss, great heat or cold.', down: 'Stand still, sleep, painkillers.' },
  hearing: { name: 'Hearing', color: '#7c8fa6', icon: 'M9 3a6 6 0 0 1 6 6c0 4-4 4-4 8a3 3 0 0 1-6 0h2a1 1 0 0 0 2 0c0-5 4-5 4-8a4 4 0 0 0-8 0H3a6 6 0 0 1 6-6zM17 4a9 9 0 0 1 0 11l-1.500-1.300a7 7 0 0 0 0-8.400z', what: 'Damage to your ears. When high everything sounds far away and you will not hear what is coming.', up: 'Gunshots, explosions, screaming steam.', down: 'Quiet.' },
  disease: { name: 'Disease', color: '#8f4fa8', icon: 'M12 2 3 7v5c0 5 4 9 9 10 5-1 9-5 9-10V7zm-1 5h2v4h4v2h-4v4h-2v-4H7v-2h4z', what: 'How serious the illnesses you are carrying are, all together.', up: 'Dirty water, rust in a wound, mosquitoes, rats, used needles, sewage in the eye, poison ivy, mould.', down: 'Antibiotics cure most. Dengue and a rash only pass with time.' },
};
export const KEYS = ['hunger', 'thirst', 'energy', 'breathe', 'temperature', 'infection', 'disease', 'poison', 'chemical', 'radiation', 'conductivity', 'vision', 'bones', 'mental', 'hygiene', 'blood', 'skin', 'heart', 'hearing'];

// danger 1 to 5 sets how much each adds to the disease bar. `abx: false` means antibiotics do nothing.
export const ILL = {
  amoeba: { name: 'Gut amoeba', from: 'dirty water', danger: 3, onset: [100, 170], start: 'Your stomach cramps. Something from the water is inside you.', cause: 'an amoeba infection', tick: (s, dt) => { s.raw('infection', 0.32 * dt); s.raw('thirst', 0.05 * dt); }, hurt: 0.12 },
  brain: { name: 'Brain amoeba', from: 'the deep pool', danger: 5, onset: [130, 200], start: 'A splitting headache. The walls are moving. Brain amoeba.', cause: 'a brain amoeba', tick: (s, dt) => { s.raw('infection', 0.4 * dt); s.raw('mental', 0.2 * dt); s.floor.vision = Math.min(78, (s.floor.vision || 0) + 0.45 * dt); }, hurt: 0.34 },
  malaria: { name: 'Malaria', from: 'mosquitoes', danger: 4, onset: [90, 180], start: 'Chills, then burning. Malaria.', cause: 'malaria', tick: (s, dt) => { const f = Math.sin(s.time * 0.09); s.raw('infection', 0.18 * dt); s.warm((f > 0 ? 3.4 : -2.4) * dt, 'Malaria'); if (f > 0) { s.raw('energy', 2.2 * f * dt); s.raw('vision', 2 * f * dt); s.raw('thirst', 0.1 * f * dt); } }, hurt: 0.13 },
  dengue: { name: 'Dengue fever', from: 'big mosquitoes', danger: 3, abx: false, onset: [80, 150], start: 'Your bones ache and your eyes burn. Dengue.', cause: 'dengue fever', tick: (s, dt) => { s.raw('bones', 0.14 * dt); s.raw('energy', 0.8 * dt); s.warm(2.2 * dt, 'Dengue fever'); }, hurt: 0.09, lasts: 420 },
  tetanus: { name: 'Tetanus', from: 'rusty metal', danger: 4, onset: [120, 200], start: 'Your jaw is locking up. Tetanus.', cause: 'tetanus', tick: (s, dt) => { s.raw('infection', 0.2 * dt); s.raw('energy', 0.7 * dt); s.raw('bones', 0.05 * dt); }, hurt: 0.1 },
  blood: { name: 'Blood poisoning', from: 'used needles', danger: 4, onset: [80, 160], start: 'The needle mark is black and hot. Blood infection.', cause: 'blood poisoning', tick: (s, dt) => { s.raw('infection', 0.45 * dt); s.warm(1.4 * dt, 'Blood poisoning'); }, hurt: 0.16 },
  gut: { name: 'Food poisoning', from: 'filthy food or water', danger: 2, onset: [35, 80], start: 'You are going to be sick.', cause: 'food poisoning', tick: (s, dt) => { s.raw('infection', 0.12 * dt); if (Math.random() < dt / 28) { s.raw('hunger', 8); s.raw('thirst', 10); s.log('You vomit.', 'bad'); s.onVomit?.(); } }, hurt: 0.05, lasts: 150 },
  wound: { name: 'Infected wound', from: 'a cut left open', danger: 3, onset: [110, 230], start: 'The cut has gone red and hot. It is infected.', cause: 'an infected wound', tick: (s, dt) => { s.raw('infection', 0.28 * dt); s.warm(0.9 * dt, 'Infected wound'); }, hurt: 0.09 },
  pinkeye: { name: 'Pink eye', from: 'sewage in the eye', danger: 1, onset: [12, 30], start: 'One eye is glued up and streaming. Pink eye.', cause: 'an infection', tick: (s, dt) => { s.raw('infection', 0.05 * dt); }, hurt: 0, lasts: 260 },
  rat: { name: 'Rat fever', from: 'rats and flood water', danger: 3, onset: [90, 170], start: 'Your calves ache and your eyes are red. Rat fever.', cause: 'rat fever', tick: (s, dt) => { s.raw('infection', 0.25 * dt); s.raw('energy', 0.6 * dt); s.warm(1.5 * dt, 'Rat fever'); }, hurt: 0.1 },
  worms: { name: 'Worms', from: 'water with worms in it', danger: 2, onset: [70, 140], start: 'Something is moving under your skin. Worms.', cause: 'parasites', tick: (s, dt) => { s.raw('hunger', 0.14 * dt); s.raw('mental', 0.07 * dt); }, hurt: 0.05 },
  lung: { name: 'Mould lung', from: 'mould spores', danger: 2, onset: [60, 130], start: 'You cannot stop coughing. The mould is in your lungs.', cause: 'mould in the lungs', tick: (s, dt) => { if (Math.random() < dt / 16) { s.raw('breathe', 9); s.onCough?.(); } }, hurt: 0.04 },
  rash: { name: 'Poison ivy rash', from: 'poison ivy', danger: 1, abx: false, onset: [15, 35], start: 'Your legs are blistering. That was poison ivy.', cause: 'a rash', tick: (s, dt) => { s.raw('chemical', 0.22 * dt); s.raw('mental', 0.05 * dt); }, hurt: 0.02, lasts: 200 },
};

export const DRUGS = {
  stim: { text: 'Your heart kicks. You could run for miles.', lasts: 45, end: 'It wears off all at once. You can barely stand.', after: (s) => { s.add('energy', 55, true, 'The drug wearing off'); s.add('mental', 10, true, 'The drug wearing off'); } },
  opioid: { text: 'Warm, slow, far away. Nothing hurts.', lasts: 50, end: 'The warmth drains out. Everything aches.', after: (s) => { s.add('mental', 14, true, 'The drug wearing off'); s.warm(-14, 'The drug wearing off'); } },
  trip: { text: 'The colours come loose from the walls.', lasts: 55, end: 'The walls hold still again. Mostly.', after: (s) => { s.add('mental', 8, true, 'The drug wearing off'); } },
  rot: { text: 'Whatever that was, it went bad years ago.', lasts: 20, end: 'The shaking stops.', after: () => {} },
};

const SHOW = new Set(['Time', 'Exertion', 'The dark']); // slow everyday drift: listed, but no number pops up
export class Survival {
  constructor(log) {
    this.log = log; this.time = 0; this.health = 100; this.pain = 0; this.dead = false; this.cause = '';
    this.v = Object.fromEntries(KEYS.map((k) => [k, 0])); this.floor = {}; this.said = {}; this.ill = []; this.heat = 0; // heat: -100 frozen to 100 boiling
    this.respirator = false; this.painless = 0; this.lastHurt = 99; this.pulse = {}; this.bleed = 0; this.drug = null; this.why = Object.fromEntries(KEYS.map((k) => [k, new Map()])); this.gain = {}; this.ctx = null; this.cuts = 0; this.vein = 0; this.guard = 0; this.fullMask = false; this.bladder = 12; this.bowel = 8; this.tired = 10;
  }
  say2(id, on, t, gap) { if (on) this.say(id, t, gap, 'bad'); }
  // How much of bad air gets through what is on your face.
  get filter() { return this.fullMask ? 0.05 : this.respirator ? 0.45 : 1; }
  // An opened vein does not stop by itself.
  cutVein(k = 1, how = 'Blood is pumping out of you. You need gauze.') { if (this.dead) return; if (this.vein < k) this.log(how, 'bad'); this.vein = Math.max(this.vein, k); this.bleed = Math.max(this.bleed, 30 * k); this.cuts++; this.drain(3 * k, 'a cut vein'); }
  // Every rise is written down with its reason, so the bars can explain themselves.
  note(k, d, why, n = 0) { why = why || (this.ctx && this.time - this.ctxT < 0.05 ? this.ctx : null); if (!why || d <= 0) return; why = why[0].toUpperCase() + why.slice(1); const m = this.why[k], q = m.get(why) || { n: 0, d: 0, t: 0 }; q.n += n; q.d += d; q.t = this.time; m.set(why, q); if (!SHOW.has(why)) this.gain[k] = (this.gain[k] || 0) + d; }
  raw(k, d, why, n) { const a = this.v[k]; this.v[k] = clamp(a + d, this.floor[k] || 0, 100); if (d > 0) this.note(k, this.v[k] - a, why, n); }
  add(k, d, quiet, why) {
    this.raw(k, d, why, 1);
    if (d > 0) this.pulse[k] = 1;
    if (!quiet && d >= 4) this.say('up' + k, `Your ${STATS[k].name.toLowerCase()} level went up`, 6, d >= 15 ? 'bad' : '');
  }
  // Body heat. Positive warms, negative chills; the bar shows distance from healthy.
  warm(d, why) { const a = Math.abs(this.heat); this.heat = clamp(this.heat + d, -100, 100); const b = Math.abs(this.heat); this.v.temperature = b; if (b > a) this.note('temperature', b - a, why); }
  say(id, text, gap, cls) { if (this.time - (this.said[id] ?? -999) < gap) return; this.said[id] = this.time; this.log(text, cls); }
  hurt(d, cause) {
    if (this.dead || d <= 0) return;
    if (cause) { this.ctx = cause; this.ctxT = this.time; }
    if (/fire|boil|steam|burn|acid|electr|shock|breaker|explo|voltage|heat|refriger/.test(cause || '')) this.raw('skin', d * (/acid|boil|fire|burn/.test(cause) ? 1.5 : 0.7), cause[0].toUpperCase() + cause.slice(1)); if (/electr|shock|voltage/.test(cause || '')) this.raw('heart', d * 1.3, 'Electric shock');
    if (this.painless > 0) d *= 0.75;
    this.health -= d; this.cause = cause || this.cause; this.pain = Math.min(1, this.pain + d / 22); this.lastHurt = 0;
    this.onHurt?.(d);
    if (this.health <= 0) { this.health = 0; this.dead = true; }
  }
  // Skin broken: it bleeds for a while, and if nobody bandages it, it may go bad.
  cut(n = 5, p = 0.12) { this.bleed = Math.max(this.bleed, n); this.cuts++; if (Math.random() < p) this.catch('wound'); }
  catch(id) {
    if (this.ill.some((i) => i.id === id)) return;
    this.ill.push({ id, t: rnd(...ILL[id].onset), on: 0 });
  }
  has(id) { return this.ill.some((i) => i.id === id && i.on); }
  cure() {
    let n = 0;
    this.ill = this.ill.filter((i) => { if (ILL[i.id].abx === false) return true; if (i.id === 'brain' && !i.dosed) { i.dosed = true; i.on = Math.min(i.on, 1); return true; } n++; return false; });
    if (!this.ill.some((i) => i.id === 'brain')) this.floor.vision = 0;
    this.raw('infection', -60);
    return n;
  }
  inject(kind) { this.drug = { kind, t: DRUGS[kind].lasts }; this.log(DRUGS[kind].text, kind === 'rot' ? 'bad' : ''); if (kind === 'opioid') this.painless = Math.max(this.painless, 50); if (kind === 'stim') this.raw('energy', -100); if (kind === 'trip') this.add('mental', 6, true, 'Hallucinating'); if (kind === 'rot') { this.add('poison', 26, false, 'A rotten injection'); this.onVomit?.(); } }
  tick(dt, c) {
    this.time += dt; this.lastHurt += dt; this.pain = Math.max(0, this.pain - dt * 0.35); this.painless = Math.max(0, this.painless - dt); this.bleed = Math.max(0, this.bleed - dt);
    if (this.drug) { const D = this.drug; D.t -= dt; if (D.kind === 'stim') { this.raw('energy', -4 * dt); this.raw('thirst', 0.12 * dt, 'Stimulants'); } if (D.t <= 0) { this.drug = null; this.log(DRUGS[D.kind].end, 'bad'); DRUGS[D.kind].after(this); } }
    const v = this.v, r = (k, d, w) => this.raw(k, d * dt, w);
    r('hunger', 0.052, 'Time'); if (c.running || c.swimming) r('hunger', 0.045, 'Exertion');
    r('thirst', 0.075, 'Time'); if (c.running) r('thirst', 0.075, 'Exertion');
    r('energy', c.running ? 5.5 : c.swimming ? 2.6 : c.still ? -5 : -1.6, 'Exertion');
    if (c.air > 0 && !c.under) { r('breathe', c.air * this.filter, c.airWhy); } else if (!c.under) r('breathe', c.running ? 0.8 : -9, 'Exertion');
    if (c.under) r('breathe', 4.2, 'Under water');
    r('radiation', -0.05); r('poison', -0.11); r('chemical', c.swimming ? -3 : -0.12); r('bones', -0.025); r('vision', -1.3);
    r('conductivity', c.swimming ? 60 : -1.1, 'Swimming');
    if (c.swimming) this.warm(-1.5 * dt, 'Cold water'); else { if (v.conductivity > 45) this.warm(-0.32 * dt, 'Being soaked'); const h = this.heat; this.heat = Math.abs(h) < 0.01 ? 0 : h - Math.sign(h) * Math.min(Math.abs(h), (0.5 + (h < 0 && c.running ? 1.3 : 0)) * dt); v.temperature = Math.abs(this.heat); }
    if (this.heat < -45) r('energy', 1.9, 'Cold'); if (this.heat > 40) r('thirst', 0.22, 'Heat');
    v.disease = clamp(this.ill.reduce((a, i) => a + (i.on ? ILL[i.id].danger * 13 * Math.min(1, 0.45 + i.on / 90) : 0), 0), 0, 100);
    if (!this.ill.some((i) => i.on)) r('infection', -0.04);
    // the slow ones
    this.bladder = Math.min(100, this.bladder + dt * 0.3); this.bowel = Math.min(100, this.bowel + dt * 0.17); this.tired = clamp(this.tired + dt * (0.045 + (v.energy > 75 ? 0.75 : 0) + (c.running ? 0.12 : 0)), 0, 100); r('hygiene', 0.035, 'Time'); if (this.tired > 85) r('energy', 1.8, 'No sleep');
    r('blood', this.bleed > 0 ? 0.1 + this.bleed * 0.022 : -0.12, this.vein ? 'An open vein' : 'Bleeding'); if (v.blood > 45) r('vision', 1.3 + (v.blood - 45) * 0.05, 'Blood loss'); if (v.blood > 55) { r('energy', 1.5, 'Blood loss'); r('heart', 0.5, 'Blood loss'); }
    r('skin', c.swimming ? -0.7 : -0.05); if (v.skin > 40) r('infection', 0.12, 'Open burns');
    r('heart', (c.running && v.energy > 70 ? 2.4 : c.running ? 0.25 : c.still ? -1.6 : -0.7) + (this.drug?.kind === 'stim' ? 1.3 : 0) + (c.fear > 0.6 ? 1.5 : 0) + (v.temperature > 60 ? 0.7 : 0), c.fear > 0.6 ? 'Terror' : 'Exertion');
    r('mental', c.dark ? 0.42 : -0.14, 'The dark'); if (this.health < 35) r('mental', 0.1, 'Pain');

    for (const i of this.ill) {
      const d = ILL[i.id];
      if (!i.on) { i.t -= dt; if (i.t <= 0) { i.on = 0.01; this.log(d.start, 'bad'); this.gain.disease = (this.gain.disease || 0) + d.danger * 13; this.pulse.disease = 1; } continue; }
      this.ctx = d.name; this.ctxT = this.time; i.on += dt; d.tick(this, dt); if (d.hurt) this.drain(d.hurt * dt * Math.min(1, 0.4 + i.on / 120), d.cause);
    }
    this.ctx = null; if (this.vein) { this.bleed = Math.max(this.bleed, 24 * this.vein); this.drain(0.42 * this.vein * dt, 'bleeding out'); this.say('vein', 'Blood keeps pumping out of you. Gauze would stop it.', 22, 'bad'); } if (this.bleed > 0) this.drain(0.12 * dt, 'blood loss');
    this.ill = this.ill.filter((i) => !(ILL[i.id].lasts && i.on > ILL[i.id].lasts));

    const over = (k, a) => Math.max(0, (v[k] - a) / (100 - a));
    let d = 0;
    const take = (k, a, rate, cause) => { const q = over(k, a) * rate; if (q > 0) { d += q; this.drain(q * dt, cause); } };
    take('hunger', 70, 0.45, 'starvation'); take('thirst', 70, 0.65, 'dehydration'); take('radiation', 45, 0.9, 'radiation sickness');
    take('infection', 65, 0.6, 'infection'); take('breathe', 88, 11, c.under ? 'drowning' : 'suffocation'); take('poison', 40, 1.2, 'poison'); take('chemical', 45, 0.9, 'chemical burns'); take('temperature', 55, 1.3, this.heat < 0 ? 'the cold' : 'the heat');
    take('blood', 72, 1.5, 'blood loss'); take('skin', 60, 0.5, 'burns'); if (v.heart > 84) { this.say('hrt', 'Your chest is a fist. Your heart is skipping. Stop.', 14, 'bad'); if (Math.random() < dt * (v.heart - 84) * 0.02) { this.hurt(rnd(8, 20), 'a heart attack'); this.raw('energy', 30); } }
    if (d === 0 && v.hunger < 55 && v.thirst < 60 && !this.ill.some((i) => i.on) && this.lastHurt > 12) this.health = Math.min(100, this.health + 0.22 * dt);

    const warn = [['hunger', 55, 'You need food'], ['thirst', 50, 'You need water'], ['hunger', 82, 'You are starving'], ['thirst', 82, 'You are dying of thirst'], ['energy', 92, 'You are exhausted'], ['breathe', 60, c.under ? 'You are running out of air' : 'You cannot breathe in here'], ['radiation', 40, 'Your skin prickles. Radiation.'], ['mental', 65, 'You are losing your mind'], ['poison', 45, 'The poison is spreading'], ['infection', 50, 'You feel feverish'], ['vision', 55, 'You can barely see'], ['chemical', 45, 'Your skin is burning'], ['bones', 45, 'Something in your leg is broken'], ['temperature', 45, this.heat < 0 ? 'You cannot stop shivering' : 'You are burning up']];
    for (const [k, a, t] of warn) if (v[k] > a) this.say('w' + t, t, k === 'breathe' ? 14 : 75, a > 50 ? 'bad' : '');
  }
  drain(d, cause) { if (this.dead) return; this.health -= d; this.cause = cause; if (this.health <= 0) { this.health = 0; this.dead = true; } }
  get limp() { return this.v.bones > 45 ? clamp((this.v.bones - 30) / 60, 0.3, 1) * (this.painless > 0 ? 0.45 : 1) : 0; }
}
