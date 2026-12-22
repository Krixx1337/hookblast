import type { ArenaId } from '../types';
import type { Arena } from './arena';
import { playground } from './playground';
import { raft } from './raft';

/** Every arena. A new one is a file here plus its line. */
export const ARENAS: readonly Arena[] = [raft, playground];

export function arenaOf(id: ArenaId): Arena {
  const arena = ARENAS.find(candidate => candidate.id === id);
  if (!arena) throw new Error(`Unknown arena: ${id}`);
  return arena;
}
