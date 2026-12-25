import { TRUNK } from '../sim/arenas/grid';
import { TILE } from '../sim/tuning';
import type { Block } from '../sim/types';
import type { ArenaLook, BrittleSkin, LoadSkin, TileLook, Vinyl } from './arenas/look';

/** Slim and lime, or fat and deep green: the same everywhere, so it only has to be learned once. */
export const THIN: Vinyl = { light: 0xf6ffb0, main: 0xcfe858, dark: 0x8fb52a, edge: 0x3d5a14 };
export const THICK: Vinyl = { light: 0x7fe08a, main: 0x2f9d55, dark: 0x14623d, edge: 0x082f24 };
/** The inside of bamboo, wherever it was cut. */
export const PITH = 0xfff6d6;
const CHOCOLATE: Vinyl = { light: 0xb8754a, main: 0x7d4527, dark: 0x522814, edge: 0x2b110a };
/** What is inside most things. Always pale, so a split shows from across the arena. */
const FILLING = 0xfff3d2;

/** What a tile sounds like as it breaks, next to foam: that is 1 and 1. */
export interface Breaks { sound: 'crunch' | 'snap' | 'chink' | 'toll'; volume: number; rate: number }

interface Material {
  /** Its colours on every map. Without them it wears the map's own. */
  own?: Vinyl;
  /** When it takes two hits: darker than what takes one. */
  tough: Vinyl;
  /** What shows through a crack. */
  split: number;
  breaks: Breaks;
}

/** Everything that differs by what a breakable thing is made of, except for how it is drawn. */
const MATERIALS = {
  foam: { tough: CHOCOLATE, split: FILLING, breaks: { sound: 'crunch', volume: 1, rate: 1 } },
  pastry: { tough: CHOCOLATE, split: FILLING, breaks: { sound: 'crunch', volume: 0.9, rate: 0.85 } },
  bamboo: { own: THIN, tough: THICK, split: PITH, breaks: { sound: 'snap', volume: 1, rate: 1.25 } },
  // Old boards and the iron round them.
  crate: { tough: { light: 0xbd8a5c, main: 0x7d5232, dark: 0x4e311f, edge: 0x21140e }, split: 0xffe9c4, breaks: { sound: 'snap', volume: 1, rate: 0.9 } },
  // Ice so thick that it is blue.
  crystal: { tough: { light: 0x78c8ee, main: 0x2479b4, dark: 0x124c80, edge: 0x08284c }, split: 0xf2fdff, breaks: { sound: 'chink', volume: 0.9, rate: 1 } },
  crust: { tough: { light: 0x8a5a4e, main: 0x5a2f2a, dark: 0x381a18, edge: 0x1a0a0a }, split: 0xffefb8, breaks: { sound: 'crunch', volume: 1, rate: 0.7 } },
  // Brown on purpose: no bamboo and no stone is.
  logs: {
    own: { light: 0xe0a46a, main: 0xb06f3c, dark: 0x74421f, edge: 0x351a10 }, tough: { light: 0xb98556, main: 0x8a5530, dark: 0x593218, edge: 0x2a140c },
    split: FILLING, breaks: { sound: 'snap', volume: 1.1, rate: 0.7 },
  },
  bell: {
    own: { light: 0xffe08a, main: 0xd9a03a, dark: 0x9a6420, edge: 0x4a2a10 }, tough: { light: 0xe0b466, main: 0xa87428, dark: 0x6e4516, edge: 0x35200c },
    split: FILLING, breaks: { sound: 'toll', volume: 1, rate: 1 },
  },
} satisfies Record<BrittleSkin | LoadSkin, Material>;

/** Whether this hangs there to come down, except for bamboo with something above it. */
export const isLoad = ({ kind, stem, load }: Pick<Block, 'kind' | 'stem' | 'load'>): boolean =>
  (kind === 'solid' || kind === 'brittle') && load !== undefined && Math.abs(load) < TRUNK && stem === undefined;

type Spot = Pick<Block, 'x' | 'width' | 'drift'>;

/** What tiles look like where this one is. Only `x` counts, and nothing but drifting floor ever changes that, so nothing turns into something else on its way. */
export function lookAt<Look extends Pick<ArenaLook, 'parts'>>(look: Look, { x, width, drift }: Spot): Look | TileLook {
  const { parts } = look;
  if (!parts || drift) return look;
  const column = (x + width / 2) / TILE;
  return (parts.filter(({ from }) => from <= column).at(-1) ?? parts[0]).look;
}

/** Whether this is drawn as bamboo: anything breakable where that is the skin, and whatever holds up a load anywhere. */
export const isBamboo = (block: Pick<Block, 'kind' | 'stem' | 'load'> & Spot, look: Pick<ArenaLook, 'brittleSkin' | 'parts'>): boolean =>
  block.kind === 'brittle' && !isLoad(block) && (block.stem !== undefined || block.load !== undefined || lookAt(look, block).brittleSkin === 'bamboo');

export interface Made extends Pick<Material, 'split' | 'breaks'> {
  skin: BrittleSkin | LoadSkin;
  /** The pale one of the two that take turns, and the main one. */
  colors: readonly [Vinyl, Vinyl];
}

/** What a breakable block or a load is made of here. Its drawing, its pieces and its sound all ask this, so they agree. */
export function madeOf(block: Pick<Block, 'kind' | 'stem' | 'load' | 'tough'> & Spot, arena: Pick<ArenaLook, 'brittle' | 'brittleSkin' | 'tough' | 'loadSkin' | 'parts'>): Made {
  const look = lookAt(arena, block);
  const skin = isLoad(block) ? look.loadSkin ?? 'logs' : isBamboo(block, arena) ? 'bamboo' : look.brittleSkin;
  const { own, tough, split, breaks }: Material = MATERIALS[skin];
  const one = block.tough ? own ? tough : look.tough ?? tough : own;
  return { skin, colors: one ? [one, one] : look.brittle, split, breaks };
}

/** What loads shed here. */
export const chipsOf = (look: Pick<ArenaLook, 'loadSkin' | 'parts'>, spot: Spot): Vinyl => MATERIALS[lookAt(look, spot).loadSkin ?? 'logs'].own;
