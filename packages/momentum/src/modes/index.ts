import type { World } from '../world';
import { Boss } from './boss';
import { Rush } from './rush';
import type { Mode } from './types';
import { Vault } from './vault';

export function createMode(world: World): Mode {
  if (world.level.kind === 'boss') return new Boss(world);
  if (world.level.kind === 'rush') return new Rush(world);
  return new Vault(world);
}
