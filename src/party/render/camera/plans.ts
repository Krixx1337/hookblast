import type { Vec2 } from '@hookblast/physics';
import { isStuck } from '../../sim/ice';
import { isGone } from '../../sim/queries';
import type { EventId, Player, Round, Size } from '../../sim/types';
import { fitOf } from './shots';
import type { Pane } from './view';

export type ShotId = 'follow' | 'group' | 'map';

/** How a round is filmed. Plain data, so a mode or a map only says what it wants different. */
export interface CameraPlan {
  /** With one person playing, for as long as they are in. Turned off in the settings, they get `shared` too. */
  solo: ShotId;
  /** With several, or nobody left. `auto` is `map` when the whole map fits, or else `group`. */
  shared: Exclude<ShotId, 'follow'> | 'auto';
  /** `group` keeps the ball in view too. */
  ball: boolean;
  /** Furthest and closest that `group` goes. */
  zoom: readonly [number, number];
  /** Room it leaves around people, in world pixels. */
  room: number;
  /** People can move this far before it does, so that a mouse keeps pointing at the same spot. */
  slack: Readonly<Vec2>;
  /** `map` opens up for people off the sides, who should see their way back. */
  sides: boolean;
}

export const DEFAULTS: CameraPlan = { solo: 'follow', shared: 'auto', ball: false, zoom: [0.5, 1], room: 260, slack: { x: 90, y: 60 }, sides: false };

/** How far out people can set `follow`. */
export const FURTHEST = 0.7;

/** What each mode wants different. */
const MODES: Readonly<Record<EventId, Partial<CameraPlan>>> = { dry: {}, volley: {}, fuse: {}, football: {}, catch: {}, paint: {}, playground: {} };

/** Whatever comes later wins: the mode, the map, then what somebody tries out in the console. */
export const cameraFor = ({ rules, setup }: Pick<Round, 'rules' | 'setup'>, map: Partial<CameraPlan> = {}, tried: Partial<CameraPlan> = {}): CameraPlan =>
  ({ ...DEFAULTS, sides: rules.deadly || rules.goal.counts === 'splashes', ...MODES[setup.event], ...map, ...tried });

/** The whole map counts as fitting when it shows at this zoom or closer. */
const FITS = 0.75;

export function shotFor({ solo, shared }: CameraPlan, alone: boolean, size: Readonly<Size>, pane: Readonly<Pane>): ShotId {
  if (alone) return solo;
  return shared !== 'auto' ? shared : fitOf(size, pane) >= FITS ? 'map' : 'group';
}

type People = Pick<Round, 'players' | 'rules' | 'frost' | 'tick'>;

/** Out for good, or stuck in frost that holds: they sink out of sight, and the round goes on without them. */
export const isDone = (round: People, player: Player): boolean => isGone(player) || isStuck(round, player);

/** The only person playing, until they are out or stuck. */
export function soloOf(round: People): Player | undefined {
  const [person, ...others] = round.players.filter(({ driver }) => driver.kind === 'human');
  return others.length || person && isDone(round, person) ? undefined : person;
}

/** Whom `group` is about: the people still in, or else whoever is left. Never a dummy, as those get knocked far away. */
export function crowdOf(round: People): readonly Player[] {
  const { players, rules } = round;
  const isIn = (player: Player) => !isDone(round, player);
  const people = players.filter(({ driver }) => driver.kind === 'human');
  const others = rules.practice ? [] : players.filter(({ driver }) => driver.kind === 'bot');
  return [people.filter(isIn), others.filter(isIn), people, others].find(({ length }) => length) ?? [];
}
