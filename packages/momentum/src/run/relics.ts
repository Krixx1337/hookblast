import type { Relic, RelicId } from '../heist-types';

/** What a relic can do beyond `Mods`. */
export interface RunRelic extends Relic {
  /** Can be owned more than once. */
  readonly stackable?: boolean;
  /** Changes the most hearts the player can have. Gained hearts come filled. */
  readonly hearts?: number;
  /** Has a real downside. */
  readonly cursed?: boolean;
}

/** Numbers in the texts are the numbers in `apply`; keep them together. */
const LIST = [
  // Movement
  {
    id: 'spare-air', name: 'Spare Air', rarity: 'common', stackable: true,
    text: 'One extra air jump.',
    apply: (mods) => { mods.airJumps += 1; },
  },
  {
    id: 'long-line', name: 'Long Line', rarity: 'common',
    text: 'Your hook reaches 50% further.',
    apply: (mods) => { mods.hookRange *= 1.5; },
  },
  {
    id: 'loose-cannon', name: 'Loose Cannon', rarity: 'rare', cursed: true,
    text: 'Weapons throw you twice as hard. Your hook is 40% shorter.',
    apply: (mods) => { mods.recoil *= 2; mods.hookRange *= 0.6; },
  },
  {
    id: 'icarus', name: 'Icarus', rarity: 'legendary', cursed: true, hearts: -1,
    text: 'Three extra air jumps. One heart less.',
    apply: (mods) => { mods.airJumps += 3; },
  },
  // Slams
  {
    id: 'low-gear', name: 'Low Gear', rarity: 'common',
    text: 'You slam at 25% less speed.',
    apply: (mods) => { mods.slamThreshold *= 0.75; },
  },
  {
    id: 'sledgehammer', name: 'Sledgehammer', rarity: 'common',
    text: 'Slams hit twice as hard.',
    apply: (mods) => { mods.slamDamage *= 2; },
  },
  {
    id: 'meteor', name: 'Meteor', rarity: 'rare',
    text: 'Crash into a wall or floor at slam speed to set off a blast.',
    apply: (mods) => { mods.meteor = true; },
  },
  {
    id: 'wrecking-ball', name: 'Wrecking Ball', rarity: 'rare',
    text: 'Slams tear wide holes in breakable walls and never slow down.',
    apply: (mods) => { mods.wreckingBall = true; },
  },
  {
    id: 'battering-ram', name: 'Battering Ram', rarity: 'rare',
    text: 'Enemies, bolts and beams can’t hurt you while you slam.',
    apply: (mods) => { mods.slamShield = true; },
  },
  // Throws
  {
    id: 'dead-aim', name: 'Dead Aim', rarity: 'common',
    text: 'Thrown bodies curve towards the nearest enemy.',
    apply: (mods) => { mods.homingThrows = true; },
  },
  {
    id: 'special-delivery', name: 'Special Delivery', rarity: 'rare',
    text: 'Thrown bodies explode on their first hard hit.',
    apply: (mods) => { mods.explosiveThrows = true; },
  },
  {
    id: 'heavy-hands', name: 'Heavy Hands', rarity: 'rare',
    text: 'You can reel in, hold and throw bruisers.',
    apply: (mods) => { mods.heavyHands = true; },
  },
  // Weapons
  {
    id: 'bigger-boom', name: 'Bigger Boom', rarity: 'common',
    text: 'Blasts are 40% wider.',
    apply: (mods) => { mods.blastRadius *= 1.4; },
  },
  {
    id: 'rubber-rounds', name: 'Rubber Rounds', rarity: 'common', needs: 'grenade',
    text: 'Grenades bounce twice before they blow and hit 50% harder.',
    apply: (mods) => { mods.shellBounces += 2; mods.weaponDamage *= 1.5; },
  },
  {
    id: 'three-pack', name: 'Three-Pack', rarity: 'rare', needs: 'grenade',
    text: 'Every grenade brings two more.',
    apply: (mods) => { mods.extraShells += 2; },
  },
  {
    id: 'cluster-charge', name: 'Cluster Charge', rarity: 'rare', needs: 'grenade',
    text: 'Grenades set off four smaller blasts around them.',
    apply: (mods) => { mods.clusterBlasts += 4; },
  },
  {
    id: 'event-horizon', name: 'Event Horizon', rarity: 'common', needs: 'vortex',
    text: 'Vortexes pull from 60% further.',
    apply: (mods) => { mods.vortexRadius *= 1.6; },
  },
  {
    id: 'hair-trigger', name: 'Hair Trigger', rarity: 'rare', cursed: true,
    text: 'You reload twice as fast. Enemies attack 25% sooner.',
    apply: (mods) => { mods.reloadTime *= 0.5; mods.enemyReaction *= 0.75; },
  },
  {
    id: 'echo', name: 'Echo', rarity: 'legendary',
    text: 'Every shot fires again a moment later.',
    apply: (mods) => { mods.echo = true; },
  },
  // Kills
  {
    id: 'live-wire', name: 'Live Wire', rarity: 'rare', stackable: true,
    text: 'Kills zap two nearby enemies.',
    apply: (mods) => { mods.chainLightning += 2; },
  },
  {
    id: 'volatile', name: 'Volatile', rarity: 'legendary',
    text: 'Everything you kill explodes.',
    apply: (mods) => { mods.volatile = true; },
  },
  {
    id: 'vampire', name: 'Vampire', rarity: 'rare',
    text: 'Every 12 kills in a level heal a heart.',
    apply: (mods) => { mods.killsPerHeart = 12; },
  },
  // Survival
  {
    id: 'thick-skin', name: 'Thick Skin', rarity: 'common', stackable: true, hearts: 1,
    text: 'One more heart, already filled.',
    apply: () => {},
  },
  {
    id: 'slow-burn', name: 'Slow Burn', rarity: 'common',
    text: 'The collapse is 30% slower.',
    apply: (mods) => { mods.collapseSpeed *= 0.7; },
  },
  {
    id: 'cold-nerves', name: 'Cold Nerves', rarity: 'common',
    text: 'Enemies take 50% longer to attack.',
    apply: (mods) => { mods.enemyReaction *= 1.5; },
  },
  {
    id: 'second-wind', name: 'Second Wind', rarity: 'legendary',
    text: 'Once per level, a hit that would end the run leaves you one heart.',
    apply: (mods) => { mods.secondWinds += 1; },
  },
  {
    id: 'glass-cannon', name: 'Glass Cannon', rarity: 'rare', cursed: true, hearts: -1,
    text: 'Weapons hit twice as hard. One heart less.',
    apply: (mods) => { mods.weaponDamage *= 2; },
  },
  // Greed
  {
    id: 'magpie', name: 'Magpie', rarity: 'common',
    text: 'Gems and hearts fly to you from ten tiles away.',
    apply: (mods) => { mods.magnetRange = Math.max(mods.magnetRange, 320); },
  },
  {
    id: 'bounty-board', name: 'Bounty Board', rarity: 'rare', cursed: true,
    text: 'Loot is worth 75% more. Twice as many hunters come for you.',
    apply: (mods) => { mods.loot *= 1.75; mods.hunters *= 2; },
  },
  {
    id: 'blood-money', name: 'Blood Money', rarity: 'rare', cursed: true,
    text: 'Loot is worth double. The collapse is 35% faster.',
    apply: (mods) => { mods.loot *= 2; mods.collapseSpeed *= 1.35; },
  },
] as const satisfies readonly RunRelic[];

/** Every relic id, for checked references inside this package. */
export type KnownRelicId = (typeof LIST)[number]['id'];

export const RELICS: readonly RunRelic[] = LIST;

const BY_ID = new Map(RELICS.map((relic) => [relic.id, relic]));

export function relicById(id: RelicId): RunRelic | undefined {
  return BY_ID.get(id);
}

/** Two relics that do more together. */
export interface Combo {
  readonly name: string;
  readonly text: string;
  readonly relics: readonly [KnownRelicId, KnownRelicId];
}

export const COMBOS: readonly Combo[] = [
  { name: 'Skyfall', text: 'Almost every hard landing is a bomb.', relics: ['low-gear', 'meteor'] },
  { name: 'Dive Bomber', text: 'Climb for free, then drop on them.', relics: ['icarus', 'meteor'] },
  { name: 'Freight Train', text: 'Through the wall, the turret and the beam.', relics: ['wrecking-ball', 'battering-ram'] },
  { name: 'Smart Bombs', text: 'Whatever you throw finds them and blows up.', relics: ['dead-aim', 'special-delivery'] },
  { name: 'Bruiser Bowling', text: 'The biggest thing in the room is your bomb.', relics: ['heavy-hands', 'special-delivery'] },
  { name: 'Carpet Bombing', text: 'Three grenades, each with four more blasts.', relics: ['three-pack', 'cluster-charge'] },
  { name: 'Encore', text: 'Two volleys for every trigger pull.', relics: ['echo', 'three-pack'] },
  { name: 'Frequent Flyer', text: 'Big kicks, twice as often. Why land?', relics: ['loose-cannon', 'hair-trigger'] },
  { name: 'Dominoes', text: 'One kill clears the room.', relics: ['volatile', 'live-wire'] },
  { name: 'Black Hole', text: 'Pull a crowd together, then pop one of them.', relics: ['event-horizon', 'volatile'] },
  { name: 'All You Can Eat', text: 'More hunters, more hearts.', relics: ['bounty-board', 'vampire'] },
  { name: 'Smash and Grab', text: 'Double loot, and walls that don’t slow your exit.', relics: ['blood-money', 'wrecking-ball'] },
];

/** Combos that taking `relic` would complete, for a badge on its card. */
export function combosWith(relic: RelicId, owned: readonly RelicId[]): readonly Combo[] {
  return COMBOS.filter(({ relics: [first, second] }) =>
    (first === relic && owned.includes(second)) || (second === relic && owned.includes(first)));
}
