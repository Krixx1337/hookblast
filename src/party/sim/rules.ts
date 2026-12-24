import { MODS } from './mods';
import { changed, PARTY, type Physics, type PhysicsChange } from './physics';
import { CRATE, FREEZE, LOW_GRAVITY, PAINT } from './tuning';
import type { EventId, Kit, Round, RoundSetup, Seat, TwistId, WeaponId } from './types';

/**
 * The switches a mode is made of. Shared code asks these and never which mode it is, so a new mode gets every
 * weapon, block and map for free. What wins a round is the only part that lives in `events`.
 */
/** The kit everyone holds at the start, and again once a crate kit is used up. */
export interface Rules extends Kit {
  /** Two against two. Partners can't hurt or hook each other, and start on their own side. */
  teams: boolean;
  /** Seats get their starting spots by chance. */
  shuffled: boolean;
  /** Weapons work on rivals. */
  hurt: boolean;
  /** How hard hits throw. 1 is normal. */
  knock: number;
  /** Rivals can be hooked. */
  hook: boolean;
  /** Bodies push each other. */
  bump: boolean;
  /** Thrown players knock others over. */
  bowl: boolean;
  /** Whoever gets hit has an air jump left to come back with. */
  spareJump: boolean;
  /** Everyone, and every shot, stays on their team's half. */
  halves: boolean;
  /** The starting kit never runs out, and crate kits wear off over time. */
  endless: boolean;
  /** Only whoever has the bomb may use the usual weapon. */
  carrierOnly: boolean;
  /** What a solid hit does to a rival, whatever the weapon: throws them, catches them (only zCatch knows how), or takes them out. A weak splash always throws. */
  strike: 'throw' | 'catch' | 'out';
  /** Falling in the water puts you out of the round. Otherwise you just start again from your spot. */
  deadly: boolean;
  freeze: FreezeRules;
  crates?: CrateRules;
  /** Now and then the physics change for a while. */
  spells?: SpellRules;
}

/** The numbers are explained at `FREEZE`. Frost on a map uses them too. */
export interface FreezeRules extends Readonly<typeof FREEZE> {
  /** What somebody frozen can still do. */
  keeps: readonly ('move' | 'jump' | 'hook' | 'fire')[];
}

export interface SpellRules {
  change: PhysicsChange;
  /** Ticks to the first warning, and from the end of one to the next, each with up to how many more by chance. */
  first: readonly [number, number];
  gap: readonly [number, number];
  lasts: number;
}

export interface CrateRules {
  weapons: readonly (WeaponId | Kit)[];
  /** Now and then it is this one instead: how often, from 0 to 1. */
  rare?: Kit & { odds: number };
  /** How many lie around at once. */
  most: number;
  /** Ticks to the first one and between two, each with up to how many more by chance. */
  first: readonly [number, number];
  gap: readonly [number, number];
  /** Height they start from. */
  from: number;
  /** How many shots are in one, if not the usual. */
  shots?: number;
  /** Ticks until the kit is gone again. `CRATE.lasts` for endless loadouts or unlimited crate ammo if omitted. */
  lasts?: number;
}

const CRATES: CrateRules = { weapons: ['hammer', 'boomerang'], most: 2, first: [150, 90], gap: [330, 180], from: -CRATE.radius };

const BASE: Rules = {
  teams: false, shuffled: true, hurt: true, knock: 1, hook: true, bump: true, bowl: true, spareJump: false, halves: false,
  weapon: 'grenade', endless: false, carrierOnly: false, strike: 'throw', deadly: false, crates: CRATES,
  freeze: { ...FREEZE, keeps: [] },
};

/** What a mode, variant or recipe turns: switches and physics. Whatever comes later wins. */
export type Changes = Partial<Omit<Rules, 'freeze'>> & { freeze?: Partial<FreezeRules>; physics?: PhysicsChange };

/** Both, with `more` on top. Changing the weapon replaces its modifier as well. */
export const over = (rules: Changes = {}, more: Changes = {}): Changes => ({
  ...rules,
  ...(rules.mod && more.weapon !== undefined && more.weapon !== rules.weapon && { mod: undefined }),
  ...more,
  ...((rules.freeze || more.freeze) && { freeze: { ...rules.freeze, ...more.freeze } }),
});

const MODES: Readonly<Record<EventId, Changes>> = {
  dry: { spareJump: true, deadly: true, crates: { ...CRATES, most: 1, first: [CRATE.calm, 0], rare: { weapon: 'laser', mod: 'freeze', odds: 0.2 } } },
  volley: {
    teams: true, shuffled: false, hurt: false, hook: false, bump: false, bowl: false, halves: true, weapon: 'hammer', endless: true,
    crates: { ...CRATES, weapons: ['grenade'], most: 1, gap: [540, 180], from: 36, lasts: 360 },
  },
  fuse: { weapon: 'hammer', endless: true, carrierOnly: true, deadly: true, crates: { ...CRATES, weapons: [{ weapon: 'laser', mod: 'freeze' }], most: 1, first: [150, 60], gap: [240, 120], shots: 1, lasts: 600 } },
  football: { teams: true, shuffled: false },
  catch: { bowl: false, weapon: 'laser', endless: true, strike: 'catch' },
  paint: { knock: PAINT.knock },
  playground: { shuffled: false },
};

/** Switches behind old twist IDs that can still be replayed. Bounty lives with its event. */
export const LEGACY_TWISTS: Readonly<Record<Exclude<TwistId, 'bounty'>, Changes>> = {
  hammers: { weapon: 'hammer', endless: true, crates: undefined },
  crates: { crates: { ...CRATES, first: [11, 0], gap: [130, 0] } },
  moon: { spells: { change: LOW_GRAVITY, first: [300, 120], gap: [420, 180], lasts: 390 } },
};

type Mix = Pick<RoundSetup, 'event' | 'twist' | 'rules'>;
const layersOf = ({ event, twist, rules }: Mix): Changes[] => [MODES[event], (twist && twist !== 'bounty' ? LEGACY_TWISTS[twist] : undefined) ?? {}, rules ?? {}];

export function rulesOf(mix: Mix): Rules {
  const { physics: _, freeze, ...rules } = layersOf(mix).reduce<Changes>(over, BASE);
  return { ...BASE, ...rules, freeze: { ...BASE.freeze, ...freeze } };
}

export const kitOf = (choice: WeaponId | Kit): Kit => typeof choice === 'string' ? { weapon: choice } : choice;

export const sameKit = (a: Kit, b: Kit): boolean => a.weapon === b.weapon && a.mod === b.mod;

export function kitProblem({ weapon, mod }: Kit): string | undefined {
  if (mod === undefined) return;
  if (!Object.hasOwn(MODS, mod)) return `unknown modifier '${mod}'`;
  if (!MODS[mod].weapons.includes(weapon)) return `${mod} does not fit ${weapon}`;
}

/** Why these switches can't work together once the event's defaults are in place. */
export function problemWith(event: EventId, rules: Changes): string | undefined {
  const mixed = rulesOf({ event, rules });
  const { carrierOnly, crates, hurt, strike } = mixed;
  if (event === 'catch' && (strike !== 'catch' || !hurt)) return 'zCatch needs hits that catch';
  if (event !== 'catch' && strike === 'catch') return 'only zCatch can catch players';
  if (event !== 'fuse' && carrierOnly) return 'only Bomb Tag has a carrier';

  if (crates && crates.most > 0 && !crates.weapons.length) return 'crates need at least one weapon';
  const packed = crates?.weapons.map(kitOf) ?? [];
  for (const kit of [mixed, ...packed, ...(crates?.rare ? [crates.rare] : [])]) {
    const problem = kitProblem(kit);
    if (problem) return problem;
  }
  // The event's default crates can still land solid hits when a mix changes the strike rule.
  const available: Kit[] = [mixed];
  if (rules.crates && crates && crates.most > 0) {
    if (!crates.rare || crates.rare.odds < 1) available.push(...packed);
    if (crates.rare && crates.rare.odds > 0) available.push(crates.rare);
  }
  for (const { weapon, mod } of available) {
    if (mod !== 'freeze') continue;
    if (!hurt) return 'weapons cannot freeze players with hurt off';
    // Only grenade blasts can graze.
    if (strike !== 'throw' && weapon !== 'grenade') return `${weapon} hits are always solid, so they cannot freeze with strike '${strike}'`;
  }
}

/** Teeworlds, then Party, then the mode, the twist and the recipe. */
export const physicsOf = (mix: Mix): Physics => layersOf(mix).reduce((so, { physics }) => (physics ? changed(so, physics) : so), PARTY);

/** Events played two against two. */
export const isTeamEvent = (event: EventId): boolean => rulesOf({ event }).teams;

/** Whether this player may use what they hold. Something out of a crate is anybody's. */
export const hasWeapon = ({ rules, bomb, players }: Pick<Round, 'rules' | 'bomb' | 'players'>, seat: Seat): boolean => !rules.carrierOnly || bomb?.holder === seat || !sameKit(players[seat], rules);

/** Partners don't hurt or hook each other. The ball counts as nobody. */
export const mates = ({ rules }: Pick<Round, 'rules'>, a: Seat, b: Seat): boolean => rules.teams && a !== b && a >> 1 === b >> 1;

/** Whether what `by` does to this player counts. */
export const canHurt = (round: Pick<Round, 'rules'>, by: Seat, victim: Seat): boolean => round.rules.hurt && by !== victim && !mates(round, by, victim);
