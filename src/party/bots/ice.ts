import { distance } from '@hookblast/physics';
import { isFrozen } from '../sim/ice';
import { floorBelow } from '../sim/queries';
import type { Player, Round } from '../sim/types';
import { HABITS, odds } from './habits';
import { roll, type Mind } from './mind';

/** A frozen rival it has seen, and whether it goes for them. Decided once for every time they freeze. */
export interface Prey { seat: number; from: number; go: boolean }

/** Somebody helpless close by beats whatever else it was up to. Never more than so many at once: that is no fun to be in. */
export function pounce(round: Round, mind: Mind): void {
  const { seat, skill } = mind;
  const self = round.players[seat];
  for (const rival of round.players) {
    const { ice } = rival;
    if (rival === self || !ice || !isFrozen(rival) || ice.smashed || round.tick - ice.from < skill.reaction || ice.until - round.tick < 10) continue;
    if (mind.prey?.seat === rival.seat && mind.prey.from === ice.from) continue;
    const reach = distance(self.position, rival.position);
    const nearer = round.players.filter(other => other !== self && other !== rival && !other.out && !isFrozen(other) && distance(other.position, rival.position) < reach);
    const go = reach < HABITS.pounceFrom && nearer.length < HABITS.pack && roll(mind) < odds(HABITS.pounce, skill);
    // One at a time: it doesn't drop one for the next.
    if (mind.prey?.go && preyOf(round, mind)) continue;
    mind.prey = { seat: rival.seat, from: ice.from, go };
    if (!go) continue;
    mind.target = rival.seat;
    mind.targetUntil = ice.until;
    mind.spotUntil = 0;
    mind.fireAt = Math.min(mind.fireAt, round.tick + 4);
  }
}

/** Whoever it is going for, while they are still whole. */
export function preyOf(round: Round, { prey }: Mind): Player | undefined {
  const rival = prey?.go ? round.players[prey.seat] : undefined;
  return rival?.ice?.from === prey?.from && !rival?.ice?.smashed && !rival?.out ? rival : undefined;
}

/** Which way the water is nearest from here: −1, 1, or 0 when it is all floor. */
export function wayOff(round: Round, { x, y }: { x: number; y: number }): number {
  for (const step of [90, 180, 270, 360]) {
    const [left, right] = [-1, 1].map(side => !floorBelow(round, { x: x + side * step, y }));
    if (left !== right) return left ? -1 : 1;
    if (left) return 0;
  }
  return 0;
}
