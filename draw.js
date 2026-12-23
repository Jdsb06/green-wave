// Draws the town and what moves in it. The town is drawn once, on a canvas of its own.
import { JUNCTION, place } from './city.js';
import { rng } from './rng.js';

const INK = '#16222c', LAND = '#dbe4ea', ROAD = '#f8fafb', KERB = '#93a5b2', PARK = '#a5d3a0', TREE = '#7fba7b';
const ROOFS = ['#bccad5', '#c6d2db', '#b1c1cd'], WALL = '#96a9b7';
const GO = '#0a9a4a', STOP = '#d92c2c', RUNNER = '#e6007a', POLICE = '#1d3fd1';
const TOWN = ['#71818d', '#8d9aa4', '#5f7280', '#a9763f', '#4f7f8a'];
const STREETS = ['Alibi Row', 'Bail Road', 'Hush Lane', 'Lookout Hill', 'Witness Way', 'Duffel Street', 'Mask Avenue',
  'Safe Street', 'Tunnel Road', 'Ledger Lane', 'Decoy Drive', 'Patsy Place'];

export class View {
  constructor(canvas) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d');
    this.town = document.createElement('canvas');
    this.notes = [];
    this.rings = [];
    this.turned = new Map();
    this.showKeys = false;
  }

  show(game) {
    this.game = game;
    this.notes = [];
    this.rings = [];
    this.turned = new Map(game.city.junctions.map((j) => [j, j.open]));
    this.resize();
  }

  resize() {
    if (!this.game) return;
    const { canvas } = this;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const w = innerWidth, h = innerHeight;
    canvas.width = this.town.width = w * ratio;
    canvas.height = this.town.height = h * ratio;
    const { width, height } = this.game.city;
    // On a tall screen the map is laid on its side, so the town fills it.
    this.tall = h > w;
    const [mw, mh] = this.tall ? [height, width] : [width, height];
    const top = this.tall ? 118 : 64;
    this.k = Math.min(w / (mw - 90), (h - top) / (mh - 90));
    this.dx = (w - mw * this.k) / 2;
    this.dy = top + (h - top - mh * this.k) / 2;
    this.ratio = ratio;
    this.#drawTown();
  }

  /** Point the canvas at map units. */
  #aim(c) {
    const k = this.k * this.ratio, x = this.dx * this.ratio, y = this.dy * this.ratio;
    if (this.tall) c.setTransform(0, k, k, 0, x, y);
    else c.setTransform(k, 0, 0, k, x, y);
  }

  toMap(px, py) {
    const x = (px - this.dx) / this.k, y = (py - this.dy) / this.k;
    return this.tall ? { x: y, y: x } : { x, y };
  }

  junctionAt(px, py) {
    const p = this.toMap(px, py);
    let best = null, near = 85;
    for (const j of this.game.city.junctions) {
      const d = Math.hypot(j.x - p.x, j.y - p.y);
      if (d < near) { near = d; best = j; }
    }
    return best;
  }

  // Letters have to be drawn upright and unmirrored whichever way the map lies.
  #text(c, text, x, y, { size, color, angle = 0, weight = 700, halo }) {
    c.save();
    c.translate(x, y);
    if (this.tall) c.transform(0, 1, 1, 0, 0, 0);
    c.rotate(angle);
    c.font = `${weight} ${size}px Overpass, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (halo) { c.strokeStyle = halo; c.lineWidth = 4; c.lineJoin = 'round'; c.strokeText(text, 0, 1); }
    c.fillStyle = color;
    c.fillText(text, 0, 1);
    c.restore();
  }

  // ---- The town

  #drawTown() {
    const c = this.town.getContext('2d');
    const { city, level } = this.game;
    const random = rng(level.seed + 5);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = LAND;
    c.fillRect(0, 0, this.town.width, this.town.height);
    this.#aim(c);
    this.#blocks(c, city, random);

    const line = (width, color) => {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.lineCap = 'round';
      for (const { a, b } of city.roads) {
        // Roads off the map carry on past the edge of the screen.
        const out = b.edge ? 40 : 1;
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(a.x + (b.x - a.x) * out, a.y + (b.y - a.y) * out);
        c.stroke();
      }
    };
    line(39, KERB);
    line(35, ROAD);
    c.setLineDash([7, 9]);
    c.lineCap = 'butt';
    c.strokeStyle = '#c3ced6';
    c.lineWidth = 1.5;
    for (const { a, b } of city.roads) {
      const long = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / long, uy = (b.y - a.y) / long;
      c.beginPath();
      c.moveTo(a.x + ux * 34, a.y + uy * 34);
      const end = b.edge ? 4000 : long - 34;
      c.lineTo(a.x + ux * end, a.y + uy * end);
      c.stroke();
    }
    c.setLineDash([]);
    this.#streetNames(c, city, random);
  }

  #blocks(c, city, random) {
    // The junction grid, with one more row and column all round for the blocks at the edge.
    const { cols, rows } = city;
    const node = (col, row) => {
      const ic = Math.max(0, Math.min(cols - 1, col)), ir = Math.max(0, Math.min(rows - 1, row));
      const n = city.nodes[ir * cols + ic];
      return { x: n.x + (col - ic) * 215, y: n.y + (row - ir) * 190 };
    };
    for (let r = -3; r < rows + 2; r++) {
      for (let q = -3; q < cols + 2; q++) {
        const corners = [node(q, r), node(q + 1, r), node(q + 1, r + 1), node(q, r + 1)];
        const at = (u, v) => {
          const [a, b, d, e] = corners;
          return { x: (a.x * (1 - u) + b.x * u) * (1 - v) + (e.x * (1 - u) + d.x * u) * v,
            y: (a.y * (1 - u) + b.y * u) * (1 - v) + (e.y * (1 - u) + d.y * u) * v };
        };
        const quad = (u0, v0, u1, v1, dy = 0) => {
          c.beginPath();
          for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) { const p = at(u, v); c.lineTo(p.x, p.y + dy); }
          c.closePath();
          c.fill();
        };
        const mu = 0.135, mv = 0.15;
        if (random.next() < 0.17) {
          c.fillStyle = PARK;
          quad(mu, mv, 1 - mu, 1 - mv);
          c.fillStyle = TREE;
          for (let i = 0; i < 11; i++) {
            const p = at(0.2 + random.next() * 0.6, 0.22 + random.next() * 0.56);
            c.beginPath(); c.arc(p.x, p.y, 5 + random.next() * 5, 0, 7); c.fill();
          }
          continue;
        }
        const across = 2 + random.int(2), down = 1 + random.int(2);
        const gu = 0.022, gv = 0.028;
        const cuts = Array.from({ length: across + 1 }, (_, i) => (i === 0 || i === across ? i / across : (i + (random.next() - 0.5) * 0.4) / across));
        for (let i = 0; i < across; i++) {
          for (let j = 0; j < down; j++) {
            if (random.next() < 0.08) continue;
            const u0 = mu + (1 - 2 * mu) * cuts[i] + gu, u1 = mu + (1 - 2 * mu) * cuts[i + 1] - gu;
            const v0 = mv + (1 - 2 * mv) * (j / down) + gv, v1 = mv + (1 - 2 * mv) * ((j + 1) / down) - gv;
            c.fillStyle = WALL;
            quad(u0, v0, u1, v1, 4);
            c.fillStyle = random.pick(ROOFS);
            quad(u0, v0, u1, v1);
          }
        }
      }
    }
  }

  #streetNames(c, city, random) {
    const names = [...STREETS];
    const label = (road) => {
      if (!road || !names.length) return;
      const name = names.splice(random.int(names.length), 1)[0];
      const { a, b } = road;
      let [dx, dy] = [b.x - a.x, b.y - a.y];
      if (this.tall) [dx, dy] = [dy, dx];
      let angle = Math.atan2(dy, dx);
      if (angle > Math.PI / 2 || angle <= -Math.PI / 2) angle += Math.PI;
      const long = Math.hypot(dx, dy);
      // Beside the road rather than on it, where the cars are.
      const nx = -(b.y - a.y) / long, ny = (b.x - a.x) / long;
      this.#text(c, name, (a.x + b.x) / 2 + nx * 28, (a.y + b.y) / 2 + ny * 28, { size: 12.5, color: '#33495a', angle, halo: LAND });
    };
    for (let r = 0; r < city.rows; r++) label(random.pick(city.roads.filter((o) => !o.b.edge && o.axis === 0 && o.a.r === r)));
    for (let q = 0; q < city.cols; q++) label(random.pick(city.roads.filter((o) => !o.b.edge && o.axis === 1 && o.a.c === q)));
  }

  // ---- What moves

  effects(events) {
    for (const e of events) {
      if (e.type === 'drop') this.rings.push({ ...e.pos, age: 0, color: GO });
      if (e.type === 'caught') this.rings.push({ ...e.by.pos, age: 0, color: POLICE });
      if (e.type === 'flip') this.rings.push({ x: e.junction.x, y: e.junction.y, age: 0, color: INK, small: true });
    }
  }

  tick(dt, still) {
    const { game } = this;
    for (const [j, shown] of this.turned) this.turned.set(j, shown + (j.open - shown) * Math.min(1, dt * 16));
    for (const ring of this.rings) ring.age += dt;
    this.rings = this.rings.filter((r) => r.age < 0.8);
    if (still) return;
    const { pos, v } = game.runner;
    if (Math.random() < dt * (3 + v / 9)) {
      this.notes.push({ x: pos.x - pos.ux * 11, y: pos.y - pos.uy * 11, vx: -pos.ux * 14 + (Math.random() - 0.5) * 26,
        vy: -pos.uy * 14 + (Math.random() - 0.5) * 26, turn: Math.random() * 6, spin: (Math.random() - 0.5) * 8, age: 0 });
    }
    for (const n of this.notes) {
      n.age += dt;
      n.x += n.vx * dt; n.y += n.vy * dt; n.turn += n.spin * dt;
      n.vx *= 1 - 1.6 * dt; n.vy *= 1 - 1.6 * dt; n.spin *= 1 - dt;
    }
    this.notes = this.notes.filter((n) => n.age < 5);
  }

  draw(time) {
    const { c, game } = this;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.town, 0, 0);
    this.#aim(c);
    this.#way(c, time);
    for (const j of game.city.junctions) this.#lights(c, j);
    for (const n of this.notes) {
      c.save();
      c.globalAlpha = Math.min(1, 5 - n.age);
      c.translate(n.x, n.y); c.rotate(n.turn);
      c.fillStyle = '#2f9e55'; c.fillRect(-4, -2.2, 8, 4.4);
      c.fillStyle = '#d9f2df'; c.fillRect(-1.3, -1.3, 2.6, 2.6);
      c.restore();
    }
    for (const car of game.cars) if (car !== game.runner) this.#car(c, car, time);
    this.#car(c, game.runner, time);
    this.#warnings(c, time);
    for (const r of this.rings) {
      c.globalAlpha = 1 - r.age / 0.8;
      c.strokeStyle = r.color;
      c.lineWidth = r.small ? 2 : 6;
      c.beginPath(); c.arc(r.x, r.y, (r.small ? 16 : 10) + r.age * (r.small ? 20 : 90), 0, 7); c.stroke();
      c.globalAlpha = 1;
    }
  }

  #way(c, time) {
    const { runner, way, drop, state } = this.game;
    const lane = runner.path.points ? runner.path.to : runner.path;
    const rest = way.slice(way.indexOf(lane));
    c.beginPath();
    c.moveTo(runner.pos.x, runner.pos.y);
    rest.forEach((l, i) => {
      if (i || runner.path.points) {
        const from = i ? rest[i - 1] : runner.path.from;
        c.quadraticCurveTo(...corner(from, l), l.x, l.y);
      }
      const end = place(l, l === drop ? l.length / 2 : l.length);
      c.lineTo(end.x, end.y);
    });
    c.strokeStyle = RUNNER;
    c.lineWidth = 5;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.setLineDash([1, 11]);
    c.lineDashOffset = -time * 26;
    c.stroke();
    c.setLineDash([]);

    if (state !== 'play') return;
    const at = place(drop, drop.length / 2);
    // On the side of the road that has no street name, which is the left of a road's first lane.
    const side = drop.id % 2 ? -46 : 30;
    const x = at.x + at.uy * side, y = at.y - at.ux * side;
    const beat = 1 + Math.sin(time * 5) * 0.07;
    c.strokeStyle = RUNNER; c.lineWidth = 3;
    c.beginPath(); c.moveTo(at.x, at.y); c.lineTo(x, y); c.stroke();
    c.fillStyle = RUNNER;
    c.beginPath(); c.arc(x, y, 17 * beat, 0, 7); c.fill();
    this.#text(c, '$', x, y, { size: 22, color: '#fff', weight: 800 });
  }

  #lights(c, j) {
    for (const lane of j.in) {
      const p = place(lane, lane.length);
      const open = j.open === lane.axis;
      c.lineCap = 'round';
      if (!open) {
        c.strokeStyle = STOP; c.lineWidth = 5;
        c.beginPath(); c.moveTo(p.x - p.uy * 6.5, p.y + p.ux * 6.5); c.lineTo(p.x + p.uy * 6.5, p.y - p.ux * 6.5); c.stroke();
      }
    }
    // The bar points along the road that may go.
    const road = (axis) => { const l = j.in.find((o) => o.axis === axis); return Math.atan2(l.uy, l.ux); };
    const a = road(0), b = road(1);
    let swing = b - a;
    while (swing > Math.PI / 2) swing -= Math.PI;
    while (swing < -Math.PI / 2) swing += Math.PI;
    if (Math.abs(swing) < 0.8) swing += Math.PI / 2;
    c.save();
    c.translate(j.x, j.y);
    c.fillStyle = INK;
    c.beginPath(); c.arc(0, 0, 14, 0, 7); c.fill();
    c.rotate(a + swing * this.turned.get(j));
    c.strokeStyle = '#2fd277'; c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-7, 0); c.lineTo(7, 0); c.stroke();
    c.restore();
    if (this.showKeys && j.key) this.#text(c, j.key, j.x + JUNCTION + 6, j.y + JUNCTION + 6, { size: 17, color: INK, weight: 800, halo: '#fff' });
  }

  #car(c, car, time) {
    const { x, y, ux, uy } = car.pos;
    c.save();
    c.transform(ux, uy, -uy, ux, x, y);
    const body = car.kind === 'runner' ? RUNNER : car.kind === 'police' ? '#fff' : TOWN[car.tint];
    if (car.kind !== 'town') { c.fillStyle = '#fff'; box(c, -12.5, -7.5, 25, 15, 5); }
    if (car.kind === 'police') { c.fillStyle = POLICE; box(c, -11.5, -6.5, 23, 13, 4); }
    c.fillStyle = body;
    if (car.kind === 'police') c.fillRect(-4, -6.5, 8, 13);
    else box(c, -10, -5.5, 20, 11, 3.5);
    c.fillStyle = 'rgba(10,20,30,.55)';
    if (car.kind !== 'police') { c.fillRect(2, -4.2, 3.6, 8.4); c.fillRect(-7, -4, 2.6, 8); }
    if (car.kind === 'police') {
      const on = Math.floor(time * 7) % 2;
      c.fillStyle = on ? '#ff2b2b' : '#3d6bff'; c.fillRect(-2, -6, 4, 6);
      c.fillStyle = on ? '#3d6bff' : '#ff2b2b'; c.fillRect(-2, 0, 4, 6);
    }
    c.restore();
  }

  #warnings(c, time) {
    for (const unit of this.game.police) {
      if (!unit.entry || (unit.car && this.game.time > unit.at + 0.6)) continue;
      const p = place(unit.entry, 102);
      c.fillStyle = Math.floor(time * 6) % 2 ? POLICE : STOP;
      c.beginPath(); c.arc(p.x, p.y, 19, 0, 7); c.fill();
      this.#text(c, '!', p.x, p.y, { size: 26, color: '#fff', weight: 900 });
    }
  }
}

function corner(from, to) {
  const x0 = from.x + from.ux * from.length, y0 = from.y + from.uy * from.length;
  const cross = from.ux * to.uy - from.uy * to.ux;
  if (Math.abs(cross) < 0.4) return [(x0 + to.x) / 2, (y0 + to.y) / 2];
  const k = ((to.x - x0) * to.uy - (to.y - y0) * to.ux) / cross;
  return [x0 + from.ux * k, y0 + from.uy * k];
}

function box(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
