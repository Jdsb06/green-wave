# Green Wave

You run the traffic lights. Get the getaway car across town.

![The museum job](docs/museum.png)

**[Play it](https://jdsb06.github.io/green-wave/)** or read the [five-page overview](docs/overview.pdf).

You never touch the car. It follows its route, obeys every light so as not to be noticed, and leaks money out of a torn bag the whole way. You choose which road may go at each junction. The police ignore red lights, but they can't drive through a queue, so every red you set is a wall made of other people's cars.

## Play

```sh
npm start        # http://127.0.0.1:4320, needs Node 22
```

There is nothing to install or build. The `game` folder is a static site that any web host can serve.

- **Mouse or touch:** tap a junction to switch its lights.
- **Keyboard:** the junctions map to `QWERT / ASDFG / ZXCVB`, laid out as on the map. The biggest town adds the number row on top. Letters appear after the first key press. Esc pauses.
- **Watch the bot:** add `?bot` to the address and pick a job.

Six jobs, from a corner shop to the central bank, and one new town a day.

## How AI was used

| Tool | What it did |
|---|---|
| Claude (Claude Code, Opus 5.6) | Wrote the idea, code, level settings, art (drawn in code), sounds (made from oscillators), tests and this README |

The game itself runs no AI model. The bot in `game/bot.js` is about 20 lines of ordinary code with three jobs: it plays behind the menu, it tests the levels, and it plays each day's town before you get it, so there is always a way through.

### Levels tuned by playing them

`npm run playtest -- --seeds 40` plays each job's settings in 40 different towns. The bot has the same single move you have. "Idle" never touches a light.

| Job | Bot gets away | Idle gets away |
|---|---|---|
| Corner shop | 25 of 40 | 0 of 40 |
| Post office | 26 of 40 | 0 of 40 |
| Jeweller | 20 of 40 | 0 of 40 |
| Casino | 10 of 40 | 0 of 40 |
| Museum | 7 of 40 | 0 of 40 |
| Central bank | 4 of 40 | 0 of 40 |

The six towns in the game were picked from those the bot can win. No person has tested the difficulty yet.

## Code

| File | What it is |
|---|---|
| `game/city.js` | Street plan from a seed: roads, lanes, turns, and which turns would collide |
| `game/sim.js` | The rules: driving, queues, junctions, police, drops. No drawing, sound or clock |
| `game/bot.js`, `game/daily.js` | The bot, and the job of the day |
| `game/draw.js` | The map, drawn once, and everything that moves on it |
| `game/sound.js`, `game/main.js` | Sounds; menus, input and the loop |

The simulation runs in fixed steps from a seed, so the same taps always give the same game. The tests use that to play whole jobs:

```sh
npm test
```

They check that every job and the next 60 daily towns can be won, that doing nothing loses, that cars never overlap in a queue, that crossing paths are never used at once, and that only police run reds.

## Credits

[Overpass](https://github.com/RedHatOfficial/Overpass) is the typeface, under the SIL Open Font License. No other art, sound, library or engine is used. MIT licence.
