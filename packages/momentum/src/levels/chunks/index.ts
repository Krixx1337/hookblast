import { ARENAS } from './arenas';
import type { Chunk } from './art';
import { CORES } from './cores';
import { HALLS } from './halls';
import { ROOMS } from './rooms';
import { SHAFTS } from './shafts';

/** Every handmade room. Add one by drawing it in the file for its role. */
export const CHUNKS: readonly Chunk[] = [...ROOMS, ...HALLS, ...SHAFTS, ...ARENAS, ...CORES];

export * from './art';
