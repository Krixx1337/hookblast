import { graphicsContextToSvg, type GraphicsContext } from 'pixi.js';
import { createBody, type Dangle } from '../render/characters';
import { createFace } from '../render/face';
import type { Mood } from '../render/feelings';
import type { SeatLook } from '../render/style';
import { boomerangArt, HELD, weaponArt } from '../render/weapons';
import { effectOf } from '../sim/mods';
import type { ModId, WeaponId } from '../sim/types';

const cache = new Map<string, string>();
let copies = 0;

/**
 * The exporter names gradients the same in every piece, so on a shared page the first would colour them all,
 * and Chrome won't paint from one in a hidden part of the page. Every copy handed out gets names of its own.
 */
const remember = (key: string, make: () => string): string => {
  let picture = cache.get(key);
  if (!picture) cache.set(key, picture = make());
  copies += 1;
  return picture.replaceAll('gradient-', `gradient-${copies}-`);
};

let pieces = 0;

/** The exporter wraps every piece in its own document; pieces are put together in one. */
const piece = (context: GraphicsContext, x = 0, y = 0): string => {
  pieces += 1;
  const inner = graphicsContextToSvg(context).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')
    .replaceAll('pixi-grad-', `gradient-${pieces}-`);
  return `<g transform="translate(${x} ${y})">${inner}</g>`;
};

/** A gummy for the menus, from the same art as in the arena. */
export function portrait(look: SeatLook, mood: Mood = 'ready'): string {
  return remember(`${look.character} ${mood}`, () => {
    const { context, halo, dangles, foot } = createBody(look);
    const face = createFace();
    face.show(mood, false);
    const features = face.view.children.map((part) =>
      piece((part as unknown as { context: GraphicsContext }).context, part.x + 2, part.y));
    const feet = [-8, 8].map((x) => piece(foot, x, 12)).join('');
    // Whatever stands up on top can be folded down by the styles.
    const hung = (part: Dangle, art: GraphicsContext) => (part.y < -10
      ? `<g transform="translate(${part.x} ${part.y})"><g class="ear${part.x < 0 ? ' left' : ''}">${piece(art)}</g></g>` : piece(art, part.x, part.y));
    const back = dangles.map((part) => hung(part, part.halo)).join('') + piece(halo) + dangles.map((part) => hung(part, part.context)).join('');
    return `<svg class="gummy" viewBox="-44 -58 88 80" aria-hidden="true">${back}${feet}${piece(context)}${features.join('')}</svg>`;
  });
}

/** Boomerangs wear their owner's colour here too, and special ones their own shape. */
export function weaponIcon(weapon: WeaponId, { color }: Pick<SeatLook, 'color'>, mod?: ModId): string {
  // It is taller than the others.
  if (weapon === 'boomerang') return remember(`${weapon} ${color} ${mod}`, () => `<svg viewBox="${effectOf(mod) === 'giant' ? '-19 -41 86 82' : '-9 -27 66 54'}" aria-hidden="true">${piece(boomerangArt(color, HELD, mod))}</svg>`);
  return remember(weapon, () => `<svg viewBox="0 -19 44 38" aria-hidden="true">${piece(weaponArt[weapon])}</svg>`);
}
