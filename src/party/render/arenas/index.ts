import type { ArenaId } from '../../sim/types';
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
import type { ArenaLook } from './look';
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

/** A new arena is one file and one line here. */
const looks: Record<ArenaId, ArenaLook> = {
  raft, bumper, river, geyser, swing, volcano, icebox, towers,
  moonpool, factory,
  cake, cupcakes, grove, pagoda,
  blocker, lanterns, coldstore,
  court, atoll, ratrace, pitch, pinpitch, range, prism, canvas, gallery,
  playground,
};

export const arenaLook = (id: ArenaId): ArenaLook => looks[id];
