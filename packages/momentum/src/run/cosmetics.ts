/** Player looks. Red, yellow and cream stay free: they mean hurts, explodes and hookable. */
export interface PlayerColor {
  readonly id: string;
  readonly name: string;
  readonly color: number;
}

export interface PlayerTrail {
  readonly id: string;
  readonly name: string;
  /** From the player outwards. Empty follows the player's colour. */
  readonly colors: readonly number[];
}

export const PLAYER_COLORS: readonly PlayerColor[] = [
  { id: 'cyan', name: 'Cyan', color: 0x35e0ff },
  { id: 'mint', name: 'Mint', color: 0x4dffb0 },
  { id: 'violet', name: 'Violet', color: 0xa98bff },
  { id: 'magenta', name: 'Magenta', color: 0xff6bdc },
];

export const PLAYER_TRAILS: readonly PlayerTrail[] = [
  { id: 'streak', name: 'Streak', colors: [] },
  { id: 'comet', name: 'Comet', colors: [0xffffff, 0x7be9ff, 0x3a6bff] },
  { id: 'aurora', name: 'Aurora', colors: [0x4dffb0, 0x35e0ff, 0xa98bff, 0xff6bdc] },
];
