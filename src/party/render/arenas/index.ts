import type { ArenaId } from '../../sim/types';
import { bumper } from './bumper';
import { cake } from './cake';
import { canvas } from './canvas';
import { court } from './court';
import { geyser } from './geyser';
import { grove } from './grove';
import { icebox } from './icebox';
import type { ArenaLook } from './look';
import { pitch } from './pitch';
import { playground } from './playground';
import { raft } from './raft';
import { river } from './river';
import { swing } from './swing';
import { volcano } from './volcano';

/** A new arena is one file and one line here. */
const looks: Partial<Record<ArenaId, ArenaLook>> = {
  raft, bumper, river, geyser, swing, volcano, pier: raft, icebox, towers: river,
  moonpool: swing, logjam: river, glacier: icebox, skyline: raft, factory: bumper,
  cake, cupcakes: cake, grove, pagoda: grove,
  court, atoll: geyser, dome: court, ratrace: swing, pitch, pinpitch: bumper, range: canvas, prism: icebox, canvas, gallery: canvas,
  playground,
};

/** An arena without its own look borrows the main pool. */
export const arenaLook = (id: ArenaId): ArenaLook => looks[id] ?? raft;
