import { isGone } from '../sim/queries';
import { isTeamEvent } from '../sim/rules';
import { FOOTBALL, VOLLEY } from '../sim/tuning';
import type { Round, RoundEvent } from '../sim/types';
import type { Mood } from './sound/music/player';

/** Louder things get the band going for longer. */
const ENERGY: Partial<Record<RoundEvent['type'], number>> = { blast: 0.05, hit: 0.08, grab: 0.07, splash: 0.35, touch: 0.05, point: 0.4, pickup: 0.1, caught: 0.25 };
const CALM_DOWN = 0.13;

/** How excited the music should be. */
export class Excitement {
  private energy = 0;
  private tide = false;

  startRound(): void {
    this.energy = 0.2;
    this.tide = false;
  }

  /** Once per simulation step. */
  watch(round: Round): void {
    for (const { type } of round.events) {
      this.energy = Math.min(1, this.energy + (ENERGY[type] ?? 0));
      if (type === 'tide' || type === 'hurry') this.tide = true;
    }
    this.energy *= 1 - CALM_DOWN / 60;
  }

  mood(round: Round, muffled: boolean): Mood {
    const alive = round.players.filter((player) => !isGone(player)).length;
    const duel = round.setup.event === 'dry' && alive === 2 ? 0.3 : 0;
    const goals = round.setup.event === 'football' ? FOOTBALL.goals : VOLLEY.points;
    const lastRally = !round.rules.practice && isTeamEvent(round.setup.event) && (Math.max(...round.score) === goals - 1 || (round.clock ?? Infinity) < 600);
    const tense = this.tide || lastRally;
    // Cap tension at 0.44 for a subtle ~2.2% tempo bump during tense finales (full tension is +5%).
    return { heat: Math.min(1, 0.2 + 0.6 * this.energy + duel + (tense ? 0.4 : 0)), tension: tense ? 0.44 : 0, muffled };
  }
}
