import type { Mood } from '../render/feelings';
import { IMPACT, wobbly } from './art';
import type { Contender } from './cast';
import { hex, tint } from './hud';
import { POINTS_TO_WIN } from './match';
import { portrait } from './portrait';
import { CONFETTI, legend } from './screens';
import type { CharacterId } from '../render/style';
import type { Sound } from './sound/synth';

/** The score between rounds. Every point is a swim ring under your gummy, and enough of them lift its head through the bunting. */

/** Seconds into the screen when the last new ring lands. The styles know it as `--land`, the sounds from `resultCues`. */
const LANDING = 0.89;
/** Between two rings for the same gummy. */
const BETWEEN = 0.12;
/** When everybody goes under after a round without a winner. */
const DUNK = 0.42;
const SPLASH = DUNK + 0.15;

/** All in interface pixels. The tallest stack always gets this much room. */
const ROOM = 270;
/** From the top ring to the top of a head. */
const HEAD = 100;
/** How far ears that can fold reach over the top ring. */
const EARS: Partial<Record<CharacterId, number>> = { bunny: 180, cat: 133 };
/** How far a picture hangs below what it stands on: with its feet in a ring, or afloat without one. */
const ON_RING = 17;
const AFLOAT = 50;
const PLACES = [-350, -105, 140, 385];
/** Nobody stacks rings perfectly. */
const SHIFTS = [0, 9, -8, 6, -5];
const TILTS = [0, 2, -2.4, 1.5, -1.6];

const landingOf = (index: number, gain: number): number => LANDING - (gain - 1 - index) * BETWEEN;

export interface Cue { at: number; sound: Sound }

/** Takes out what should have sounded by `now`, seconds into the screen. */
export function takeDue(cues: Cue[], now: number): Cue[] {
  const later = cues.findIndex(({ at }) => at > now);
  return cues.splice(0, later < 0 ? cues.length : later);
}

/** What the screen sounds like, and how many seconds in. */
export function resultCues(before: readonly number[], after: readonly number[]): Cue[] {
  // Stacks that grow together land together.
  const gain = Math.max(...after.map((points, id) => points - before[id]));
  if (gain <= 0) return [{ at: SPLASH, sound: 'splash' }];
  return Array.from({ length: gain }, (_, index) => ({ at: landingOf(index, gain), sound: 'rubber' }));
}

const list = <T>(count: number, make: (index: number) => T): string => Array.from({ length: count }, (_, index) => make(index)).join('');
/** Shows `was` until the landing, and `now` from then on. */
const swap = (was: string, now: string): string => (was === now ? `<i>${now}</i>` : `<i class="was" aria-hidden="true">${was}</i><i class="now">${now}</i>`);

const STRIPES = `<svg viewBox="0 0 214 56" preserveAspectRatio="none">${[1, 3, 5].map((n) =>
  `<path d="M${n * 31 - 3}-4q${(n - 3) * 4} 32 0 64h31q${(n - 2) * 4}-32 0-64z"/>`).join('')}</svg>`;
const CROWN = '<svg class="crown" viewBox="0 0 32 26"><path d="M5 22 2 6l8 6 6-10 6 10 8-6-3 16Z"/></svg>';
const DROPS = list(7, (n) => {
  const angle = (n / 6 - 0.5) * 2.3;
  const reach = 100 + ((n * 53) % 70);
  return `<i class="spurt" style="--x:${Math.round(Math.sin(angle) * reach)}px;--y:${Math.round(-Math.cos(angle) * reach)}px"></i>`;
});

/** In the winners' colours, side by side. */
function sash(headline: string, line: string, winners: readonly Contender[]): string {
  const colors = winners.length ? winners.map(({ look }) => hex(look.color)) : ['#5b7fb5'];
  const stripes = colors.map((color, index) => {
    const end = `${((index + 1) / colors.length) * 100}%`;
    return index === colors.length - 1 ? `${color} 0 100%` : `${color} 0 calc(${end} - 3px), var(--ink) 0 calc(${end} + 3px)`;
  });
  return `<div class="sash" style="background:linear-gradient(100deg, ${stripes.join(', ')})"><h2>${wobbly(headline)}</h2><p>${line}</p></div>`;
}

/** The height check every ride has. `line` is how far over the water a winner's head reaches. */
function heightSign(line: number, pitch: number, target: number): string {
  const size = Math.min(32, pitch * 0.65);
  const marks = list(target - 1, (index) => {
    const y = 44 + (target - 1 - index) * pitch;
    // The board hides the highest ones when they are close together.
    return y < 88 ? '' : `<path d="M80 ${y}h24"/><text x="46" y="${y + size * 0.35}" font-size="${size}">${index + 1}</text>`;
  });
  return `<svg class="height-sign" style="bottom:${line - 436}px" viewBox="0 0 112 480" role="img" aria-label="First to ${target}">
    <path class="ink white" d="M8 44h96v440H8z"/>${marks}<path class="ink board" d="M-6 10h124v68H-6z"/>
    <text class="on-board" x="56" y="38">This high</text><text class="on-board" x="56" y="63">to win</text></svg>`;
}

/** `before` and `after` are the points around this round. */
export function ringStack(
  headline: string, line: string, cast: readonly Contender[], before: readonly number[], after: readonly number[], target = POINTS_TO_WIN,
): string {
  const best = Math.max(...after);
  const pitch = ROOM / Math.max(target, best);
  const top = target * pitch + HEAD;
  const leaders = after.filter((points) => points === best).length;
  const won = best >= target && leaders === 1;
  const showdown = best >= target && leaders > 1;
  const winners = cast.filter((_, id) => after[id] > before[id]);
  const nobody = winners.length === 0;

  const second = [...before].sort((a, b) => b - a)[1];
  /** Long ears would reach the bunting before their owner has won. */
  const ducks = (character: CharacterId, points: number) => (EARS[character] ?? 0) > (target - points) * pitch + HEAD;

  const people = cast.map(({ look }, id) => {
    const points = after[id];
    const gain = points - before[id];
    const leads = best > 0 && points === best;
    const sole = leads && leaders === 1;
    const news = showdown && leads ? 'Showdown!' : leads && points === target - 1 ? 'Match point!' : '';
    const moods: readonly [Mood, Mood] = nobody ? ['panic', 'woozy'] : ['ready', gain ? 'joy' : leads ? 'scheming' : 'sulk'];
    const rings = list(points, (ring) => {
      const turn = (ring + id) % SHIFTS.length;
      const flight = ring < before[id] ? '' : `;--at:${landingOf(ring - before[id], gain).toFixed(2)}s`;
      return `<i class="hoop${flight && ' new'}" style="bottom:${ring * pitch - 2}px;height:${pitch + 7}px;translate:${SHIFTS[turn]}px;rotate:${TILTS[(ring + id * 2) % TILTS.length]}deg${flight}">${STRIPES}</i>`;
    });
    const looks = ['stander', look.character, gain && 'gained', nobody && 'dunked', ducks(look.character, before[id]) && 'ducked', !(won && sole) && ducks(look.character, points) && 'ducking', before[id] > second && 'led'].filter(Boolean).join(' ');
    // A gained ring lifts its gummy from where it sat before.
    const low = gain * pitch + (before[id] ? 0 : AFLOAT - ON_RING);
    const label = [`${look.name}: ${points} point${points === 1 ? '' : 's'}`, gain && `+${gain} this round`, sole && 'in the lead', news].filter(Boolean).join(', ');
    return `<div class="${looks}" style="${tint(look)};--n:${id};--from:${id < 2 ? -1 : 1};left:${PLACES[id]}px" aria-hidden="true"><div class="body">
        ${gain ? `<span class="hit" style="bottom:${before[id] * pitch + 20}px">${IMPACT}</span>` : ''}${rings}
        <div class="rider" style="bottom:${points ? points * pitch - ON_RING : -AFLOAT}px;--low:${low}px">${swap(portrait(look, moods[0]), portrait(look, moods[1]))}${sole ? CROWN : ''}</div></div>${nobody ? DROPS : ''}</div>
      <div class="plate${gain ? ' gained' : ''}" style="${tint(look)};left:${PLACES[id]}px" role="img" aria-label="${label}">${look.name}<b>${swap(`${before[id]}`, `${points}`)}</b></div>
      ${news && `<b class="news" style="left:${PLACES[id] + 44}px;bottom:${points * pitch}px" aria-hidden="true">${news}</b>`}`;
  }).join('');

  const bunting = won ? 'broken' : best >= target - 1 ? 'shaken' : '';
  return `<div class="result" style="--land:${LANDING}s;--dunk:${DUNK}s;--splash:${SPLASH}s"><i class="swell back"></i>
    <div class="surface">${heightSign(top, pitch, target)}
      <i class="bunting ${bunting}" style="bottom:${top - 36}px"></i><i class="bunting right ${bunting}" style="bottom:${top - 36}px"></i>${people}</div>
    <i class="swell"></i>${won ? CONFETTI : ''}${sash(headline, line, winners)}${legend('<k confirm> Next')}</div>`;
}
