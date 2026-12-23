import { dot, length, lengthSquared, scale, sub, type Vec2 } from '@hookblast/physics';
import { inSight } from '../sim/beam';
import { flyingBombs, harms, reachOf, type Disc } from '../sim/boomerangs';
import { BODY_RADIUS, BOOMERANG, DT, SLASH } from '../sim/tuning';
import type { Player, Round, Seat, Shot } from '../sim/types';
import { HABITS, odds } from './habits';
import { roll, wander, type Mind } from './mind';

/** What a bot makes of a boomerang. Turning back, circling or getting parried makes it a new one to judge. */
export interface Read {
  phase: string;
  /** When it began to do what it does now. */
  since: number;
  /** What to do about it, decided once. `let` when it is too late, or not worth it. */
  answer?: 'parry' | 'dodge' | 'let';
  /** Ticks it is off with its timing. */
  slip: number;
}

export interface Incoming {
  disc: Disc;
  read: Read;
  /** Ticks until it is nearest. */
  ticks: number;
}

/** Ticks ahead that a boomerang on its way here worries anyone. */
const AHEAD = 34;

/** Keep track of what every boomerang does, and since when. */
export function watch(round: Round, mind: Mind): void {
  const discs = round.shots.filter(({ kind }) => kind === 'boomerang');
  if (!discs.length) return;
  const reads = mind.reads ??= new Map();
  for (const id of reads.keys()) if (!discs.some(disc => disc.id === id)) reads.delete(id);
  for (const { id, owner, returning, orbiting, resting, sentBy } of discs) {
    const phase = `${!!returning} ${!!orbiting} ${!!resting} ${sentBy}`;
    if (reads.get(id)?.phase !== phase) {
      // Whoever saw them wind up is waiting for it.
      const ready = !returning && sentBy === undefined && menaces(round, mind, owner);
      reads.set(id, { phase, since: round.tick - (ready ? Math.floor(mind.skill.reaction / 2) : 0), slip: 0 });
    }
  }
}

/** Whether they were winding up at this bot, last it saw. */
export function menaces(round: Round, { seat, sights }: Mind, rival: Seat): boolean {
  const { winding, position } = sights[0]?.[rival] ?? {};
  if (!winding || !position || rival === seat || round.players[rival].out) return false;
  const offset = sub(round.players[seat].position, position);
  const away = length(offset);
  return away < 900 && dot(winding, offset) > away * 0.85 && inSight(round, position, round.players[seat].position);
}

/** What it makes of one, once it had time to notice. */
export function readOf(round: Round, mind: Mind, { id }: Shot): Read | undefined {
  const read = mind.reads?.get(id);
  return read && round.tick - read.since >= mind.skill.reaction ? read : undefined;
}

/** Whether a tap would swing, within this many ticks from now. */
export const canSwing = (round: Round, { seat, hand, cooldown, charge = 0 }: Player, soon = 0): boolean =>
  !!hand && cooldown <= soon && charge * BOOMERANG.windUp < SLASH.tap - 1 && !flyingBombs(round, seat).length;

/** Whether it thinks of parrying this time. */
export const parries = (mind: Mind): boolean => roll(mind) < Math.min(HABITS.parryMost, mind.style.likes.parry * odds(HABITS.parry, mind.skill));

/** The first boomerang on its way here that it has noticed, with its mind made up about it. */
export function incoming(round: Round, mind: Mind): Incoming | undefined {
  const { seat, skill } = mind;
  const self = round.players[seat];
  const { position, velocity } = self;
  for (const shot of round.shots) {
    if (shot.kind !== 'boomerang' || shot.orbiting || !harms(round, shot, seat)) continue;
    const read = readOf(round, mind, shot);
    if (!read || read.answer === 'let') continue;
    const offset = sub(position, shot.position);
    // Staying put, or carrying on like this: a good throw is aimed at where somebody will be.
    const [still, moving] = [shot.velocity, sub(shot.velocity, velocity)].map(way => {
      const ticks = dot(offset, way) / (lengthSquared(way) || 1) / DT;
      return { ticks, gap: length(sub(offset, scale(way, ticks * DT))) };
    });
    const { ticks, gap } = moving.gap < still.gap ? moving : still;
    if (ticks < 1 || ticks > AHEAD) {
      if (read.answer) read.answer = 'let';
      continue;
    }
    if (!read.answer) {
      if (gap > BODY_RADIUS + reachOf(shot) + 40) continue;
      if (canSwing(round, self, ticks - 5) && parries(mind)) read.answer = 'parry';
      else read.answer = roll(mind) < odds(HABITS.dodge, skill) ? 'dodge' : 'let';
      read.slip = wander(mind) * skill.misjudge * 8;
      if (read.answer === 'let') continue;
    }
    return { disc: shot as Disc, read, ticks };
  }
  return undefined;
}

/** Ticks until something is this near, flying on as it does now. Infinity when it never gets there. */
export function ticksUntil(from: Vec2, velocity: Vec2, near: number): number {
  const gap = length(from);
  if (gap <= near) return 0;
  const speed = lengthSquared(velocity);
  const closing = -dot(from, velocity);
  const root = closing * closing - speed * (gap * gap - near * near);
  return closing <= 0 || root < 0 ? Infinity : (closing - Math.sqrt(root)) / speed / DT;
}
