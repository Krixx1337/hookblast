/** Everything the README pictures are drawn with. All of it comes out as SVG, with the game's own gummies, weapons and backdrops. */
import opentype from 'opentype.js';
import { Graphics, graphicsContextToSvg, type Container } from 'pixi.js';
import { arenaLook } from '../../src/party/render/arenas';
import { weaponIcon, portrait } from '../../src/party/shell/portrait';
import { lookOf } from '../../src/party/shell/cast';
import type { Mood } from '../../src/party/render/feelings';
import type { CharacterId } from '../../src/party/render/style';
import type { ArenaId, ModId, WeaponId } from '../../src/party/sim/types';
import fredoka from '@fontsource/fredoka/files/fredoka-latin-700-normal.woff?url';
import fredokaSoft from '@fontsource/fredoka/files/fredoka-latin-500-normal.woff?url';

export const INK = '#2a1c4a';
export const YELLOW = '#ffdf3d';
export const PINK = '#ff4f97';
export const GREEN = '#51b71c';
export const PURPLE = '#a56bff';
export const BLUE = '#2f97f5';
export const GUMMY: Readonly<Record<CharacterId, string>> = { cat: '#ff3f95', blob: '#9ae82c', bunny: '#b27aff', candy: '#ffd829' };
const RIND: Readonly<Record<CharacterId, string>> = { cat: '#5e1a53', blob: '#384a36', bunny: '#432777', candy: '#694238' };

/**
 * Letters are drawn as outlines. A picture on GitHub can't load a font, and one packed inside would depend on what the
 * host allows.
 */
const [bold, soft] = await Promise.all([fredoka, fredokaSoft].map((url) => opentype.load(url)));

export const round = (value: number): number => Math.round(value * 10) / 10;

export interface Lettering {
  fill?: string;
  /** Width of the outline, as a share of the size. 0 for none. */
  edge?: number;
  /** How far the shadow falls, as a share of the size. */
  drop?: number;
  anchor?: 'start' | 'middle' | 'end';
  rotate?: number;
  soft?: boolean;
  /** Longer than this is a mistake in the layout, so it stops the build. */
  max?: number;
}

export const widthOf = (text: string, size: number, light = false): number => (light ? soft : bold).getAdvanceWidth(text, size);

export function label(text: string, x: number, y: number, size: number, { fill = 'white', edge = 0.16, drop = 0.07, anchor = 'middle', rotate = 0, soft: light = false, max = Infinity }: Lettering = {}): string {
  const width = widthOf(text, size, light);
  if (width > max) throw new Error(`"${text}" is ${Math.round(width)} wide and has room for ${max}`);
  const from = anchor === 'middle' ? -width / 2 : anchor === 'end' ? -width : 0;
  const d = (light ? soft : bold).getPath(text, from, 0, size).toPathData(1);
  const outline = edge ? `stroke="${INK}" stroke-width="${round(size * edge)}" stroke-linejoin="round"` : '';
  return `<g transform="translate(${round(x)} ${round(y)})${rotate ? ` rotate(${rotate})` : ''}">${edge && drop ? `<path d="${d}" transform="translate(0 ${round(size * drop)})" fill="${INK}" ${outline}/>` : ''}<path d="${d}" fill="${fill}" ${outline} paint-order="stroke"/></g>`;
}

/** Several lines around the middle of `y`, as wide as they need to be. */
export function lines(text: string, x: number, y: number, size: number, max: number, style: Lettering = {}): string {
  const rows: string[] = [];
  for (const word of text.split(' ')) {
    const longer = rows.length ? `${rows[rows.length - 1]} ${word}` : word;
    if (rows.length && widthOf(longer, size, style.soft) <= max) rows[rows.length - 1] = longer;
    else rows.push(word);
  }
  const step = size * 1.16;
  return rows.map((row, i) => label(row, x, y + (i - (rows.length - 1) / 2) * step, size, { ...style, max })).join('');
}

export interface Letter { d: string; x: number; width: number }

/** Each letter around its own middle, to be moved one by one. */
export function letters(text: string, size: number, tight = 0): Letter[] {
  let x = 0;
  return [...text].map((char, i, all) => {
    const width = widthOf(char, size);
    const kerning = i + 1 < all.length ? widthOf(char + all[i + 1], size) - width - widthOf(all[i + 1], size) : 0;
    const letter = { d: bold.getPath(char, -width / 2, 0, size).toPathData(1), x: x + width / 2, width };
    x += width + kerning + tight * size;
    return letter;
  });
}

const inner = (svg: string): string => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');

export interface Pose { size?: number; flip?: boolean; rotate?: number; weapon?: WeaponId; mod?: ModId; aim?: number; className?: string; style?: string }

/** A gummy with the middle of its body at this spot. At size 1 it is 40 high, as in the arena. */
export function gummy(who: CharacterId, mood: Mood, x: number, y: number, { size = 1, flip = false, rotate = 0, weapon, mod, aim = 0 }: Pose = {}): string {
  const look = lookOf(who);
  const held = weapon ? `<g transform="translate(0 2) rotate(${aim})">${inner(weaponIcon(weapon, look, mod))}<circle cx="${weapon === 'boomerang' ? 20 : 15}" cy="3" r="5" fill="${GUMMY[who]}" stroke="${RIND[who]}" stroke-width="2.4"/></g>` : '';
  return `<g transform="translate(${round(x)} ${round(y)}) rotate(${rotate}) scale(${flip ? -size : size} ${size}) translate(0 5)">${inner(portrait(look, mood))}${held}</g>`;
}

export const weapon = (id: WeaponId, x: number, y: number, size: number, rotate = 0, color = 0xffd829, mod?: ModId): string =>
  `<g transform="translate(${x} ${y}) rotate(${rotate}) scale(${size}) translate(${id === 'boomerang' ? -24 : -23} 0)">${inner(weaponIcon(id, { color }, mod))}</g>`;

/** The rubber duck of `render/gummy.ts`, in two layers with room for a gummy between them. */
export const DUCK = {
  back: `<path d="M-34 2Q-44-8-42-20Q-30-10-18-10L20-12C40-8 40 22 14 24H-14C-28 24-34 14-34 2Z" fill="#ffb31a" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>`,
  front: `<path d="M-33 0Q0 12 34 0C37 16 28 24 14 24H-14C-28 24-34 14-33 0Z" fill="#ffd52e" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/><path d="M-17 9Q-3 22 9 10" fill="none" stroke="#f09a10" stroke-width="3" stroke-linecap="round"/><g transform="translate(33 -9)"><path d="M11-4 25-1 24 5 11 6Z" fill="#ff7a21" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><circle r="14" fill="#ffd52e" stroke="${INK}" stroke-width="2.8"/><ellipse cx="-5" cy="-7" rx="4" ry="2.4" fill="white" opacity=".85"/><circle cx="5" cy="-3" r="2.6" fill="${INK}"/><circle cx="4.2" cy="-4" r=".9" fill="white"/></g>`,
};

export const duck = (who: CharacterId, mood: Mood, x: number, y: number, size: number, flip = false): string =>
  `<g transform="translate(${x} ${y}) scale(${flip ? -size : size} ${size})">${DUCK.back}${gummy(who, mood, -4, -13, { size: 0.95 })}${DUCK.front}</g>`;

export const balloon = (color: string): string =>
  `<path d="M-3-9H3L0-4Z" fill="${color}" stroke="${INK}" stroke-width="2"/><ellipse cy="1" rx="8" ry="8.5" fill="${color}" stroke="${INK}" stroke-width="2.4"/><ellipse cx="-3" cy="-2" rx="2" ry="2.8" fill="white" opacity=".9"/>`;

/** Uneven spikes, so it looks drawn rather than stamped. The same as in `shell/art.ts`. */
export function star(points: number, outer: number, dent: number, turn = 0): string {
  return `M${Array.from({ length: points * 2 }, (_, i) => {
    const reach = i % 2 ? dent : outer * (0.74 + 0.26 * ((i * 0.618) % 1));
    const angle = i * Math.PI / points + turn;
    return `${round(Math.cos(angle) * reach)} ${round(Math.sin(angle) * reach)}`;
  }).join('L')}Z`;
}

/** The comic flash of a hit, in the colour of whoever dealt it. */
export const flash = (r: number, color: string): string =>
  `<path d="${star(15, r, r * 0.52)}" fill="${color}" stroke="${INK}" stroke-width="${round(r * 0.05)}" stroke-linejoin="round"/><path d="${star(12, r * 0.74, r * 0.36, 0.3)}" fill="white"/>`;

/** A grenade going off: hot in the middle, with bits of gummy flying. */
export const boom = (r: number): string =>
  `<circle r="${r * 1.1}" fill="none" stroke="#ffab2e" stroke-width="${round(r * 0.07)}" opacity=".8"/><path d="${star(16, r, r * 0.66)}" fill="#ffc531" stroke="${INK}" stroke-width="${round(r * 0.06)}" stroke-linejoin="round"/><path d="${star(13, r * 0.72, r * 0.42, 0.2)}" fill="#ff7a21"/><path d="${star(11, r * 0.46, r * 0.26, 0.5)}" fill="#fff6d8"/>`;

export const drops = (color: string, spots: readonly (readonly [x: number, y: number, r: number, turn: number])[]): string => spots.map(([x, y, r, turn]) =>
  `<path transform="translate(${x} ${y}) rotate(${turn}) scale(${r})" d="M0-1.7C.6-.7 1-.2 1 .35A1 1 0 0 1-1 .35C-1-.2-.6-.7 0-1.7Z" fill="${color}" stroke="${INK}" stroke-width="${round(3.4 / r)}"/>`).join('');

/** Inflated vinyl with welded seams, like the floors of The Raft. */
export function vinyl(x: number, y: number, width: number, height: number, main: string, cells = Math.round(width / height / 0.9)): string {
  const seams = Array.from({ length: cells - 1 }, (_, i) => x + width * (i + 1) / cells);
  const r = Math.min(18, height / 2.4);
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${r}" fill="${main}"/>
    <path d="M${x} ${y + height * 0.62}h${width}v${height * 0.38 - r}a${r} ${r} 0 0 1-${r} ${r}h-${width - r * 2}a${r} ${r} 0 0 1-${r}-${r}Z" fill="${INK}" opacity=".16"/>
    <path d="M${x + r} ${y + 9}h${width - r * 2}" stroke="white" stroke-width="6" stroke-linecap="round" opacity=".55"/>
    ${seams.map((at) => `<path d="M${round(at)} ${y + 3}v${height - 6}" stroke="${INK}" stroke-width="4" opacity=".28"/>`).join('')}
    <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${r}" fill="none" stroke="${INK}" stroke-width="6"/>`;
}

/** The round button of the menus. `x` and `y` are its middle. */
export function pill(text: string, x: number, y: number, width: number, height: number, size: number, fill = '#ffb81f'): string {
  const [left, top, r] = [x - width / 2, y - height / 2, height / 2];
  return `<rect x="${left}" y="${top + 12}" width="${width}" height="${height}" rx="${r}" fill="${INK}" stroke="${INK}" stroke-width="7"/>
    <rect x="${left}" y="${top}" width="${width}" height="${height}" rx="${r}" fill="${fill}"/>
    <path d="M${left + r} ${top + 9}H${left + width - r}" stroke="white" stroke-width="9" stroke-linecap="round" opacity=".5"/>
    <path d="M${left + r * 0.72} ${top + height - 9}H${left + width - r * 0.72}" stroke="${INK}" stroke-width="12" stroke-linecap="round" opacity=".16"/>
    <rect x="${left}" y="${top}" width="${width}" height="${height}" rx="${r}" fill="none" stroke="${INK}" stroke-width="7"/>
    <path d="M${left + r * 0.62} ${top + height * 0.3}l${round(height * 0.3)}-5" stroke="white" stroke-width="${round(height * 0.1)}" stroke-linecap="round" opacity=".85"/>
    ${label(text, x, y + size * 0.34, size, { max: width - r })}`;
}

let pieces = 0;

/** A drawing of the game, taken apart into SVG. What isn't a plain drawing, such as a blur, stays behind. */
function redraw(view: Container): string {
  if (!view.visible) return '';
  const own = view instanceof Graphics ? inner(graphicsContextToSvg(view.context, 1)).replaceAll('pixi-grad-', `bg${++pieces}-`) : '';
  const { a, b, c, d, tx, ty } = view.localTransform;
  view.updateLocalTransform();
  const moved = [a, b, c, d, tx, ty].map((value) => Math.round(value * 1000) / 1000).join(' ');
  return `<g${moved === '1 0 0 1 0 0' ? '' : ` transform="matrix(${moved})"`}${view.alpha === 1 ? '' : ` opacity="${round(view.alpha)}"`}>${own}${view.children.map((child) => redraw(child as Container)).join('')}</g>`;
}

/** The backdrop of a map on its 1280 x 720 card. `look` is where whoever lives there looks. */
export function backdrop(arena: ArenaId, look = { x: 640, y: 360 }): string {
  const scenery = arenaLook(arena).scenery();
  scenery.update?.(1, { left: 0, top: 0, right: 1280 }, look);
  scenery.view.scale.set(1);
  const settle = (view: Container) => { view.updateLocalTransform(); view.children.forEach((child) => settle(child as Container)); };
  settle(scenery.view);
  return redraw(scenery.view);
}

export interface Water { top: string; deep: string; foam: string }

/** Two rows of waves that never stop. Goes below everything that floats, or in front of it. */
export function waves(width: number, y: number, height: number, { top, deep, foam }: Water, row = 0): string {
  const step = 160;
  const count = Math.ceil(width / step) + 2;
  const crest = `M${-step} 0${`q${step / 4} 20 ${step / 2} 0t${step / 2} 0`.repeat(count + 1)}`;
  return `<g transform="translate(0 ${y})"><g class="${row ? 'tide back' : 'tide'}"><path d="${crest}V${height + 20}H${-step}Z" fill="${row ? deep : top}"/><path d="${crest}" fill="none" stroke="${foam}" stroke-width="6" stroke-linecap="round"/></g></g>`;
}

export const WAVE_CSS = '.tide{animation:tide 5s linear infinite}.back{animation:tide 8s linear infinite reverse}@keyframes tide{to{transform:translateX(160px)}}';

export type Theme = 'day' | 'night';

export interface Plate { width: number; height: number; body: string; css?: string; alt: string; /** Rounded, with a thick edge. Without one it lies straight on the page. */ card?: boolean }

/** `still` keeps the finished picture for whoever has turned movement off. */
export function sheet({ width, height, body, css = '', alt, card = true }: Plate): string {
  const art = card
    ? `<defs><clipPath id="card"><rect x="3" y="3" width="${width - 6}" height="${height - 6}" rx="30"/></clipPath></defs><g clip-path="url(#card)">${body}</g><rect x="4" y="4" width="${width - 8}" height="${height - 8}" rx="29" fill="none" stroke="${INK}" stroke-width="8"/>`
    : body;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${alt}"><style>${css}@media(prefers-reduced-motion:reduce){*{animation:none!important}}</style>${art}</svg>`
    .replace(/\n\s*/g, '').replace(/ aria-hidden="true"/g, '');
}
