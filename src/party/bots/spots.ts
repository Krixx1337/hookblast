import { distance, type Vec2 } from '@hookblast/physics';
import { inFrost } from '../sim/ice';
import { floorUnder } from '../sim/queries';
import { BODY_RADIUS } from '../sim/tuning';
import type { Block, Player, Round } from '../sim/types';
import { HABITS } from './habits';
import { lootFor, type Loot } from './loot';
import { preyOf, wayOff } from './ice';
import { roll, type Mind } from './mind';
import { hunting, richness } from './paint';
import { tilesOf } from './scene';
import { vantage } from './snipe';
import { floorAt, floorsOf, inside, nameOf, type Floor } from './survey';
import { stance } from './toss';

const STRIDE = 75;

/** Somewhere worth standing next: the right distance from the target, on floor that will last. */
export function chooseSpot(round: Round, mind: Mind): Vec2 | undefined {
  const self = round.players[mind.seat];
  let best = -Infinity;
  let spot: Vec2 | undefined;
  const wanted = lootFor(round, self);
  const loot = self.weapon === 'boomerang' || round.bomb ? wanted : round.crates;
  const shaky = tilesOf(round).filter(({ broken, cracked, crumbleAt }) => !broken && (cracked || crumbleAt !== undefined));
  for (const floor of floorsOf(round)) {
    const y = floor.y - BODY_RADIUS;
    const places: number[] = [];
    for (let x = inside(floor, floor.left); x <= inside(floor, floor.right); x += STRIDE) places.push(x);
    for (const crate of loot) if (floorUnder(round, crate.position)?.y === floor.y) places.push(inside(floor, crate.position.x));
    for (const x of places) {
      const score = appeal(round, mind, self, floor, { x, y }, shaky, loot, wanted.length > 0) + roll(mind) * 0.6;
      if (score > best) [best, spot] = [score, { x, y }];
    }
  }
  return spot;
}

/** What every floor to fall on is worth. */
const HIGH_GROUND = 1;
/** How many floors there are to land on under this one. */
const below = (round: Round, { y }: Floor, x: number): number =>
  floorsOf(round).filter(floor => floor.y > y + 60 && floor.left < x && floor.right > x).length;

function appeal(round: Round, mind: Mind, self: Player, floor: Floor, spot: Vec2, shaky: readonly Block[], loot: readonly Loot[], wants: boolean): number {
  const { style, target } = mind;
  const { x, y } = spot;
  const width = floor.right - floor.left;
  let score = Math.min(x - floor.left, floor.right - x, 160) / 160 * (0.4 + style.caution) + Math.min(width, 500) / 1000 * style.caution;
  // The tide does not care how good the view is.
  const dry = (round.water ?? round.size.height) - floor.y;
  score -= Math.max(0, 150 - dry) / 50;
  // Floor that can go is as safe as what lies under it.
  if (round.water !== undefined && floorUnder(round, spot)?.block.kind === 'brittle') score += below(round, floor, x) * HIGH_GROUND;
  for (const { x: left, y: top, width: wide, crumbleAt } of shaky) {
    if (top === floor.y && Math.abs(left + wide / 2 - x) < 50) score -= crumbleAt === undefined ? 0.1 : 1.5;
  }
  if (round.frost.length && inFrost(round, spot)) score -= 3;
  // Drifting out of the picture.
  const soon = x + (floor.velocity?.x ?? 0) * 1.5;
  if (floor.velocity) score -= Math.max(0, 200 - soon, soon - round.size.width + 200) / 80;

  if (round.paint && !hunting(round, mind)) score += richness(round, mind, spot);
  else if (round.bomb) {
    if (round.bomb.holder === self.seat && target !== undefined) {
      const rival = round.players[target].position;
      score -= distance(rival, spot) / 180;
    } else if (round.bomb.holder !== self.seat) {
      const holder = round.players[round.bomb.holder].position;
      score += Math.min(700, distance(holder, spot)) / 180;
    }
  } else if (self.weapon === 'laser') score += vantage(round, mind, spot);
  else if (self.weapon === 'boomerang') score += stance(round, mind, spot);
  else if (target !== undefined) {
    const rival = round.players[target].position;
    const range = { grenade: style.range, hammer: 75, yank: 330, spear: 190 }[self.weapon];
    score -= Math.abs(distance(rival, spot) - range) / 260 * style.drive;
    // Behind somebody frozen, so the smash sends them towards the water.
    if (preyOf(round, mind)) score += wayOff(round, rival) === Math.sign(rival.x - x) ? HABITS.behind : 0;
    // Keen hookers stand between their prey and the drop.
    const under = floorUnder(round, rival);
    if (under) {
      const home = floorAt(round, { x: rival.x, y: under.y - BODY_RADIUS });
      if (home && Math.sign(x - rival.x) === Math.sign(rival.x * 2 - home.left - home.right)) score += style.grabs * 0.5;
    }
  }
  // Shooting from the same spot gets old.
  if (mind.camp && !round.paint && self.weapon !== 'laser' && self.weapon !== 'boomerang' && distance(mind.camp.spot, spot) < 100) {
    score -= Math.min(2, Math.max(0, round.tick - mind.camp.since - HABITS.settled) / 60);
  }
  for (const player of round.players) {
    if (player !== self && !player.out && player.seat !== target && distance(player.position, spot) < 120) score -= 0.3;
  }
  for (const crate of loot) {
    if (Math.abs(crate.position.x - x) < 40 && crate.position.y < y + 30 && wants) {
      score += 0.3 + style.crates * 1.8 + (round.bomb ? HABITS.iceCrate : 0) - Math.max(0, y - crate.position.y) / 500;
    }
  }
  for (const { x: jet, y: foot, width: wide, height, phase } of round.geysers) {
    if (Math.abs(jet - x) < wide / 2 + 25 && y > foot - height) score -= phase === 'idle' ? 0.3 : 2;
  }
  for (const meteor of round.meteors ?? []) {
    if (Math.abs(meteor.x - x) < 110) score -= 2.5;
  }
  for (const block of round.blocks) {
    if (block.kind === 'weight' && distance({ x: block.x + block.width / 2, y: block.y + block.height / 2 }, spot) < 130) score -= 0.5;
  }
  if (mind.barred.has(nameOf(floor))) score -= 2;
  const change = Math.abs(floor.y - BODY_RADIUS - self.position.y) > 10 || self.position.x < floor.left - 14 || self.position.x > floor.right + 14;
  return score - Math.abs(x - self.position.x) / 800 - (change ? 0.35 : 0);
}
