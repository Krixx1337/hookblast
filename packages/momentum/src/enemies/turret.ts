import { drone } from './drone';
import type { EnemyDefinition } from './types';

/** Stands in until the real one is written. */
export const turret: EnemyDefinition = { ...drone, kind: 'turret' };
