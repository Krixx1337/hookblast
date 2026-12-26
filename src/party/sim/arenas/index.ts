import type { ArenaId } from '../types';
import type { Arena } from './arena';
import { atoll } from './atoll';
import { blocker } from './blocker';
import { bumper } from './bumper';
import { cake } from './cake';
import { canvas } from './canvas';
import { coldstore } from './coldstore';
import { court } from './court';
import { cupcakes } from './cupcakes';
import { factory } from './factory';
import { gallery } from './gallery';
import { geyser } from './geyser';
import { grove } from './grove';
import { icebox } from './icebox';
import { lanterns } from './lanterns';
import { moonpool } from './moonpool';
import { pagoda } from './pagoda';
import { pinpitch } from './pinpitch';
import { pitch } from './pitch';
import { playground } from './playground';
import { prism } from './prism';
import { raft } from './raft';
import { range } from './range';
import { ratrace } from './ratrace';
import { river } from './river';
import { swing } from './swing';
import { towers } from './towers';
import { volcano } from './volcano';

/** Every arena. A new one is a file here plus its line. */
export const ARENAS: readonly Arena[] = [
  raft, bumper, river, geyser, swing, volcano, icebox, towers,
  moonpool, factory,
  cake, cupcakes, grove, pagoda,
  blocker, lanterns, coldstore,
  court, atoll, ratrace, pitch, pinpitch, range, prism, canvas, gallery,
  playground,
];

export function arenaOf(id: ArenaId): Arena {
  const arena = ARENAS.find(candidate => candidate.id === id);
  if (!arena) throw new Error(`Unknown arena: ${id}`);
  return arena;
}
