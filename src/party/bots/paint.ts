import { clamp, distance, sub, type Vec2 } from '@hookblast/physics';
import { physicsAt } from '../sim/physics';
import { against, aimAt, traceShot } from '../sim/queries';
import { sideOf } from '../sim/rules';
import { FACING, hurried, splashed, splashRadius } from '../sim/paint';
import type { Input, PaintEdge, Player, Round, Seat } from '../sim/types';
import { pointing, turnTo } from './hand';
import { preyOf } from './ice';
import { roll, wander, type Mind } from './mind';
import type { Floor } from './survey';

/** Paint Fight: what to shoot, whom to bother and where to stand. The moving itself is the same as anywhere. */

/** Further than this a grenade takes too long to be sure of. */
const RANGE = 600;
/** Too close, and the blast throws the painter about. */
const FACE = 115;
/** Edges this far apart are looked at as one place. */
const AREA = 230;

// What a splash on each edge would cover. The room never changes, so this is worked out once.
const covers = new WeakMap<readonly PaintEdge[], { early: number[][]; late: number[][] }>();

function coverOf(round: Round): number[][] {
  const { edges } = round.paint!;
  let known = covers.get(edges);
  if (!known) covers.set(edges, known = { early: [], late: [] });
  return known[hurried(round) ? 'late' : 'early'];
}

const coveredFrom = (round: Round, edge: number): number[] =>
  coverOf(round)[edge] ??= splashed(round, round.paint!.edges[edge], splashRadius(round));

/** The rival with the most paint. */
const leaderOf = (round: Round, seat: Seat): Seat => {
  const { counts } = round.paint!;
  return against(round, seat).reduce((best, rival) => (counts[rival.seat] > counts[best.seat] ? rival : best)).seat;
};

/** What turning this edge into its own colour is worth to a bot. Taking from the leader is worth a little more, and bare tiles most of all. */
function gain(round: Round, mind: Mind, edge: number, leader: Seat): number {
  const { owner } = round.paint!.edges[edge];
  if (owner !== undefined && sideOf(round, owner) === sideOf(round, mind.seat)) return 0;
  if (owner === undefined) return 3 + mind.style.caution * 0.5;
  return owner === leader ? 1 + mind.style.drive * 0.1 : 1;
}

/** Whoever leads, unless somebody else is right here. */
export function chooseRival(round: Round, mind: Mind): Seat {
  const self = round.players[mind.seat];
  const leader = leaderOf(round, mind.seat);
  const score = ({ seat, position }: Player) => (seat === leader ? 0.4 + mind.style.drive * 0.2 : 0) + Math.max(0, 1 - distance(position, self.position) / 700) + mind.grudge[seat] * 0.4;
  const rivals = against(round, mind.seat);
  const here = rivals.filter(({ out }) => !out);
  return (here.length ? here : rivals).reduce((best, rival) => (score(rival) > score(best) ? rival : best)).seat;
}

/** Whether an arc from here meets this edge from its open side. A shot that is already coming down paints no ceiling. */
function lands(round: Round, from: Vec2, edge: PaintEdge): boolean {
  const aim = aimAt(round, from, edge);
  if (!aim) return false;
  const { speed, gravity } = physicsAt(round, from).grenade;
  const time = distance(from, edge) / speed;
  const way = FACING[edge.side];
  return aim.x * way.x + (aim.y + gravity * time / speed) * way.y < 0;
}

/** The shot that would change the most edges, among as many as this bot thinks of. */
function chooseEdge(round: Round, mind: Mind): number | undefined {
  const { edges } = round.paint!;
  const { position } = round.players[mind.seat];
  const leader = leaderOf(round, mind.seat);
  const ideas: { edge: number; value: number }[] = [];
  for (let i = 0; i < 20 + mind.skill.tricks * 80; i++) {
    const edge = Math.floor(roll(mind) * edges.length);
    const { x, y, side } = edges[edge];
    const reach = distance(edges[edge], position);
    const way = FACING[side];
    if (reach > RANGE || reach < FACE || (position.x - x) * way.x + (position.y - y) * way.y <= 10 || !lands(round, position, edges[edge])) continue;
    let value = coveredFrom(round, edge).reduce((sum, near) => sum + gain(round, mind, near, leader), 0);
    // Two birds: a rival standing there gets knocked away as well.
    if (against(round, mind.seat).some(({ position: at, out }) => !out && distance(at, edges[edge]) < 80)) value += mind.style.drive * (pays(round, round.players[mind.seat]) ? 4 : 1);
    ideas.push({ edge, value: value * (1.15 - reach / RANGE * 0.3) });
  }
  ideas.sort((a, b) => b.value - a.value);
  return ideas.slice(0, 14).find(({ edge, value }) => {
    if (value < 1.5) return false;
    const aim = aimAt(round, position, edges[edge]);
    return aim && distance(traceShot(round, mind.seat, aim).position, edges[edge]) < 40;
  })?.edge;
}

/** Whether this bot is after a player for now, and not after ground. */
export const hunting = (round: Round, mind: Mind): boolean => round.tick < mind.huntUntil || preyOf(round, mind) !== undefined;

/** Whether a good hit does more here than throw: it pops them, or makes ice to smash. */
const pays = ({ rules }: Round, { mod }: Player): boolean => rules.strike === 'out' || mod === 'freeze';

/** Aim and trigger for painting. */
export function splash(round: Round, mind: Mind): Pick<Input, 'aim' | 'fire' | 'hook'> {
  const self = round.players[mind.seat];
  const { skill, style } = mind;
  // Nobody can shoot before that, so there is time to look around again.
  if (round.tick >= mind.lookAt && self.cooldown < 16) {
    mind.lookAt = round.tick + skill.reaction;
    mind.mark = chooseEdge(round, mind);
  }
  if (mind.mark === undefined) return { aim: self.aim, fire: false, hook: false };
  const spot = round.paint!.edges[mind.mark];
  const wanted = aimAt(round, self.position, spot) ?? sub(spot, self.position);
  const angle = Math.atan2(wanted.y, wanted.x) + mind.miss;
  const off = turnTo(mind, { x: Math.cos(angle), y: Math.sin(angle) }, skill.turn);
  const aim = pointing(mind);
  if (self.cooldown || round.tick < mind.fireAt || off > 0.05 || distance(self.position, spot) < FACE) return { aim, fire: false, hook: false };
  mind.mark = undefined;
  mind.lookAt = 0;
  mind.miss = wander(mind) * skill.error;
  mind.fireAt = round.tick + physicsAt(round, self.position, self.mod).grenade.reload + skill.rest * style.rest * roll(mind);
  // Now and then somebody is worth more trouble than a wall.
  if (roll(mind) < (pays(round, self) ? 0.3 : 0.1) * style.drive) mind.huntUntil = round.tick + 100;
  return { aim, fire: true, hook: false };
}

/** Which way to walk off this floor to get to one below it. 0 when it is not below, or walls are in the way. */
export function wayDown({ left, right, y }: Floor, goal: Floor, x: number): number {
  if (goal.y <= y) return 0;
  const sides = [goal.left < left - 40 ? -1 : 0, goal.right > right + 40 ? 1 : 0].filter(side => side);
  return sides.sort((a, b) => (a < 0 ? x - left : right - x) - (b < 0 ? x - left : right - x))[0] ?? 0;
}

/** How good a place is to paint from and run over: much to take, and nobody else at it. */
export function richness(round: Round, mind: Mind, spot: Vec2): number {
  const { edges } = round.paint!;
  const leader = leaderOf(round, mind.seat);
  let worth = 0;
  let size = 12;
  edges.forEach((edge, i) => {
    if (Math.abs(edge.x - spot.x) > AREA || Math.abs(edge.y - spot.y) > AREA) return;
    worth += gain(round, mind, i, leader);
    size += 1;
  });
  const crowd = round.players.reduce((sum, { seat, position }) =>
    sum + (seat === mind.seat ? 0 : clamp(1 - distance(position, spot) / 600, 0, 1) * (seat === mind.target ? 0.5 : 1)), 0);
  // Standing still paints nothing.
  const stale = distance(round.players[mind.seat].position, spot) < 170 ? 0.5 : 0;
  // The share to be had, not the amount: otherwise everybody ends up in the middle, where the most edges are.
  return worth / size * 2.5 - stale - crowd * (0.9 + mind.style.caution * 0.6);
}
