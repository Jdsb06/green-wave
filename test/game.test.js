import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, CAR } from '../game/sim.js';
import { buildCity } from '../game/city.js';
import { levels } from '../game/levels.js';
import { daily, winnable } from '../game/daily.js';
import { bot } from '../game/bot.js';

const play = (level, player = () => {}, each = () => {}) => {
  const game = new Game(level);
  while (game.state === 'play') { player(game); game.step(); each(game); }
  return game;
};

for (const level of levels) {
  test(`${level.name}: the bot gets away, and doing nothing loses`, () => {
    assert.ok(winnable(level));
    assert.notEqual(play(level).state, 'won');
  });
}

test('the job of the day can be won on each of the next 60 days, and is the same for everyone', () => {
  for (let i = 0; i < 60; i++) {
    const level = daily(new Date(2027, 0, 1 + i));
    assert.ok(winnable(level), level.key);
  }
  assert.deepEqual(daily(new Date(2027, 0, 5, 9)), daily(new Date(2027, 0, 5, 23)));
});

test('the same taps give the same game', () => {
  const [a, b] = [play(levels[4], bot), play(levels[4], bot)];
  assert.deepEqual([a.time, a.cash, a.flips, a.cars.map((c) => c.s)], [b.time, b.cash, b.flips, b.cars.map((c) => c.s)]);
});

test('no two cars ever overlap in a queue, and no crossing paths are used at once', () => {
  for (const level of levels.slice(2)) {
    play({ ...level, leak: 0 }, bot, (game) => {
      for (const lane of game.city.lanes) {
        lane.cars.forEach((car, i) => {
          if (i) assert.ok(lane.cars[i - 1].s - car.s > CAR - 1, `${level.name} at ${game.time}: ${lane.cars[i - 1].s - car.s}`);
        });
      }
      for (const junction of game.city.junctions) {
        const turns = junction.using.map((c) => c.granted ?? c.path);
        for (const a of turns) for (const b of turns) assert.ok(!a.blocks.has(b));
      }
    });
  }
});

test('ordinary cars and the getaway car never enter on red', () => {
  const game = new Game(levels[3]);
  const before = new Map();
  while (game.state === 'play') {
    bot(game);
    for (const j of game.city.junctions) before.set(j, new Set(j.using));
    game.step();
    for (const j of game.city.junctions) {
      for (const car of j.using) {
        if (car.kind === 'police' || before.get(j).has(car)) continue;
        assert.equal((car.granted ?? car.path).from.axis, j.open);
      }
    }
  }
});

test('every junction in 300 towns has at least three ways, two of them inside the town', () => {
  for (let seed = 0; seed < 300; seed++) {
    for (const j of buildCity({ cols: 5, rows: 4, seed, missing: 4 }).junctions) {
      assert.ok(j.out.length >= 3);
      assert.ok(j.out.filter((l) => !l.to.edge).length >= 2);
    }
  }
});
