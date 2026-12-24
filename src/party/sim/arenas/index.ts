import type { ArenaId } from '../types';
import type { Arena } from './arena';
import { bumper } from './bumper';
import { cake } from './cake';
import { canvas } from './canvas';
import { court } from './court';
import { dome } from './dome';
import { geyser } from './geyser';
import { grove } from './grove';
import { icebox } from './icebox';
import { pier } from './pier';
import { pitch } from './pitch';
import { playground } from './playground';
import { raft } from './raft';
import { range } from './range';
import { river } from './river';
import { swing } from './swing';
import { towers } from './towers';
import { volcano } from './volcano';

/** Every arena. A new one is a file here plus its line. */
export const ARENAS: readonly Arena[] = [raft, bumper, river, geyser, swing, volcano, pier, icebox, towers, cake, grove, court, dome, pitch, range, canvas, playground];

export function arenaOf(id: ArenaId): Arena {
  const arena = ARENAS.find(candidate => candidate.id === id);
  if (!arena) throw new Error(`Unknown arena: ${id}`);
  return arena;
}
