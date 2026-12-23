import { Game, STEP } from './sim.js';
import { View } from './draw.js';
import { Sound } from './sound.js';
import { levels } from './levels.js';
import { daily } from './daily.js';
import { bot } from './bot.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(key) { try { return localStorage.getItem(`green-wave-${key}`); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(`green-wave-${key}`, value); } catch { /* private window */ } },
};
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
};

const view = new View($('map'));
const sound = new Sound(store.get('muted') === 'yes');
// Add ?bot to the address to watch the bot play the job you pick.
const watching = new URLSearchParams(location.search).has('bot');
let game, level;
let demo = true;        // the bot plays behind the menu
let paused = false;
let last = 0, owed = 0, after = 0;

// ---- Starting and ending a job

function start(next) {
  level = next;
  game = new Game(level);
  demo = false;
  paused = false;
  owed = 0;
  nameKeys();
  view.show(game);
  $('card').hidden = true;
  $('hud').hidden = false;
  document.activeElement?.blur();
}

function menu() {
  demo = true;
  paused = false;
  runDemo();
  $('hud').hidden = true;
  const today = new Date();
  const row = (label, note, go) => el('li', {}, el('button', { type: 'button', onclick: () => { sound.wake(); go(); } }, label, el('span', { textContent: note })));
  card(
    el('h1', { textContent: 'Green Wave' }),
    el('p', { className: 'big', textContent: 'You run the traffic lights. Get the getaway car across town.' }),
    el('ul', {},
      ...levels.map((l) => row(l.name, best(l) ? `Best ${money(best(l))}` : money(l.cash), () => start(l))),
      row('Job of the day', today.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }), () => start(daily(today)))),
  );
}

const best = (l) => Number(store.get(`best-${l.key ?? l.name}`)) || 0;

function card(...parts) {
  $('card').replaceChildren(...parts.filter(Boolean));
  $('card').hidden = false;
  $('card').scrollTop = 0;
}

function finish() {
  const again = el('button', { type: 'button', textContent: 'Try again', onclick: () => start(level) });
  const jobs = el('button', { type: 'button', textContent: 'All jobs', onclick: menu });
  if (game.state === 'won') {
    const before = best(level);
    const kept = Math.round(game.cash);
    if (kept > before && !watching) store.set(`best-${level.key ?? level.name}`, kept);
    const next = levels[levels.indexOf(level) + 1];
    const on = next && levels.includes(level) && el('button', { type: 'button', className: 'main', textContent: `Next: ${next.name}`, onclick: () => start(next) });
    card(el('h1', { textContent: 'Clean away' }),
      el('p', { className: 'big', textContent: `${money(kept)} made it. ${money(level.cash - kept)} is blowing around town.` }),
      before && kept > before ? el('p', { textContent: `Your best was ${money(before)}.` }) : null,
      el('div', { className: 'row' }, on, again, jobs));
  } else {
    again.className = 'main';
    const text = game.state === 'caught'
      ? 'Red lights stop the police only when another car is waiting in front of them.'
      : 'All the money blew out of the bag. Keep the car moving.';
    card(el('h1', { textContent: game.state === 'caught' ? 'Caught' : 'Empty bag' }),
      el('p', { className: 'big', textContent: `${game.drops} of ${level.drops} drops made.` }),
      el('p', { textContent: text }),
      el('div', { className: 'row' }, again, jobs));
  }
  $('hud').hidden = true;
  $('card').querySelector('button').focus({ preventScroll: true });
}

function pause(on) {
  if (demo || game.state !== 'play' || paused === on) return;
  paused = on;
  if (!on) { $('card').hidden = true; return; }
  sound.danger(Infinity);
  card(el('h1', { textContent: 'Paused' }), el('div', { className: 'row' },
    el('button', { type: 'button', className: 'main', textContent: 'Carry on', onclick: () => pause(false) }),
    el('button', { type: 'button', textContent: 'Start over', onclick: () => start(level) }),
    muteButton(),
    el('button', { type: 'button', textContent: 'All jobs', onclick: menu })));
}

function muteButton() {
  const text = () => (sound.muted ? 'Sound on' : 'Sound off');
  const button = el('button', { type: 'button', textContent: text() });
  button.onclick = () => {
    sound.wake();
    sound.mute(!sound.muted);
    store.set('muted', sound.muted ? 'yes' : 'no');
    button.textContent = text();
  };
  return button;
}

function runDemo() {
  level = levels[3];
  game = new Game({ ...level, seed: 1 + Math.floor(Math.random() * 500) });
  after = 0;
  view.show(game);
}

// ---- Playing

// The junctions sit under your left hand the way they sit on the map.
function nameKeys() {
  const rows = ['12345', 'QWERT', 'ASDFG', 'ZXCVB'].slice(level.rows > 3 ? 0 : 1);
  for (const j of game.city.junctions) j.key = rows[j.r]?.[j.c];
}

$('map').addEventListener('pointerdown', (event) => {
  if (demo || paused || game.state !== 'play') return;
  sound.wake();
  const junction = view.junctionAt(event.clientX, event.clientY);
  if (junction) game.flip(junction);
});
addEventListener('keydown', (event) => {
  if (demo || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === 'Escape') return pause(!paused);
  if (paused || game.state !== 'play') return;
  const junction = game.city.junctions.find((j) => j.key === event.key.toUpperCase());
  if (!junction) return;
  view.showKeys = true;
  game.flip(junction);
});
$('pause').onclick = () => pause(true);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
addEventListener('resize', () => view.resize());

function hint() {
  if (level !== levels[0] || game.state !== 'play') return '';
  if (!game.flips) return 'Tap a junction to switch its lights.';
  if (game.time < 7) return 'Keep the pink car’s way open.';
  if (game.police[0].entry) return 'Police ignore red lights. Block them with other cars.';
  return '';
}

function hud() {
  const set = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
  set('cash', money(game.cash));
  set('drops', `${game.drops} of ${level.drops} drops`);
  set('hint', hint());
}

function advance() {
  if (demo || watching) bot(game);
  game.step();
  view.effects(game.events);
  if (demo) return;
  for (const event of game.events) sound.play(event);
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  if (!paused) {
    // Taps between frames left their events for the next step to clear, so show them first.
    view.effects(game.events);
    if (!demo) game.events.forEach((e) => sound.play(e));
    game.events.length = 0;
    owed += dt;
    while (owed >= STEP) { owed -= STEP; if (game.state === 'play') advance(); }
    if (game.state !== 'play') {
      sound.danger(Infinity);
      after += dt;
      if (after > 1.1) { after = 0; if (demo) runDemo(); else if ($('card').hidden) finish(); }
    } else if (!demo) sound.danger(game.near);
  }
  view.tick(paused ? 0 : dt, paused || game.state !== 'play');
  view.draw(now / 1000);
  if (!demo) hud();
  requestAnimationFrame(frame);
}

menu();
document.fonts.load('700 12px Overpass').then(() => view.resize());
requestAnimationFrame(frame);
