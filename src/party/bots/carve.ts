import { add, distance, normalizeOrZero, scale, sub, type Vec2 } from '@hookblast/physics';
import { holdersOf, loadOver } from '../sim/queries';
import { isWeak, terrainOf } from '../sim/terrain';
import { canHurt } from '../sim/rules';
import { BODY_RADIUS, BOOMERANG, SLASH, TIMBER } from '../sim/tuning';
import type { Block, Player, Round } from '../sim/types';
import { HABITS, odds } from './habits';
import { roll, type Mind } from './mind';
import { originalOf } from './scene';
import type { Threat } from './threats';
import { reachAt, type Trick } from './tricks';

/** Bamboo and whatever hangs on it: cutting a way through, and cutting things loose. */

/** How much a throw has to cut to get from here to there. Infinity when it won't. */
export function cutsBetween(round: Round, from: Vec2, to: Vec2): number {
  let cuts = 0;
  for (const block of originalOf(round).blocks) {
    if (block.broken || block.kind === 'anchor' || block.kind === 'weight' || !crosses(block, from, to)) continue;
    if (block.kind !== 'brittle') return Infinity;
    cuts += isWeak(block) ? 1 : 3;
  }
  return cuts;
}

/** Whether a line goes through a block. */
function crosses({ x, y, width, height }: Block, from: Vec2, to: Vec2): boolean {
  let [enter, leave] = [0, 1];
  for (const [start, way, low, high] of [[from.x, to.x - from.x, x, x + width], [from.y, to.y - from.y, y, y + height]]) {
    if (!way) {
      if (start <= low || start >= high) return false;
      continue;
    }
    const [a, b] = [(low - start) / way, (high - start) / way];
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
  }
  return enter < leave;
}

/** Straight at somebody through thin bamboo. */
export function throughTo(round: Round, mind: Mind, spot: Vec2): Trick | undefined {
  const { position } = round.players[mind.seat];
  if (distance(position, spot) > reachAt(1) * 0.8 || cutsBetween(round, position, spot) > 3) return undefined;
  const aim = normalizeOrZero(sub(spot, position));
  return { aim, steer: aim, until: round.tick + 40 };
}

/** Something hangs over a rival, and one throw at what holds it would bring it down. */
function fellOn(round: Round, mind: Mind, rival: Vec2): Trick | undefined {
  const whole = originalOf(round);
  const over = loadOver(whole, rival);
  if (over?.state !== 'hanging') return undefined;
  const groups = holdersOf(whole, over.load);
  // More than one throw's work, unless nobody is in a hurry.
  if (groups.length > 2) return undefined;
  const { position } = round.players[mind.seat];
  for (const block of groups.flat().sort((a, b) => Number(isWeak(b)) - Number(isWeak(a)))) {
    const middle = { x: block.x + block.width / 2, y: block.y + block.height / 2 };
    const reach = distance(position, middle);
    if (reach > reachAt(1) * 0.8 || reach < 40) continue;
    const aim = normalizeOrZero(sub(middle, position));
    const wall = terrainOf(round).shots.castSegment(position, add(position, scale(aim, reach)));
    if (!wall || distance(wall.point, middle) > block.width * 0.8 || -(wall.normal.x * aim.x + wall.normal.y * aim.y) < BOOMERANG.graze + 0.1) continue;
    return { aim, steer: aim, showy: true, until: round.tick + 90 };
  }
  return undefined;
}

/** Out from under what creaks or falls, for whoever has noticed. */
export function timberOver(round: Round, mind: Mind): Threat | undefined {
  const whole = originalOf(round);
  const { position } = round.players[mind.seat];
  const loose = whole.blocks.filter(({ broken, creaksUntil }) => !broken && creaksUntil !== undefined);
  if (!loose.length) return undefined;
  const over = loadOver(whole, position);
  if (!over || over.state === 'hanging' || round.tick - (over.block.creaksUntil! - TIMBER.creak) < mind.skill.reaction) return undefined;
  const piece = loose.filter(({ y, height }) => y + height <= position.y);
  const left = position.x - Math.min(...piece.filter(({ x }) => Math.abs(x - position.x) < 400).map(({ x }) => x)) + BODY_RADIUS;
  const right = Math.max(...piece.filter(({ x }) => Math.abs(x - position.x) < 400).map(({ x, width }) => x + width)) - position.x + BODY_RADIUS;
  const free = (way: number, far: number) => !terrainOf(round).bodies.castSegment(position, { x: position.x + way * far, y: position.y });
  const way = left < right ? -1 : 1;
  return { way: free(way, Math.min(left, right)) || !free(-way, Math.max(left, right)) ? way : -way, jump: false };
}

/** The bamboo right in front of somebody who wants to go this way, where a swing would cut it. */
export function poleAhead(round: Round, { position }: Player, way: number): Vec2 | undefined {
  if (!way) return undefined;
  const wall = terrainOf(round).bodies.castSegment(position, { x: position.x + Math.sign(way) * (SLASH.reach - 6), y: position.y });
  if (!wall) return undefined;
  const inside = add(wall.point, scale(wall.normal, -2));
  const tile = originalOf(round).blocks.find(({ broken, kind, x, y, width, height }) => !broken && kind === 'brittle'
    && inside.x >= x && inside.x <= x + width && inside.y >= y && inside.y <= y + height);
  return tile && wall.point;
}

/** Cut something down on whoever stands under it, when it thinks of that. */
export function fell(round: Round, mind: Mind): Trick | undefined {
  if (roll(mind) > odds(HABITS.fell, mind.skill)) return undefined;
  for (const { seat, out, caught } of round.players) {
    const trick = !out && !caught && canHurt(round, mind.seat, seat) && fellOn(round, mind, mind.sights[0][seat].position);
    if (trick) return trick;
  }
  return undefined;
}
