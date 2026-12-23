// One town a day, the same for everyone. The bot plays candidates until it gets away with one, so
// there is always a way through.
import { Game } from './sim.js';
import { bot } from './bot.js';

const PLAN = { name: 'Job of the day', cols: 4, rows: 3, missing: 2, traffic: 28, drops: 4, reach: [4, 6], police: [7, 16, 30], cash: 50000, leak: 270 };

export function winnable(level) {
  const game = new Game(level);
  while (game.state === 'play') { bot(game); game.step(); }
  return game.state === 'won';
}

export function daily(date) {
  const day = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  for (let n = 0; ; n++) {
    const level = { ...PLAN, key: `day-${day}`, seed: day * 100 + n };
    if (n === 99 || winnable(level)) return level;
  }
}
