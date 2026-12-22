import { SEATS, type Round, type RoundEvent, type Seat } from '../sim/types';
import type { Contestant } from './match';

/** What one contestant did over a whole match. */
export interface Tally {
  knockouts: number;
  /** World pixels their best fling carried someone. */
  longestFling: number;
  broken: number;
  /** Swims with nobody else to blame. */
  selfSplashes: number;
  splashes: number;
  saves: number;
  hitsTaken: number;
  grabs: number;
  smashes: number;
  points: number;
  pickups: number;
  balloonHits: number;
  jumps: number;
}

const blank = (): Tally => ({
  knockouts: 0, longestFling: 0, broken: 0, selfSplashes: 0, splashes: 0, saves: 0, hitsTaken: 0,
  grabs: 0, smashes: 0, points: 0, pickups: 0, balloonHits: 0, jumps: 0,
});

/** A fling is measured until its victim lands, but not forever: someone may hook on and keep swinging. */
const FLING_TICKS = 180;

/** Counts what everyone does. Call `watch` once per simulation step. */
export class MatchTally {
  readonly players: readonly Tally[] = Array.from({ length: SEATS }, blank);
  private flings: { by: Contestant; victim: Seat; x: number; y: number; until: number }[] = [];

  startRound(): void { this.flings = []; }

  watch(round: Round, seats: readonly Contestant[]): void {
    for (const event of round.events) this.count(event, round, seats);
    this.flings = this.flings.filter(({ by, victim, x, y, until }) => {
      const { position, grounded, out } = round.players[victim];
      const tally = this.players[by];
      if (!out) tally.longestFling = Math.max(tally.longestFling, Math.hypot(position.x - x, position.y - y));
      return !out && !grounded && round.tick < until;
    });
  }

  private count(event: RoundEvent, round: Round, seats: readonly Contestant[]): void {
    const of = (seat: Seat): Tally => this.players[seats[seat]];
    switch (event.type) {
      case 'jump': of(event.seat).jumps += 1; break;
      case 'grab': of(event.seat).grabs += 1; break;
      case 'save': of(event.seat).saves += 1; break;
      case 'pickup': of(event.seat).pickups += 1; break;
      case 'touch': if (event.smash) of(event.seat).smashes += 1; break;
      case 'point': if (event.seat !== undefined) of(event.seat).points += 1; break;
      case 'hit':
        if (event.by === event.seat) break;
        of(event.seat).hitsTaken += 1;
        if (event.weapon === 'balloon') of(event.by).balloonHits += 1;
        break;
      case 'fling': {
        const { x, y } = round.players[event.victim].position;
        this.flings.push({ by: seats[event.seat], victim: event.victim, x, y, until: round.tick + FLING_TICKS });
        break;
      }
      case 'splash':
        of(event.seat).splashes += 1;
        if (event.by !== undefined && event.by !== event.seat) of(event.by).knockouts += 1;
        else if (event.how !== 'tide') of(event.seat).selfSplashes += 1;
        break;
      case 'break': {
        // Breaking doesn't say who did it, but the blast or cannon that did is in the same step.
        const owner = nearestBlast(round.events, event.position);
        if (owner !== undefined) of(owner).broken += event.blocks.length;
        break;
      }
    }
  }
}

function nearestBlast(events: readonly RoundEvent[], { x, y }: { x: number; y: number }): Seat | undefined {
  let owner: Seat | undefined;
  let best = Infinity;
  for (const event of events) {
    const by = event.type === 'blast' ? event.owner : event.type === 'fire' && event.weapon === 'scatter' ? event.seat : undefined;
    if (by === undefined || !('position' in event)) continue;
    const distance = Math.hypot(event.position.x - x, event.position.y - y);
    if (distance < best) [owner, best] = [by, distance];
  }
  return owner;
}
