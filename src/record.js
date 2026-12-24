// What is kept between games on this device: totals, best times, rare finds.
const KEY = 'rtt-record';
export const RARE = {
  vase: ['Golden vase', 'Somebody hid it well'], mask: ['Full-face respirator', 'The good one, still sealed'], pistol: ['Pistol', 'A few rounds left in it'], rifle: ['Rifle', 'Far too heavy to have been forgotten'], bazooka: ['Bazooka', 'Nobody can explain this one'],
  grenade: ['Hand grenade', 'The pin is still in'], redtar: ['Red tarantula', 'You held it in your hand'], secret: ['A door that was not on the plans', 'Found and opened'], infested: ['The spider room', 'You walked in anyway'], frozen: ['The frozen room', 'Your breath hangs in the air'],
  drowned: ['The drowned room', 'You let the water out'], worker: ['The facility worker', 'Somebody was still on shift'], burger: ['A fresh burger', 'Nobody knows how'], licked: ['Licked the breaker', 'You had to know'], limb: ['Lost a limb', 'You are now disabled'], halved: ['Lost everything below the ribs', 'It was quick'], fakeleg: ['False leg', 'Somebody left without it'], fakearm: ['False arm', 'The fingers still move'], press: ['The iron press', 'It does not give things back'], bat: ['A bat', 'It was asleep until you came'], chem: ['Glowing chemistry', 'Do not drop it'], grinder: ['The saw in the floor', 'One building in a thousand'], headless: ['Lost your head', 'Watch the pipes'],
};
const blank = () => ({ games: 0, wins: 0, deaths: 0, win: null, death: null, deathBy: '', causes: {}, rare: {}, kills: 0 });
let R; try { R = { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { R = blank(); }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(R)); } catch { /* private mode */ } };
export const record = () => R;
// Returns true when this result is a new best.
export function finish(won, t, cause, seed) { let best = false; R.games++; if (won) { R.wins++; if (R.win === null || t < R.win.t) { R.win = { t, seed }; best = true; } } else { R.deaths++; R.causes[cause] = (R.causes[cause] || 0) + 1; if (R.death === null || t < R.death.t) { R.death = { t, seed, cause }; best = true; } } save(); return best; }
export function found(id) { const first = !R.rare[id]; R.rare[id] = (R.rare[id] || 0) + 1; save(); return first; }
export function wipe() { R = blank(); save(); }
