import { court } from './court';
import type { ArenaLook } from './look';

/** The same stands as centre court, around grass. */
export const pitch: ArenaLook = { ...court, solid: { light: 0xb8f07a, main: 0x6fce4c, dark: 0x45a63c, edge: 0x24602f } };
