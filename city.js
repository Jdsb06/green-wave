// Builds the street plan: junctions, one lane each way between them, and the paths through each
// junction with the pairs that would collide.
import { rng } from './rng.js';

export const JUNCTION = 25;   // from a junction's middle to its stop lines
const LANE = 8;               // from the middle of the road to the middle of a lane
const STUB = 130;             // roads that lead off the map
const CLEAR = 14;             // two paths closer than this can't be used at once

export function buildCity({ cols, rows, seed, missing = 0 }) {
  const random = rng(seed);
  const gapX = 215, gapY = 190;
  const nodes = [];
  const at = (c, r) => nodes[r * cols + c];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      nodes.push({
        id: nodes.length, c, r, edge: false, out: [], in: [],
        x: STUB + c * gapX + (random.next() - 0.5) * 56,
        y: STUB + r * gapY + (random.next() - 0.5) * 46,
      });
    }
  }
  const width = STUB * 2 + (cols - 1) * gapX;
  const height = STUB * 2 + (rows - 1) * gapY;

  const roads = [];
  const join = (a, b, axis) => roads.push({ a, b, axis });
  for (let r = 0; r < rows; r++) for (let c = 0; c + 1 < cols; c++) join(at(c, r), at(c + 1, r), 0);
  for (let c = 0; c < cols; c++) for (let r = 0; r + 1 < rows; r++) join(at(c, r), at(c, r + 1), 1);

  // Leave out a few roads: never two at one junction, and none at a corner, where the only other
  // ways out would lead off the map.
  const corner = (n) => (n.c === 0 || n.c === cols - 1) && (n.r === 0 || n.r === rows - 1);
  const thinned = new Set();
  for (let tries = 0, left = missing; left > 0 && tries < 200; tries++) {
    const road = random.pick(roads);
    if ([road.a, road.b].some((n) => corner(n) || thinned.has(n))) continue;
    thinned.add(road.a).add(road.b);
    roads.splice(roads.indexOf(road), 1);
    left--;
  }

  const stub = (node, x, y, axis) => {
    const end = { id: nodes.length, x, y, edge: true, out: [], in: [] };
    nodes.push(end);
    join(node, end, axis);
  };
  for (let r = 0; r < rows; r++) {
    stub(at(0, r), -30, at(0, r).y, 0);
    stub(at(cols - 1, r), width + 30, at(cols - 1, r).y, 0);
  }
  for (let c = 0; c < cols; c++) {
    stub(at(c, 0), at(c, 0).x, -30, 1);
    stub(at(c, rows - 1), at(c, rows - 1).x, height + 30, 1);
  }

  const lanes = [];
  for (const road of roads) {
    const pair = [lane(road.a, road.b), lane(road.b, road.a)];
    pair[0].back = pair[1];
    pair[1].back = pair[0];
    road.lanes = pair;
    function lane(from, to) {
      const long = Math.hypot(to.x - from.x, to.y - from.y);
      const ux = (to.x - from.x) / long, uy = (to.y - from.y) / long;
      const start = from.edge ? 0 : JUNCTION, stop = to.edge ? 0 : JUNCTION;
      const made = {
        id: lanes.length, from, to, axis: road.axis, ux, uy, length: long - start - stop,
        x: from.x + ux * start + uy * LANE, y: from.y + uy * start - ux * LANE, cars: [],
      };
      lanes.push(made);
      from.out.push(made);
      to.in.push(made);
      return made;
    }
  }

  for (const node of nodes) {
    if (node.edge) continue;
    node.turns = new Map();
    node.using = [];
    node.open = random.int(2);
    for (const a of node.in) for (const b of node.out) if (a.back !== b) node.turns.set(`${a.id}-${b.id}`, turn(a, b));
    const all = [...node.turns.values()];
    for (const t of all) t.blocks = new Set(all.filter((o) => o !== t && o.from !== t.from && touches(t, o)));
  }
  return { cols, rows, width, height, nodes, junctions: nodes.filter((n) => !n.edge), roads, lanes };
}

function turn(from, to) {
  const x0 = from.x + from.ux * from.length, y0 = from.y + from.uy * from.length;
  const x2 = to.x, y2 = to.y;
  // The bend's corner is where the two lanes' lines meet; going straight on, it is halfway.
  const cross = from.ux * to.uy - from.uy * to.ux;
  let x1 = (x0 + x2) / 2, y1 = (y0 + y2) / 2;
  if (Math.abs(cross) > 0.4) {
    const k = ((x2 - x0) * to.uy - (y2 - y0) * to.ux) / cross;
    x1 = x0 + from.ux * k;
    y1 = y0 + from.uy * k;
  }
  const points = [];
  let length = 0;
  for (let i = 0; i <= 12; i++) {
    const t = i / 12, u = 1 - t;
    const p = { x: u * u * x0 + 2 * u * t * x1 + t * t * x2, y: u * u * y0 + 2 * u * t * y1 + t * t * y2, s: 0 };
    if (i) length += Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y);
    p.s = length;
    points.push(p);
  }
  return { from, to, points, length, cars: [] };
}

const touches = (a, b) => a.points.some((p) => b.points.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < CLEAR));

export const turnAt = (node, from, to) => node.turns.get(`${from.id}-${to.id}`);

/** Where a car is on a lane or a turn, and which way it faces. */
export function place(path, s) {
  if (!path.points) return { x: path.x + path.ux * s, y: path.y + path.uy * s, ux: path.ux, uy: path.uy };
  let i = 1;
  while (i < path.points.length - 1 && path.points[i].s < s) i++;
  const a = path.points[i - 1], b = path.points[i];
  const span = b.s - a.s || 1, t = (s - a.s) / span;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, ux: (b.x - a.x) / span, uy: (b.y - a.y) / span };
}

/** The lanes to follow from a lane to the nearest lane that passes the test. */
export function route(start, isGoal) {
  if (isGoal(start)) return [start];
  const best = new Map([[start, { cost: 0, via: null }]]);
  const open = [start];
  while (open.length) {
    open.sort((a, b) => best.get(b).cost - best.get(a).cost);
    const lane = open.pop();
    if (lane !== start && isGoal(lane)) {
      const path = [];
      for (let l = lane; l; l = best.get(l).via) path.unshift(l);
      return path;
    }
    if (lane.to.edge) continue;
    for (const next of lane.to.out) {
      if (next === lane.back || (next.to.edge && !isGoal(next))) continue;
      const cost = best.get(lane).cost + lane.length + 2 * JUNCTION;
      if (best.has(next) && best.get(next).cost <= cost) continue;
      best.set(next, { cost, via: lane });
      if (!open.includes(next)) open.push(next);
    }
  }
  return null;
}
