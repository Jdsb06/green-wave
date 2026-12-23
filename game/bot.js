// Plays the game with the same one move a person has: flipping a junction. It looks four times a
// second, opens the way for the runner, and shuts it for the nearest police car otherwise.
export function bot(game) {
  if (Math.round(game.time * 60) % 15) return;
  const wanted = new Map();
  for (const { car } of game.police) {
    if (car && !car.path.points && !car.path.to.edge) wanted.set(car.path.to, 1 - car.path.axis);
  }
  const lane = game.runner.path.points ? game.runner.path.to : game.runner.path;
  const at = game.way.indexOf(lane);
  for (const next of [game.way[at + 1], lane]) {
    if (next && next !== game.drop && !next.to.edge) wanted.set(next.to, next.axis);
  }
  if (lane === game.drop) wanted.set(lane.to, lane.axis);
  for (const [junction, axis] of wanted) if (junction.open !== axis) game.flip(junction);
}
export const idle = () => {};
