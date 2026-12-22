import type { ThemeId } from '@hookblast/momentum';

export type Prop = 'gear' | 'door' | 'pipes' | 'truss' | 'crane' | 'stack' | 'crystal' | 'tank' | 'tower' | 'column'
  | 'chain' | 'cable' | 'shelves' | 'speaker' | 'hill' | 'cloud' | 'coil';
export type Mote = 'dust' | 'ember' | 'snow' | 'bubble' | 'spark';

/** Sky, steel and scenery. The colours that carry meaning live in palette.ts and never change. */
export interface Theme {
  /** Top to bottom. */
  sky: readonly [number, number, number];
  /** The big disc behind everything. */
  sun: number;
  /** Silhouettes blend from the sky towards this. */
  shade: number;
  steel: number;
  /** Panel lines and rivets on steel. Quiet on purpose. */
  steelLine: number;
  /** Small lights on steel and doors. */
  accent: number;
  far: readonly Prop[];
  middle: readonly Prop[];
  /** Hangs from the top, closest to the player. */
  near: readonly Prop[];
  mote: Mote;
}

export const THEMES: Readonly<Record<ThemeId, Theme>> = {
  depot: {
    sky: [0x4a1fd6, 0x7a3bf5, 0xff7ab8], sun: 0xffb08a, shade: 0x24107a, steel: 0x150a30, steelLine: 0x32206a, accent: 0xff9ecb,
    far: ['door', 'gear', 'stack'], middle: ['shelves', 'crane', 'pipes'], near: ['chain', 'cable'], mote: 'dust',
  },
  foundry: {
    sky: [0x5a1d3f, 0xb8472f, 0xffa24d], sun: 0xffd08a, shade: 0x3b0f22, steel: 0x1d0b14, steelLine: 0x4a2230, accent: 0xffb27a,
    far: ['stack', 'gear', 'tower'], middle: ['pipes', 'gear', 'crane'], near: ['chain', 'pipes'], mote: 'ember',
  },
  cryo: {
    sky: [0x0c2fae, 0x1f63ea, 0x86b8ff], sun: 0xd6e8ff, shade: 0x08206b, steel: 0x081334, steelLine: 0x1d356f, accent: 0xb7d4ff,
    far: ['crystal', 'door', 'crystal'], middle: ['tank', 'crystal', 'pipes'], near: ['cable', 'chain'], mote: 'snow',
  },
  reactor: {
    sky: [0x044c4d, 0x0b8a6c, 0xa6d95f], sun: 0xe6ff9c, shade: 0x03302f, steel: 0x061c1f, steelLine: 0x15454a, accent: 0xc8ff7a,
    far: ['tower', 'coil', 'gear'], middle: ['coil', 'tank', 'pipes'], near: ['cable', 'pipes'], mote: 'bubble',
  },
  warden: {
    sky: [0x25124f, 0x6d2a8c, 0xf0709b], sun: 0xffc3b0, shade: 0x1a0a3a, steel: 0x0f0822, steelLine: 0x35204f, accent: 0xffa7c4,
    far: ['door', 'column', 'gear'], middle: ['column', 'truss', 'column'], near: ['chain', 'chain'], mote: 'ember',
  },
  rush: {
    sky: [0x2a1ad1, 0xa32ce0, 0xff6fb5], sun: 0xffe0f0, shade: 0x1c0d80, steel: 0x140838, steelLine: 0x3a1f7d, accent: 0xff9be8,
    far: ['speaker', 'gear', 'speaker'], middle: ['truss', 'speaker', 'coil'], near: ['cable', 'cable'], mote: 'spark',
  },
  training: {
    sky: [0x2f5bea, 0x5f8dff, 0xffc7dd], sun: 0xfff3d6, shade: 0x2340a8, steel: 0x141c48, steelLine: 0x2f3d86, accent: 0xffd1e6,
    far: ['hill', 'cloud', 'hill'], middle: ['hill', 'crane', 'cloud'], near: ['cable', 'cable'], mote: 'dust',
  },
};
