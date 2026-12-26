import type { PreyId } from '../bots/temper';
import type { CharacterId } from '../render/style';
import type { ArenaId, Difficulty, EventId, TwistId } from '../sim/types';
import type { MatchMode, MixId, Yard } from './match';

/** `<k jump>` in any text becomes the key or button the player has for it. */

export const EVENTS: Readonly<Record<EventId, { name: string; goal: string }>> = {
  dry: { name: 'Last One Dry', goal: 'Knock everyone in. Stay out.' },
  volley: { name: 'Sky Volley', goal: 'Ball on their floor. First to three.' },
  fuse: { name: 'Bomb Tag', goal: 'Got the bomb? Hit someone! No bomb? Run!' },
  football: { name: 'Hook Football', goal: 'Hook it, hit it, score. First to two.' },
  catch: { name: 'zCatch', goal: 'One clean hit catches. Hold everyone at once.' },
  paint: { name: 'Paint Fight', goal: 'Most paint when time runs out wins.' },
  playground: { name: 'Playground', goal: 'No rules. Go nuts.' },
};

/** Mixed modes by their own name, and what to do in them. */
export const MIXES: Readonly<Record<MixId, { name: string; goal: string }>> = {
  cake: { name: 'Layer Cake', goal: 'Break the floor out from under them. Stay out of the water.' },
  bonk: { name: 'Bonk & Freeze', goal: 'Bonk to freeze. Bonk again to launch.' },
  boomerang: { name: 'Boomerang', goal: 'One hit and you’re out. Tap to slash, hold to throw!' },
  splash: { name: 'Splash Count', goal: 'One good hit is a splash. Most splashes wins!' },
  paint: { name: 'Paint Fight', goal: 'Hits splat in your colour. Most paint wins!' },
  joust: { name: 'Spear Joust', goal: 'Hold to charge your spear and launch rivals into the drink.' },
  ricochet: { name: 'Ricochet', goal: 'Bank your lasers off every wall. Most splashes wins!' },
  moon: { name: 'Moon Bounce', goal: 'Low gravity, big air. Knock everyone in and stay dry.' },
  duos: { name: 'Partner Splash', goal: 'Two against two. Keep your side dry to win as a pair.' },
  mayhem: { name: 'Crate Mayhem', goal: 'Wild weapons nonstop. Rack up the most splashes!' },
  meteor: { name: 'Meteor Shower', goal: 'Dodge falling meteors and shove rivals into the lava.' },
  kicker: { name: 'Recoil Duel', goal: 'Every shot kicks you back. Shoot to fly and blast rivals in!' },
  vortex: { name: 'Vortex Pull', goal: 'Every shot pulls rivals in. Drag them straight over the edge!' },
  blocker: { name: 'Blocker', goal: 'Hook and bonk rivals into the freeze!' },
};

export const YARD_NAMES: Readonly<Record<Yard, string>> = { playground: 'Playground', football: 'Football', volley: 'Volleyball' };

export const MODES: readonly { mode: MatchMode; name: string; line: string }[] = [
  { mode: 'quick', name: 'Quick Play', line: 'A little bit of everything.' },
  { mode: 'dry', name: 'Last One Dry', line: 'Blast, hook, splash.' },
  { mode: 'cake', name: 'Layer Cake', line: 'Shoot the floor. Drop friends.' },
  { mode: 'bonk', name: 'Bonk & Freeze', line: 'Freeze them. Launch them.' },
  { mode: 'boomerang', name: 'Boomerang', line: 'Slash, throw, send it back.' },
  { mode: 'splash', name: 'Splash Count', line: 'One hit, splash. Get even.' },
  { mode: 'joust', name: 'Spear Joust', line: 'Hold, aim, launch them.' },
  { mode: 'ricochet', name: 'Ricochet', line: 'Bank lasers off every wall.' },
  { mode: 'moon', name: 'Moon Bounce', line: 'Float high. Splash hard.' },
  { mode: 'duos', name: 'Partner Splash', line: 'Two on two, last team dry.' },
  { mode: 'mayhem', name: 'Crate Mayhem', line: 'Nonstop crates. Pure chaos.' },
  { mode: 'meteor', name: 'Meteor Shower', line: 'Watch the sky. Stay dry.' },
  { mode: 'kicker', name: 'Recoil Duel', line: 'Shoot to fly. Blast rivals.' },
  { mode: 'vortex', name: 'Vortex Pull', line: 'Pull them close. Drop them.' },
  { mode: 'blocker', name: 'Blocker', line: 'Throw them in the freeze.' },
  { mode: 'volley', name: 'Sky Volley', line: 'Two on two, one beach ball.' },
  { mode: 'fuse', name: 'Bomb Tag', line: 'Pass the bomb or go boom.' },
  { mode: 'football', name: 'Hook Football', line: 'Two on two, two goals.' },
  { mode: 'catch', name: 'zCatch', line: 'One clean hit, you’re caught.' },
  { mode: 'paint', name: 'Paint Fight', line: 'Pop them all over the place.' },
  { mode: 'playground', name: 'Playground', line: 'Learn to fly.' },
];

export const TWISTS: Readonly<Record<TwistId, { name: string; line: string }>> = {
  bounty: { name: 'Bounty', line: 'Splash the crown for a bonus point!' },
  hammers: { name: 'Hammer Time', line: 'All hammers, infinite swings!' },
  crates: { name: 'Crate Rain', line: 'Nonstop weapon drops!' },
  moon: { name: 'Moon Bounce', line: 'Low gravity comes and goes!' },
};

export const ARENAS: Readonly<Record<ArenaId, { name: string; twist: string }>> = {
  raft: { name: 'The Raft', twist: 'The middle breaks' },
  bumper: { name: 'Bumper Pool', twist: 'Everything bounces back' },
  river: { name: 'Lazy River', twist: 'The floor drifts away' },
  geyser: { name: 'Geyser Grounds', twist: 'Bubbles mean: jump, or fly' },
  swing: { name: 'Swing Set', twist: 'Hook the weights. Mind your head' },
  volcano: { name: 'Magma Crater', twist: 'Watch the sky. Dodge the meteors!' },
  icebox: { name: 'The Icebox', twist: 'Cold clouds in the gaps. Stay out of the frost' },
  towers: { name: 'Twin Towers', twist: 'Hook across, or stay home' },
  moonpool: { name: 'Moonlit Lagoon', twist: 'Stepped terraces over deep water' },
  factory: { name: 'Spring Works', twist: 'Belts push you out. Springs launch you back' },
  cake: { name: 'Layer Cake', twist: 'Four floors. None of them last' },
  cupcakes: { name: 'Cupcake Stand', twist: 'Crumbly stacks. Hop before they drop' },
  grove: { name: 'Bamboo Grove', twist: 'Cut the bamboo. Mind what it holds up' },
  pagoda: { name: 'Hanging Pagoda', twist: 'Cut the bell loose. Watch below' },
  court: { name: 'Beach Court', twist: 'New partner every time' },
  atoll: { name: 'Spring Court', twist: 'Floor springs for soaring saves' },
  ratrace: { name: 'Conveyor Box', twist: 'Keep moving. The floor won’t stop' },
  pitch: { name: 'The Pitch', twist: 'Mind the crossbar' },
  pinpitch: { name: 'Bumper Stadium', twist: 'Bank shots, belts, and spring launches' },
  range: { name: 'The Range', twist: 'Long halls. Few places to hide' },
  prism: { name: 'Hall of Mirrors', twist: 'Bank your lasers. Hook the gaps' },
  canvas: { name: 'The Canvas', twist: 'Nothing breaks. Everything stains' },
  gallery: { name: 'The Studio', twist: 'Paint the atrium. Own the pillars' },
  blocker: { name: 'Blossom Block', twist: 'Everything outside the room is freeze' },
  lanterns: { name: 'Lantern Well', twist: 'Get up high. The freeze climbs after you' },
  coldstore: { name: 'Cold Storage', twist: 'The belts carry you into the freeze' },
  playground: { name: 'The Playground', twist: 'The dummy had it coming' },
};

export const DIFFICULTY_NAMES: Readonly<Record<Difficulty, { name: string; line: string }>> = {
  easy: { name: 'Easy', line: 'Paddling pool' },
  normal: { name: 'Normal', line: 'Proper splash' },
  hard: { name: 'Hard', line: 'Shark tank' },
};

export const GUMMIES: Readonly<Record<CharacterId, string>> = {
  cat: 'Always lands on somebody',
  blob: 'Has opinions about floors',
  bunny: 'Hugs hard. Lets go harder',
  candy: 'Sweet, until it matters',
};

export const YOU_WIN = ['Dry as toast!', 'Still standing!', 'Nice and crispy!', 'Not a drop!', 'Look at you go!'];
export const SPLASH_WINS = ['Splash machine!', 'Make it rain!', 'Everybody in the pool!'];
export const PAINT_WINS = ['What a mess!', 'That’ll never wash out!', 'Gallery quality!'];
export const TEAM_WINS = ['High five!', 'Beach bosses!', 'Sand in their eyes!', 'Told you we had it!'];
export const NOBODY_WINS = ['Everybody’s soggy!', 'Group bath!', 'Well, that’s awkward.'];
/** For any bot, and by who it goes after. */
export const TAUNTS: Readonly<Record<PreyId | 'any', readonly string[]>> = {
  any: ['“Too slow!”', '“Did you even try?”', '“You dropped. Oops.”', '“Oh, is it over already?”'],
  leader: ['“Winner? Where? Oh, me!”'],
  near: ['“Come here. Now go away.”', '“I just wanted a hug.”'],
  floor: ['“You were standing on what, exactly?”', '“Floors are overrated.”', '“Mind the gap!”'],
  wobbly: ['“I simply waited.”', '“Patience, dear.”'],
};

export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
