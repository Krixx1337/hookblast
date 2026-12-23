import { creditFor, forgetInfluences } from '../combat';
import { detach } from '../hooks';
import { alive, createBody, emit, type State } from '../state';
import { mendBlock, refreshTerrain } from '../terrain';
import { BODY_RADIUS, TICK_RATE } from '../tuning';
import { arenaOf } from '../arenas';
import type { GameEvent } from '.';
import { isOut } from './dry';

const REGROW_TICKS = 5 * TICK_RATE;

/** No winners: a dunk puts you straight back, and the floor grows back. */
export const playground: GameEvent = {
  countdown: 0,
  judge(round) {
    forgetInfluences(round);
    for (const player of alive(round)) {
      if (!isOut(round, player)) continue;
      const credit = creditFor(round, player);
      emit(round, { type: 'splash', seat: player.seat, by: credit?.by, how: credit?.how ?? 'slip', position: { ...player.position } });
      detach(round, player);
      const { spawns } = arenaOf('playground').build(() => 0);
      round.players[player.seat] = createBody(player.seat, player.driver, spawns[player.seat]);
      round.players[player.seat].immuneUntil = round.tick + 60;
    }
    regrow(round);
  },
};

function regrow(round: State): void {
  for (const block of round.blocks) {
    if (block.broken && !round.regrow.some(entry => entry.block === block.id)) {
      round.regrow.push({ block: block.id, at: round.tick + REGROW_TICKS });
    }
  }
  round.regrow = round.regrow.filter(entry => {
    if (round.tick < entry.at) return true;
    const block = round.blocks.find(({ id }) => id === entry.block)!;
    // Never around somebody.
    if (round.players.some(({ position: { x, y } }) => x > block.x - BODY_RADIUS && x < block.x + block.width + BODY_RADIUS
      && y > block.y - BODY_RADIUS && y < block.y + block.height + BODY_RADIUS)) return true;
    mendBlock(block);
    refreshTerrain(round);
    return false;
  });
}
