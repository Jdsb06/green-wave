// Plays every level with the bot and with no hands at all.
//   node tools/playtest.js            the levels as they are
//   node tools/playtest.js --seeds 30 each level on 30 other towns
import { Game, STEP } from '../game/sim.js';
import { levels } from '../game/levels.js';
import { bot, idle } from '../game/bot.js';

export function play(level, player, limit = 300) {
  const game = new Game(level);
  while (game.state === 'play' && game.time < limit) { player(game); game.step(); }
  return game;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const count = Number(process.argv[process.argv.indexOf('--seeds') + 1]) || 0;
  for (const level of levels) {
    const line = [level.name.padEnd(13)];
    for (const [name, player] of [['bot', bot], ['idle', idle]]) {
      if (count) {
        const games = Array.from({ length: count }, (_, i) => play({ ...level, seed: 1000 + i }, player));
        const won = games.filter((g) => g.state === 'won').length;
        const stuck = games.filter((g) => g.state === 'play').length;
        line.push(`${name} won ${won}/${count}${stuck ? ` (${stuck} ran out of time)` : ''}`.padEnd(40));
      } else {
        const g = play(level, player);
        line.push(`${name} ${g.state} at ${g.time.toFixed(0)}s, ${g.drops}/${level.drops} drops, ${g.flips} flips, ${Math.round(g.cash)} left`.padEnd(58));
      }
    }
    console.log(line.join(' '));
  }
}
