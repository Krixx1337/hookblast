import { emit, random, type State } from './state';

/** Ticks of warning before the physics change, and of fading before they are back to normal. */
const WARNING = 120;
const FADE = 75;

const between = (round: State, [least, more]: readonly [number, number]): number => least + Math.floor(random(round) * more);

/** Now and then the physics change for a while. `physicsAt` does the changing, this only keeps the time. */
export function stepSpells(round: State): void {
  const { rules: { spells }, spell, tick } = round;
  if (!spells) return;
  if (!spell) {
    round.nextSpell ??= round.startsAt + between(round, spells.first);
    if (tick < round.nextSpell || round.over) return;
    round.spell = { change: spells.change, from: tick + WARNING, until: tick + WARNING + spells.lasts };
    emit(round, { type: 'spell', phase: 'warning' });
  } else if (tick >= spell.until || round.over && tick < spell.from) {
    round.spell = undefined;
    round.nextSpell = tick + between(round, spells.gap);
  } else if (tick === spell.from) emit(round, { type: 'spell', phase: 'start' });
  else if (tick > spell.from && tick === spell.until - FADE) emit(round, { type: 'spell', phase: 'fading' });
}
