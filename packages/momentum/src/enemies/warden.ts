import { bruiser } from './bruiser';
import type { EnemyDefinition } from './types';

/** Stands in until the real one is written. */
export const warden: EnemyDefinition = { ...bruiser, kind: 'warden' };
