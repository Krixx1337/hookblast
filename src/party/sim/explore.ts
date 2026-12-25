import { vec, type Vec2 } from '@hookblast/physics';
import { createRound, step } from '.';
import { ARENAS } from './arenas';
import { physicsAt } from './physics';
import { random, type State } from './state';
import { terrainOf } from './terrain';
import { BODY_HALF } from './tuning';
import type { ArenaId, Block, Input } from './types';

/** Finds out what a player can really reach, by trying it in the simulation. For tests. */

export const DRY = ARENAS.filter(({ event, alone }) => event === 'dry' && !alone).map(({ id }) => id);

/** Every different layout of an arena, as a round for one player where falling in only costs the try. */
export function layoutsOf(id: ArenaId): State[] {
  const known = new Map<string, State>();
  for (let seed = 0; seed < 40; seed++) {
    const round = createRound({ event: 'playground', arena: id, seed, difficulty: 'normal', rules: { crates: {} }, drivers: [{ kind: 'human' }] }) as State;
    round.nextCrate = Infinity;
    known.set(JSON.stringify(round.blocks), round);
  }
  return [...known.values()];
}

export interface Ground { left: number; right: number; y: number; moving: boolean; ids: Set<number> }

/** The floors to stand on, by row and gap. A whole lane of rafts counts as one. */
export function groundsOf(round: State): Ground[] {
  const grounds: Ground[] = [];
  const blocks = round.blocks.filter(({ kind }) => kind !== 'anchor' && kind !== 'weight');
  for (const { id, kind, x, y, width, velocity } of blocks) {
    const covered = blocks.some(above => Math.abs(above.y + above.height - y) < 1 && above.x < x + 1 && above.x + above.width > x + width - 1);
    if (y < 40 || covered || kind === 'bumper' || kind === 'spring' || kind === 'net') continue;
    const known = grounds.find(ground => ground.y === y && (velocity ? ground.moving : Math.abs(ground.right - x) < 1));
    if (known) {
      known.ids.add(id);
      known.left = Math.min(known.left, x);
      known.right = Math.max(known.right, x + width);
    } else grounds.push({ left: x, right: x + width, y, moving: !!velocity, ids: new Set([id]) });
  }
  return grounds;
}

/** `hook` includes jumping, and so does `blast`. */
export type Means = 'jump' | 'hook' | 'blast';

/** Somewhere along a block, as long floors reach further than a hook. */
const spotOn = ({ x, y, width, height }: Block, along: number): Vec2 => ({ x: x + 8 + (width - 16) * along, y: y + height / 2 });
const between = (dice: { random: number }, from: number, to: number) => from + random(dice) * (to - from);

/** One go at getting to one of these floors, with every timing left to the dice. */
function attempt(from: State, start: Vec2, velocity: Vec2, to: readonly Ground[], means: Means, dice: { random: number }): Ground | undefined {
  const round = structuredClone(from);
  const [player] = round.players;
  player.position = { ...start };
  player.velocity = { ...velocity };
  const falling = velocity.y > 0;
  const goal = to[Math.floor(random(dice) * to.length)];
  const aimX = between(dice, goal.left + 10, goal.right - 10);
  const runUp = falling ? 0 : between(dice, 0, 45);
  const second = between(dice, -300, 500);
  const hookFrom = between(dice, 0, falling ? 12 : 60);
  const hookFor = between(dice, 8, 80);
  const grips = round.blocks.filter(({ kind }) => kind === 'anchor' || kind === 'weight')
    .concat(round.blocks.filter(({ id }) => goal.ids.has(id)));
  const grip = grips[Math.floor(random(dice) * grips.length)];
  const along = random(dice);
  const away = random(dice) < 0.4 ? between(dice, 5, 45) : 0;
  let hooked = 0;
  let flown = falling ? 1 : 0;
  for (let tick = 0; tick < 200; tick++) {
    const { x, y } = player.position;
    const input: Input = { move: Math.abs(aimX - x) < 8 ? 0 : Math.sign(aimX - x), aim: vec(0, 1), jump: false, fire: false, hook: false };
    // Around an overhang you first have to go the wrong way.
    if (flown < away) input.move = -input.move;
    const takeOff = !flown && tick >= runUp && player.grounded;
    if (takeOff) {
      input.jump = true;
      input.fire = means === 'blast';
    } else if (flown > 3 && !player.airJumpsUsed && player.velocity.y > second) input.jump = true;
    if (flown || takeOff) flown++;
    if (means === 'hook' && flown > hookFrom && hooked < hookFor) {
      const target = spotOn(grip, along);
      input.aim = vec(target.x - x, target.y - y);
      if (hooked || Math.hypot(input.aim.x, input.aim.y) < physicsAt(round, player.position).move.hookLength + 10) {
        input.hook = true;
        hooked++;
      }
    }
    step(round, [input]);
    if (round.players[0] !== player) return undefined;
    if (!player.grounded || flown <= 5) continue;
    const landed = to.find(({ y: top, left, right, moving }) =>
      Math.abs(top - player.position.y - 14) < 3 && (moving || player.position.x > left - 14 && player.position.x < right + 14));
    if (landed) return landed;
  }
  return undefined;
}

/** Which of these floors get reached, and how many tries that took. */
export function explore(
  round: State, start: () => Vec2, to: readonly Ground[], means: Means, tries: number, velocity = vec(), enough = to.length,
): { reached: Set<Ground>; tries: number } {
  const dice = { random: 1 };
  const reached = new Set<Ground>();
  let i = 0;
  while (i < tries && reached.size < enough) {
    i++;
    const landed = attempt(round, start(), velocity, to.filter(ground => !reached.has(ground)), means, dice);
    if (landed) reached.add(landed);
  }
  return { reached, tries: i };
}

/** Share of wild tries from here that end on any of these floors, so how easy it is rather than whether it can be done. */
export function odds(round: State, start: Vec2, velocity: Vec2, to: readonly Ground[], tries: number): number {
  const dice = { random: 1 };
  let landed = 0;
  for (let i = 0; i < tries; i++) if (attempt(round, start, velocity, to, 'hook', dice)) landed++;
  return landed / tries;
}

/** The floors that nobody can get to, or away from, with jumps and hooks. */
export function cutOff(round: State, tries: number): Ground[] {
  const grounds = groundsOf(round);
  const spread = (next: (from: Ground[], rest: Ground[]) => Ground | undefined): Ground[] => {
    const linked = [grounds[0]];
    let rest = grounds.slice(1);
    for (let found = rest.length ? next(linked, rest) : undefined; found; found = rest.length ? next(linked, rest) : undefined) {
      linked.push(found);
      rest = rest.filter(ground => ground !== found);
    }
    return rest;
  };
  const go = (from: Ground, to: Ground[]) => [...explore(round, footholds(round, from), to, 'hook', tries, undefined, 1).reached][0];
  const out = (linked: Ground[], rest: Ground[]) => {
    for (const from of [...linked].reverse()) {
      const found = go(from, rest);
      if (found) return found;
    }
    return undefined;
  };
  return [...spread(out), ...spread((linked, rest) => rest.find(from => go(from, linked)))];
}

/** Places to stand on a floor. On a lane, only rafts in the picture. */
export function footholds(round: State, ground: Ground): () => Vec2 {
  const dice = { random: 7 };
  const tiles = round.blocks.filter(({ id, x }) => ground.ids.has(id) && (!ground.moving || x > 200 && x < round.size.width - 220));
  return () => {
    const tile = tiles[Math.floor(random(dice) * tiles.length)];
    const middle = { x: tile.x + tile.width / 2, y: tile.y - 15 };
    // Something may stand on the middle of a long one.
    return terrainOf(round).overlapsBox(middle, BODY_HALF) ? { x: tile.x + 80, y: middle.y } : middle;
  };
}
