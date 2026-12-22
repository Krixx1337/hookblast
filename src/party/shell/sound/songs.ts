import type { Section, Song } from '../../../momentum/shell/music/songs';

// All in the notation of Heist's music engine. One tune in D major runs through everything:
// lazy by the pool, bouncing in a fight, sambaing over the net, and frantic when a match hangs on it.

const SKA = {
  kick: ['X...x...X...x...', 'X...x...X..xx...'],
  snare: ['....X.......X...', '....X.......X.,,'],
  hat: ['x.x.x.x.x.x.x.x.'],
  openHat: ['..x...x...x...x.'],
};

const HOOK: Section = {
  chords: ['D', 'Bm7', 'G', 'A7'],
  bass: ['R . . R 5 . . 5 8 . . 8 5 . 3 .', 'R . . R 5 . . 5 8 . . 5 3 . . <', 'R . . R 3 . . 3 5 . . 5 6 . 8 .', 'R . . R 3 . . 5 7 . . 7 5 . 3 <'],
  drums: { ...SKA, clap: ['............x...'], shaker: ['x,x,x,x,x,x,x,x,'] },
  comp: ['..X...X...X...X.', '..X...X...X..xX.'],
  arp: ['0 . 1 . 2 . +0 . 2 . 1 . 2 . +1 .'],
  lead: [
    'A4 . D5 . F#5 . . D5 . E5 . F#5 A5 - . .', 'F#5 . . D5 . . B4 . D5 - . . . . . .',
    'B4 . D5 . G5 . . D5 . E5 . G5 B5 - . .', 'A5 . . G5 . . E5 . C#5 - . . A4 . C#5 .',
  ],
};

const LIFT: Section = {
  chords: ['G', 'A', 'F#m7', 'Bm7', 'Em7', 'A7', 'D', 'A7'],
  bass: ['R . R . 5 . R . 8 . R . 5 . R .', 'R . R . 5 . R . 8 . 8 . 5 . 3 <'],
  drums: { ...SKA, kick: ['X...X...X...X...'], ride: ['x...x...x...x...'], shaker: ['x,x,x,x,x,x,x,x,'] },
  comp: ['x--...x-..x-....', 'x--...x-..x-..x.'],
  arp: ['0 . 2 . 1 . 3 . 2 . +0 . 3 . 2 .'],
  lead: [
    'B5 - - . A5 . G5 . D5 - - . . . . .', 'A5 - - . G5 . F#5 . C#5 - - . . . . .',
    'A5 . F#5 . . C#5 . F#5 . A5 . . G5 . F#5 .', 'F#5 - . D5 - . B4 - - . . . . . . .',
    'E5 . G5 . B5 . . G5 . A5 . B5 . . A5 .', 'G5 - . E5 - . C#5 - . . A4 . B4 . C#5 .',
    'D5 . . D5 . . F#5 . A5 - - - . . . .', 'G5 . E5 . C#5 . A4 . . . . . . . . .',
  ],
};

/** The minor side of the tune, for when it gets serious. */
const CHASE: Section = {
  chords: ['Bm7', 'Bm7', 'G', 'A7'],
  bass: ['R R . R R . R . 7 . R . 5 . 7 .', 'R R . R R . 8 . 7 . 5 . 3 . 4 <', 'R R . R R . R . 5 . R . 6 . 5 .', 'R R . R R . R . 7 . 5 . 3 . 2 <'],
  drums: {
    kick: ['X..x..X...x.X...', 'X..x..X...x.X.x.'], snare: ['....X.......X..,'], hat: ['xxxxxxxxxxxxxxxx'],
    tom: ['................', '............xxxx'], clap: ['....x.......x...'],
  },
  comp: ['X..X..X...X..X..'],
  arp: ['0 1 2 1 +0 2 1 2 0 1 2 1 +0 2 +1 2'],
  lead: [
    'B4 . . D5 . . F#5 - . E5 . D5 . . B4 .', '. . . . D5 . E5 . F#5 . E5 . D5 . . .',
    'B4 . . D5 . . G5 - . F#5 . D5 . . B4 .', 'C#5 - . E5 - . G5 - . . E5 . C#5 . A4 .',
  ],
};

/** Dry rounds: a ska band falling down a water slide. */
export const SPLASH_SONG: Song = {
  bpm: 138, swing: 0.12, transpose: 0, form: 'a A B a A c B',
  bass: 'round', chords: 'stab', leads: ['brass', 'square', 'whistle'], arp: 'pluck',
  sections: { a: HOOK, b: LIFT, c: CHASE },
};

const SAMBA = {
  kick: ['X..xX..xX..xX..x'],
  rim: ['x..x..x...x.x...', '..x.x...x..x..x.'],
  shaker: ['xx,xxx,xxx,xxx,x'],
  clap: ['....x.......x...'],
};

/** Volley: same tune, sand between the toes. */
export const BEACH_SONG: Song = {
  bpm: 126, swing: 0.06, transpose: 5, form: 'a A B b~ A B A',
  bass: 'round', chords: 'keys', leads: ['whistle', 'vibes', 'brass'], arp: 'pluck',
  sections: {
    a: {
      ...HOOK, chords: ['D', 'Bm7', 'Em9', 'A13'], drums: SAMBA, comp: ['x..x..x...x.x...', '..x.x...x..x..x.'],
      bass: ['R . . 5 8 . . 5 R . . 5 8 . . 5'],
      lead: [
        'A4 . . D5 . . F#5 . . E5 . D5 . . A4 .', 'B4 - - . D5 . . . F#5 - - . . . . .',
        'G5 . . E5 . . B4 . . D5 . E5 . . G5 .', 'F#5 - - . E5 . . . C#5 - - . . . . .',
      ],
    },
    b: { ...LIFT, drums: { ...SAMBA, ride: ['x.x.x.x.x.x.x.x.'] }, bass: ['R . . 5 8 . . 5 R . . 5 8 . . <'] },
  },
};

/** Menus: the same band an hour earlier, still in the hammock. */
export const POOLSIDE_SONG: Song = {
  bpm: 104, swing: 0.2, transpose: 0, form: 'a A b B a~ A B',
  bass: 'round', chords: 'keys', leads: ['vibes', 'whistle'], arp: 'glass',
  sections: {
    a: {
      chords: ['Dmaj9', 'Bm9', 'Em9', 'A13'],
      bass: ['R . . . . . 5 . 8 . . . 5 . . .', 'R . . . . . 5 . 8 . . . 3 . . <'],
      drums: { kick: ['X.....x.x.......'], rim: ['....x.......x...'], shaker: ['x,x,x,x,x,x,x,x,'], hat: ['..x...x...x...x.'] },
      comp: ['...x..x-....x...', '..x...x-...x....'],
      arp: ['0 . . 2 . . 1 . . 3 . . 2 . . .'],
      lead: [
        'A4 - . D5 - . F#5 - - - . . E5 . D5 .', 'F#5 - - . D5 . B4 - - - . . . . . .',
        'B4 - . D5 - . G5 - - - . . F#5 . E5 .', 'F#5 - - . E5 . C#5 - - - . . . . . .',
      ],
    },
    b: {
      ...LIFT, chords: ['Gmaj7', 'A7', 'F#m7', 'Bm7', 'Em7', 'A7', 'Dmaj7', 'A7'],
      bass: ['R . . . 5 . . . 8 . . . 5 . . .', 'R . . . 5 . . . 8 . . . 3 . . <'],
      drums: { kick: ['X.....x.X.....x.'], snare: ['....,.......x...'], shaker: ['x,x,x,x,x,x,x,x,'], openHat: ['..x...x...x...x.'] },
    },
  },
};

/** Match point: a step up and far too fast. */
export const SHOWDOWN_SONG: Song = {
  ...SPLASH_SONG, bpm: 156, swing: 0.04, transpose: 2, form: 'C A C B A', bass: 'acid', leads: ['square', 'brass'],
};
