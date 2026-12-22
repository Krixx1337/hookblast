import { alive, emit, random, type State } from '../state';
import { breakBlocks, strandedBy } from '../terrain';
import { DT } from '../tuning';
import type { Geyser } from '../types';

const WARNING = 66;
const ERUPTION = 60;
const JET = { speed: 1000, acceleration: 9000 };

/** `x` is the middle of the jet and `y` its foot. */
export function createGeyser(round: State, x: number, y: number, height: number, width = 72): Geyser {
  round.jets.push({ from: 0, until: 0 });
  return { id: round.nextId++, x, y, width, height, phase: 'idle', progress: 0 };
}

export function stepGeysers(round: State): void {
  round.geysers.forEach((geyser, i) => {
    const jet = round.jets[i];
    if (round.water !== undefined) {
      const top = geyser.y - geyser.height;
      geyser.y = Math.min(geyser.y, round.water);
      geyser.height = Math.max(0, geyser.y - top);
    }
    if (round.tick >= jet.until) {
      jet.from = round.tick;
      const next = { idle: 'warning', warning: 'erupting', erupting: 'idle' } as const;
      geyser.phase = jet.until ? next[geyser.phase] : 'idle';
      const wait = 130 + i * 40 + Math.floor(random(round) * 150);
      jet.until = round.tick + { idle: wait, warning: WARNING, erupting: ERUPTION }[geyser.phase];
      if (geyser.phase !== 'idle') emit(round, { type: 'geyser', id: geyser.id, phase: geyser.phase });
    }
    // Whatever brittle floor covers the jet goes with the first splash.
    if (geyser.phase === 'erupting' && jet.from === round.tick) {
      const covered = round.blocks.filter(({ kind, broken, x, y, width }) => kind === 'brittle' && !broken
        && x < geyser.x + geyser.width / 2 && x + width > geyser.x - geyser.width / 2 && y < geyser.y && y > geyser.y - geyser.height);
      covered.push(...strandedBy(round.blocks, covered));
      breakBlocks(round, covered, { x: geyser.x, y: covered[0]?.y ?? geyser.y });
    }
    geyser.progress = (round.tick - jet.from) / (jet.until - jet.from);
    if (geyser.phase !== 'erupting') return;
    for (const player of alive(round)) {
      if (!inJet(geyser, player.position, 10)) continue;
      lift(player);
      player.airJumpsUsed = 0;
    }
    for (const shot of round.shots) if (inJet(geyser, shot.position, 6)) lift(shot);
  });
}

export function inJet({ x, y, width, height }: Geyser, position: { x: number; y: number }, margin = 0): boolean {
  return Math.abs(position.x - x) < width / 2 + margin && position.y > y - height && position.y < y + 20;
}

function lift({ velocity }: { velocity: { y: number } }): void {
  if (velocity.y > -JET.speed) velocity.y = Math.max(-JET.speed, velocity.y - JET.acceleration * DT);
}
