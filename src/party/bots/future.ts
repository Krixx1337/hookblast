import { swingWeights } from '../sim/hazards/weights';
import type { State } from '../sim/state';
import { DT } from '../sim/tuning';
import type { Round } from '../sim/types';
import { versionOf } from './scene';

/** Ticks between two pictures. */
const STEP = 3;

interface Film {
  /** Broken floor makes the pictures wrong. */
  version: number;
  from: number;
  frames: State[];
}

const films = new WeakMap<Round, Film>();

/**
 * Where drifting rafts and swinging weights will be some ticks from now, as anybody can see from how
 * they move. Kept between ticks, because the pictures stay true until something breaks.
 */
export function futureOf(view: State, ahead: number): State {
  if (!view.blocks.some(({ velocity }) => velocity)) return view;
  const version = versionOf(view);
  let film = films.get(view);
  if (!film || film.version !== version || view.tick - film.from > 60) {
    films.set(view, film = { version, from: view.tick, frames: [copy(view)] });
  }
  const index = Math.round((view.tick + ahead - film.from) / STEP);
  while (film.frames.length <= index) {
    const next = copy(film.frames.at(-1)!);
    for (let i = 0; i < STEP; i++) {
      swingWeights(next);
      for (const block of next.blocks) {
        block.x += (block.velocity?.x ?? 0) * DT;
        block.y += (block.velocity?.y ?? 0) * DT;
      }
    }
    film.frames.push(next);
  }
  return film.frames[index];
}

const copy = (round: State): State => ({
  ...round, blocks: round.blocks.map(block => ({ ...block })), pendulums: round.pendulums.map(pendulum => ({ ...pendulum })),
});
