import { CHARACTERS, type CharacterId, type SeatLook } from '../render/style';
import type { Driver } from '../sim/types';
import type { Human } from './couch';

export const GUMMY_IDS = Object.keys(CHARACTERS) as CharacterId[];

/** How high each gummy squeaks. */
export const VOICES: Readonly<Record<CharacterId, number>> = { cat: 1.1, blob: 0.72, bunny: 1.38, candy: 0.92 };

export interface Contender {
  look: SeatLook;
  driver: Driver;
  /** Player number, for people. */
  human?: number;
}

export const lookOf = (gummy: CharacterId): SeatLook => {
  const { name, color, shade } = CHARACTERS[gummy];
  return { character: gummy, name, color, shade };
};

/** People first, then the gummies nobody picked play for themselves. */
export function castOf(humans: readonly Human[]): Contender[] {
  const alone = humans.length === 1;
  const people = humans.map(({ gummy }, human): Contender => ({
    human, driver: { kind: 'human' },
    look: { ...lookOf(gummy), name: alone ? 'You' : `P${human + 1}`, tag: alone ? 'YOU' : `P${human + 1}` },
  }));
  const bots = GUMMY_IDS.filter((gummy) => humans.every((human) => human.gummy !== gummy))
    .map((gummy): Contender => ({ look: lookOf(gummy), driver: { kind: 'bot', bot: CHARACTERS[gummy].bot } }));
  return [...people, ...bots];
}
