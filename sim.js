// The game's rules, with no drawing, sound or clock. step() moves everything on by one 60th of a second.
import { buildCity, place, route, turnAt } from './city.js';
import { rng } from './rng.js';

export const STEP = 1 / 60;
export const CAR = 20;
const GAP = 7;            // between bumpers in a queue
const ASK = 42;           // how far before the line a car asks to cross
const CATCH = 23;
const KIND = {
  town: { top: 62, push: 70 },
  runner: { top: 74, push: 80 },
  police: { top: 104, push: 120 },
};
const BRAKE = 170;

export class Game {
  constructor(level) {
    this.level = level;
    this.random = rng(level.seed * 7919 + 13);
    this.city = buildCity(level);
    this.cars = [];
    this.time = 0;
    this.flips = 0;
    this.cash = level.cash;
    this.drops = 0;
    this.state = 'play';     // play, won, caught, empty (all the money blew out of the bag)
    this.events = [];        // what happened in the last step, for sound and effects
    this.nextTown = 0;
    this.inside = this.city.lanes.filter((l) => !l.from.edge && !l.to.edge);
    this.entries = this.city.lanes.filter((l) => l.from.edge);

    for (let i = 0; i < level.traffic * 0.7; i++) this.#addTown(this.random.pick(this.inside), this.random.next());
    const start = this.entries[this.random.int(this.entries.length)];
    start.cars.length = 0;
    this.cars = this.cars.filter((c) => c.path !== start);
    this.runner = this.#add('runner', start, 40);
    this.#nextDrop();
    this.police = level.police.map((at) => ({ at, car: null, entry: null }));
  }

  flip(junction) {
    if (this.state !== 'play') return;
    junction.open = 1 - junction.open;
    this.flips++;
    this.events.push({ type: 'flip', junction });
  }

  step() {
    this.events.length = 0;
    if (this.state !== 'play') return;
    this.time += STEP;
    this.cash = Math.max(0, this.cash - this.level.leak * STEP);
    this.#arrivals();
    for (const car of this.cars) this.#plan(car);
    for (const car of this.cars) this.#move(car);
    this.cars = this.cars.filter((c) => !c.gone);
    this.#checkDrop();
    this.#checkCaught();
    if (this.state === 'play' && this.cash === 0) {
      this.state = 'empty';
      this.events.push({ type: 'empty' });
    }
  }

  // ---- Cars arriving

  #add(kind, lane, s) {
    const car = { kind, path: lane, s, v: KIND[kind].top * 0.6, next: null, granted: null, gone: false, tint: this.random.int(5), waited: 0 };
    car.pos = place(lane, s);
    lane.cars.push(car);
    lane.cars.sort((a, b) => b.s - a.s);
    this.cars.push(car);
    if (kind === 'town') car.next = this.#wander(lane);
    return car;
  }

  #addTown(lane, where) {
    const s = CAR + where * (lane.length - 2 * CAR);
    if (lane.cars.some((c) => Math.abs(c.s - s) < CAR + GAP)) return;
    this.#add('town', lane, s);
  }

  #arrivals() {
    this.nextTown -= STEP;
    const town = this.cars.reduce((n, c) => n + (c.kind === 'town'), 0);
    if (this.nextTown <= 0 && town < this.level.traffic) {
      const free = this.entries.filter((l) => !l.cars.some((c) => c.s < 50));
      if (free.length) this.#add('town', this.random.pick(free), 0);
      this.nextTown = 0.35;
    }
    for (const unit of this.police) {
      if (unit.car || this.time < unit.at - 3) continue;
      if (!unit.entry) {
        // Far from the runner, and not where it is about to be. The warning shows for three seconds.
        const far = (l) => Math.hypot(l.x - this.runner.pos.x, l.y - this.runner.pos.y);
        const choices = [...this.entries].sort((a, b) => far(b) - far(a)).slice(0, 4);
        unit.entry = this.random.pick(choices);
        this.events.push({ type: 'warning' });
      }
      if (this.time >= unit.at && !unit.entry.cars.some((c) => c.s < 34)) unit.car = this.#add('police', unit.entry, 0);
    }
  }

  // ---- Choosing the way

  #wander(lane) {
    if (lane.to.edge) return null;
    const ways = lane.to.out.filter((o) => o !== lane.back);
    const straight = ways.find((o) => o.ux * lane.ux + o.uy * lane.uy > 0.8);
    return straight && this.random.next() < 0.62 ? straight : this.random.pick(ways);
  }

  #nextDrop() {
    const here = this.runner.path.points ? this.runner.path.to : this.runner.path;
    const [near, far] = this.level.reach;
    const all = this.inside.filter((lane) => lane !== here)
      .map((lane) => ({ lane, way: route(here, (l) => l === lane) })).filter((o) => o.way);
    const fits = all.filter((o) => o.way.length >= near && o.way.length <= far);
    this.drop = this.random.pick(fits.length ? fits : all).lane;
    this.way = route(here, (l) => l === this.drop);
  }

  #aim(car) {
    if (car.kind === 'town') return this.#wander(car.path);
    if (car.kind === 'runner') return this.way[this.way.indexOf(car.path) + 1] ?? null;
    const target = this.runner.path.points ? this.runner.path.to : this.runner.path;
    if (car.path === target || car.path.to.edge) return this.#wander(car.path);
    return route(car.path, (l) => l === target || l === target.back)?.[1] ?? this.#wander(car.path);
  }

  // ---- Driving

  #plan(car) {
    const { top, push } = KIND[car.kind];
    let room = Infinity;   // free road ahead of the front bumper
    let pace = 0;          // speed of whatever is at the end of it
    const path = car.path;
    const ahead = path.cars[path.cars.indexOf(car) - 1];
    if (ahead) {
      room = ahead.s - car.s - CAR;
      pace = ahead.v;
    } else if (path.points) {
      const last = path.to.cars.at(-1);
      if (last) { room = path.length - car.s + last.s - CAR; pace = last.v; }
      if (path.points) {
        // Two cars from one lane can share the start of their turns.
        for (const other of path.from.to.using) {
          if (other.path === path || other.path.from !== path.from || other === car || other.s <= car.s) continue;
          if (other.s < 26) { const gap = other.s - car.s - CAR; if (gap < room) { room = gap; pace = other.v; } }
        }
      }
    } else if (!path.to.edge) {
      const line = path.length - car.s - CAR / 2;
      if (!car.granted && line < ASK) this.#ask(car);
      if (!car.granted) {
        room = line - 2;
      } else {
        const last = car.granted.cars.at(-1) ?? car.next.cars.at(-1);
        if (last) {
          room = (last.path === car.granted ? 0 : car.granted.length) + path.length - car.s + last.s - CAR;
          pace = last.v;
        }
      }
    }
    const safe = room - GAP;
    const limit = safe <= 0 ? 0 : Math.min(top, pace * 0.9 + Math.sqrt(2 * BRAKE * safe) * 0.62);
    car.want = limit;
    car.v += Math.max(-BRAKE * 2.2 * STEP, Math.min(push * STEP, limit - car.v));
    if (safe <= 0.2) car.v = Math.min(car.v, Math.max(0, pace));
    if (car.v < 0) car.v = 0;
    car.waited = car.v < 4 ? car.waited + STEP : 0;
  }

  #ask(car) {
    const junction = car.path.to;
    if (!car.next) car.next = this.#aim(car);
    if (car.kind !== 'police' && junction.open !== car.path.axis) return;
    if (!car.next) return;
    const turn = turnAt(junction, car.path, car.next);
    if (junction.using.some((other) => turn.blocks.has(other.granted ?? other.path))) return;
    // Don't block the junction: there has to be room on the far side.
    const coming = junction.using.filter((o) => (o.granted ?? o.path).to === car.next).length;
    const last = car.next.cars.at(-1);
    const space = last ? last.s - CAR / 2 + (last.v > 25 ? CAR : 0) : Infinity;
    if (space < (coming + 1) * (CAR + GAP)) return;
    car.granted = turn;
    junction.using.push(car);
  }

  #move(car) {
    car.s += car.v * STEP;
    const path = car.path;
    if (car.s >= path.length) {
      if (!path.points && path.to.edge) {
        path.cars.splice(path.cars.indexOf(car), 1);
        car.gone = true;
        return;
      }
      if (path.points || car.granted) {
        path.cars.splice(path.cars.indexOf(car), 1);
        car.s -= path.length;
        if (path.points) {
          path.from.to.using.splice(path.from.to.using.indexOf(car), 1);
          car.path = path.to;
          car.next = this.#aim(car);
        } else {
          car.path = car.granted;
          car.granted = null;
        }
        car.path.cars.push(car);
      } else {
        car.s = path.length;
        car.v = 0;
      }
    }
    car.pos = place(car.path, car.s);
  }

  // ---- Winning and losing

  #checkDrop() {
    if (this.runner.path !== this.drop || this.runner.s < this.drop.length / 2) return;
    this.drops++;
    this.events.push({ type: 'drop', pos: this.runner.pos });
    if (this.drops >= this.level.drops) {
      this.state = 'won';
      this.events.push({ type: 'won' });
    } else {
      this.#nextDrop();
      this.runner.next = this.#aim(this.runner);
    }
  }

  #checkCaught() {
    this.near = Infinity;
    for (const { car } of this.police) {
      if (!car) continue;
      const gap = Math.hypot(car.pos.x - this.runner.pos.x, car.pos.y - this.runner.pos.y);
      this.near = Math.min(this.near, gap);
      if (gap < CATCH && this.state === 'play') {
        this.state = 'caught';
        this.events.push({ type: 'caught', by: car });
      }
    }
  }
}
