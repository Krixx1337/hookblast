import type { ThemeId } from '@hookblast/momentum';
import type { Drum } from './drums';

/**
 * How songs are written. A bar is 16 steps.
 * - `chords`: one per bar, or two halves with a space between.
 * - `bass`: `R 3 5 7` are tones of the current chord and `8` is the octave; `2 4 6 t` are a second,
 *   fourth, sixth and tritone up; `<` leads into the next root from below. `-` holds, `.` rests.
 * - `drums`: `X` loud, `x` normal, `,` a ghost.
 * - `comp`: when the chords are played, same letters, `-` holds.
 * - `arp`: which chord tone each step plays, lowest first; `+` in front of a tone is an octave up.
 * - `lead`: notes by name.
 * Patterns shorter than the section repeat.
 */
export interface Section {
  readonly chords: readonly string[];
  readonly bass: readonly string[];
  readonly drums: Readonly<Partial<Record<Drum, readonly string[]>>>;
  readonly comp: readonly string[];
  readonly arp?: readonly string[];
  readonly lead: readonly string[];
}

export type BassSound = 'round' | 'acid' | 'reese';
export type ChordSound = 'keys' | 'stab' | 'pad';
export type LeadSound = 'square' | 'whistle' | 'brass' | 'vibes';
export type ArpSound = 'pluck' | 'glass';

export interface Song {
  readonly bpm: number;
  /** How late every second step is, as a share of a step. */
  readonly swing: number;
  readonly transpose: number;
  /**
   * Sections in order. Capitals have the melody from the start; small letters save it for when
   * things get intense. `~` is a breakdown without the heavy drums.
   */
  readonly form: string;
  readonly sections: Readonly<Record<string, Section>>;
  readonly bass: BassSound;
  readonly chords: ChordSound;
  /** The melody changes hands every time the form comes round. */
  readonly leads: readonly LeadSound[];
  readonly arp: ArpSound;
}

// The heist theme in E minor: E G A Bb A G E. Every place has its own version, and the escape
// plays it twice as wide.

const FUNK_BREAK = {
  kick: ['X..x..x...x.....', 'X..x..x...x..x..'],
  snare: ['....X..,.,..X..,', '....X..,.,..X.,,'],
  hat: ['x,x,x,x,x,x,x,x.', 'x,x,x,x,x,x,x.x,'],
  openHat: ['...............x', '.............x..'],
};

const DEPOT: Song = {
  bpm: 112, swing: 0.16, transpose: 0, form: 'a A B a A B b~ A',
  bass: 'round', chords: 'keys', leads: ['square', 'brass', 'whistle'], arp: 'pluck',
  sections: {
    a: {
      chords: ['Em9', 'Em9', 'A13', 'Cmaj7 B7#9'],
      bass: ['R . . R . . 8 . . 7 . 5 . 7 8 .', 'R . . R . . 8 . 5 . 7 . . 5 4 <', 'R . . R . . 8 . . 3 . 5 . 6 7 .', 'R . . R . . 5 . R . . R . 5 7 <'],
      drums: FUNK_BREAK,
      comp: ['...x..x.....x...', '...x..x...x.....'],
      arp: ['0 . 1 2 . 3 . 2 +0 . 3 . 2 . 1 .'],
      lead: [
        'E4 . . G4 . . A4 . Bb4 - A4 . G4 . E4 .', '. . . . D4 . E4 - - . . . . . . .',
        'E4 . . G4 . . A4 . B4 - - . C#5 - B4 .', 'A4 - G4 . . . F#4 . G4 . F#4 . D#4 - - .',
      ],
    },
    b: {
      chords: ['Am9', 'D13', 'Gmaj9', 'Cmaj7', 'F#m7b5', 'B7b9', 'Em9', 'Em9'],
      bass: ['R . . . 5 . 8 . . . 7 . 5 . 3 <', 'R . . R . . 8 . . 7 . 5 . 3 2 <'],
      drums: { ...FUNK_BREAK, shaker: ['x,x,x,x,x,x,x,x,'], openHat: ['..x...x...x...x.'] },
      comp: ['x--...x-....x...', '..x...x...x-....'],
      arp: ['0 . 2 . 1 . 3 . 2 . +0 . 3 . 2 .'],
      lead: [
        '. . C5 - B4 . A4 . E5 - - - D5 . C5 .', 'B4 - - . A4 . F#4 . . . . . A4 . B4 .',
        '. . B4 - A4 . G4 . D5 - - - C5 . B4 .', 'A4 - - . G4 . E4 . . . . . G4 . A4 .',
        '. . A4 - G4 . F#4 . C5 - - - B4 . A4 .', 'B4 - - - D#5 - - - C5 - B4 - A4 - F#4 -',
        'G4 - - . E4 . . . . . B3 . D4 . E4 .', '. . . . . . . . . . . . . . . .',
      ],
    },
  },
};

/** D minor, slow and heavy. The percussion is scrap metal. */
const FOUNDRY: Song = {
  bpm: 104, swing: 0.08, transpose: 0, form: 'a A B A a~ B A b',
  bass: 'acid', chords: 'stab', leads: ['brass', 'square'], arp: 'pluck',
  sections: {
    a: {
      chords: ['Dm7', 'Dm7', 'Bbmaj7', 'A7#9'],
      bass: ['R . R . . R . . 8 . 7 . 5 t 4 .', 'R . R . . R . . 8 . 7 . R . 3 <', 'R . R . . R . . 5 . 8 . . 5 3 <', 'R . R . . R . . 7 . 5 . 3 . 2 <'],
      drums: {
        kick: ['X.x.....X..x....', 'X.x.....X.x..x..'], snare: ['....X.......X...'], clap: ['............x...'],
        clank: ['x..x..x.....x.x.', '..x..x..x...x..x'], hat: ['..x...x...x...x.'], tom: ['................', '..............xx'],
      },
      comp: ['X.....x...x.....', '......x.X.......'],
      arp: ['0 0 +0 0 1 1 +1 1 2 2 +2 2 1 1 +1 1'],
      lead: [
        'D4 - . F4 - . G4 - Ab4 - G4 - F4 - D4 -', '. . . . C4 - D4 - - - . . . . . .',
        'D4 - . F4 - . G4 - A4 - - - C5 - A4 -', 'C#5 - - - A4 - - - G4 - F4 - E4 - . .',
      ],
    },
    b: {
      chords: ['Gm9', 'Gm9', 'Dm7', 'Dm7', 'Ebmaj7', 'Ebmaj7', 'A7b9', 'A7b9'],
      bass: ['R - . R - . R - . . R - 5 - 7 -', 'R - . R - . 8 - . . 7 - 5 - 3 <'],
      drums: {
        kick: ['X..x..x.X..x....'], snare: ['....X.......X..,'], clank: ['x...x...x...x...', 'x...x...x..x..x.'],
        hat: ['x.x.x.x.x.x.x.x.'], openHat: ['..............x.'],
      },
      comp: ['x-----..x---....'],
      arp: ['0 . 1 . 2 . 1 . +0 . 2 . 1 . 2 .'],
      lead: [
        'Bb4 - - - A4 - G4 - D5 - - - - - - .', '. . C5 - Bb4 - A4 - G4 - - - A4 - Bb4 -',
        'A4 - - - F4 - - - D4 - - - - - - .', '. . . . . . . . D4 - F4 - G4 - A4 -',
        'Bb4 - - - A4 - G4 - Eb5 - - - - - - .', '. . D5 - C5 - Bb4 - G4 - - - Bb4 - C5 -',
        'C#5 - - - - - - - Bb4 - - - A4 - G4 -', 'E4 - - - G4 - - - A4 - - - C#5 - - -',
      ],
    },
  },
};

/** F# minor, half time, glass everywhere. */
const CRYO: Song = {
  bpm: 122, swing: 0.1, transpose: 0, form: 'a A b B a~ A B A',
  bass: 'reese', chords: 'pad', leads: ['whistle', 'vibes'], arp: 'glass',
  sections: {
    a: {
      chords: ['F#m9', 'Dmaj9', 'Amaj7', 'E6/9'],
      bass: ['R - - - - . . R . . 5 - - . 7 .', 'R - - - - . . R . . 8 - - . 5 .', 'R - - - - . . R . . 5 - 3 - 2 .', 'R - - - - . . R . . 5 - 6 - 8 <'],
      drums: {
        kick: ['X......x..x.....', 'X......x.....x..'], snare: ['........X.......', '........X......,'],
        hat: ['x.xxx.x.x.x.xxx.', 'x.x.x.xxx.x.x.xx'], rim: ['...x......x..x..'],
      },
      comp: ['x--------------.'],
      arp: ['0 2 1 3 2 +0 3 +1 2 +0 3 2 1 3 2 1', '0 2 1 3 +0 2 +1 3 +0 3 2 3 1 2 0 1'],
      lead: [
        'C#5 - - - - - B4 - A4 - - - G#4 - A4 -', 'F#4 - - - - - - - - - . . A4 - B4 -',
        'C#5 - - - - - E5 - C#5 - - - B4 - A4 -', 'B4 - - - - - - - G#4 - - - E4 - F#4 -',
      ],
    },
    b: {
      chords: ['Bm9', 'C#m7', 'F#m9', 'F#m9', 'Bm9', 'C#m7', 'Dmaj9', 'C#7#9'],
      bass: ['R - . . R . . 8 . . 7 - 5 . 3 <', 'R - . . R . . 8 . . 5 - 7 . 8 <'],
      drums: {
        kick: ['X..x......x.....'], snare: ['....X.......X..,'], hat: ['x.x.x.x.x.x.x.x.'], openHat: ['......x.......x.'],
        shaker: [',x,x,x,x,x,x,x,x'],
      },
      comp: ['x-------x------.'],
      arp: ['+0 3 2 3 +1 3 2 3 +0 3 2 3 +2 3 2 1'],
      lead: [
        'D5 - - - C#5 - B4 - F#5 - - - - - E5 -', 'E5 - - - - - G#4 - B4 - - - C#5 - - -',
        'A4 - - - G#4 - F#4 - C#5 - - - - - - -', '. . . . . . . . F#4 - A4 - B4 - C#5 -',
        'D5 - - - C#5 - B4 - F#5 - - - - - G#5 -', 'G#5 - - - - - E5 - C#5 - - - B4 - - -',
        'A4 - - - C#5 - - - E5 - - - F#5 - - -', 'F5 - - - - - - - E5 - - - C#5 - - -',
      ],
    },
  },
};

const HOUSE = {
  kick: ['X...X...X...X...', 'X...X...X...X..x'], clap: ['....X.......X...'], hat: ['x,xxx,xxx,xxx,xx'], openHat: ['..x...x...x...x.'],
};

/** C minor, four on the floor, an acid line that never sits still. */
const REACTOR: Song = {
  bpm: 128, swing: 0.06, transpose: 0, form: 'a A b B a~ A B B',
  bass: 'acid', chords: 'stab', leads: ['square', 'vibes', 'brass'], arp: 'pluck',
  sections: {
    a: {
      chords: ['Cm7', 'Cm7', 'Abmaj7', 'Bb7 G7#9'],
      bass: ['R R . 8 R . 7 R . R 8 . t 4 3 R', 'R R . 8 R . 7 R . R 8 7 . 5 7 8', 'R R . 8 R . 5 R . R 8 . 5 3 2 R', 'R R . 8 R . 7 R R R . 8 R . 7 <'],
      drums: { ...HOUSE, rim: ['...x..x....x..x.'] },
      comp: ['..x...x...x..x..', '..x...x..x...x..'],
      arp: ['0 1 2 3 +0 3 2 1 0 1 2 3 +1 +0 3 2'],
      lead: [
        'C5 . . Eb5 . . F5 . Gb5 - F5 . Eb5 . C5 .', '. . . . Bb4 . C5 - - . . . Bb4 . C5 .',
        'C5 . . Eb5 . . F5 . G5 - - . Eb5 - C5 .', 'D5 - F5 . . . D5 . B4 - D5 - Ab5 - G5 -',
      ],
    },
    b: {
      chords: ['Fm9', 'Bb9', 'Ebmaj9', 'Abmaj7', 'Dm7b5', 'G7b9', 'Cm9', 'Cm9'],
      bass: ['R . R 8 . R . R 8 . R . 5 . 3 <', 'R . R 8 . R . R 7 . R . 5 . 2 <'],
      drums: { ...HOUSE, shaker: ['x,x,x,x,x,x,x,x,'] },
      comp: ['x-..x-..x-..x...', 'x-..x-....x-....'],
      arp: ['0 . 2 1 . 3 2 . +0 . 3 2 . 3 1 .'],
      lead: [
        '. . Ab5 - G5 . F5 . C5 - - - Eb5 . F5 .', 'D5 - - - - . Bb4 . . . . . D5 . Eb5 .',
        '. . G5 - F5 . Eb5 . Bb4 - - - D5 . Eb5 .', 'C5 - - - - . Ab4 . . . . . C5 . D5 .',
        '. . F5 - Eb5 . D5 . Ab4 - - - C5 . D5 .', 'B4 - - - D5 - - - F5 - - - Ab5 - - -',
        'G5 - - - - - Eb5 - C5 - - - - - . .', '. . . . G4 . Bb4 . C5 . Eb5 . F5 . Gb5 .',
      ],
    },
  },
};

const BIG_BEAT = {
  kick: ['X..x..x...x..x..', 'X..x..x.x....x..'], snare: ['....X..,....X...', '....X..,.,..X..,'], hat: ['x.x.x.x.x.x.x.x.'],
  openHat: ['..x.....x.....x.'],
};

/** G minor, all sunshine and falling masonry. */
const RUSH: Song = {
  bpm: 140, swing: 0.05, transpose: 0, form: 'A B A C a~ B C C',
  bass: 'reese', chords: 'stab', leads: ['square', 'brass', 'vibes'], arp: 'pluck',
  sections: {
    a: {
      chords: ['Gm9', 'Ebmaj7', 'Bbadd9', 'F'],
      bass: ['R . R . . R . 8 . R . . 5 . 7 .', 'R . R . . R . 8 . R . . 5 . 3 <'],
      drums: BIG_BEAT, comp: ['x..x..x...x..x..', 'x..x..x.....x...'],
      arp: ['0 1 2 +0 1 2 +0 +1 2 +0 +1 +2 +1 +0 2 1'],
      lead: [
        'D5 - . D5 . . F5 - . D5 . C5 . Bb4 . .', 'G4 - . Bb4 . . C5 - . D5 . Bb4 . . . .',
        'D5 - . D5 . . F5 - . G5 . F5 . D5 . .', 'C5 - - - - . A4 - C5 - D5 - F5 - . .',
      ],
    },
    b: {
      chords: ['Cm9', 'F9', 'Bbmaj7', 'Ebmaj7', 'Am7b5', 'D7b9', 'Gm9', 'D7#9'],
      bass: ['R . 8 . R . 8 . R . 8 . 5 . 3 <'],
      drums: { ...BIG_BEAT, clap: ['....X.......X...'] }, comp: ['x---..x-..x-....'],
      arp: ['+0 . 2 +1 . 2 +0 . +2 . +0 +1 . +0 2 .'],
      lead: [
        'Eb5 - - - D5 - C5 - G5 - - - F5 - Eb5 -', 'D5 - C5 - A4 - - - . . . . C5 - D5 -',
        'D5 - - - C5 - Bb4 - F5 - - - Eb5 - D5 -', 'C5 - Bb4 - G4 - - - . . . . Bb4 - C5 -',
        'C5 - - - Bb4 - A4 - Eb5 - - - D5 - C5 -', 'F#5 - - - - - - - Eb5 - D5 - C5 - A4 -',
        'Bb4 - - - G4 - - - D5 - - - G5 - - -', 'F#5 - - - A5 - - - . . . . . . . .',
      ],
    },
    c: {
      chords: ['Ebmaj7', 'F', 'Gm9', 'Bb'],
      bass: ['R . R . R . 8 . R . R . R . 8 7', 'R . R . R . 8 . R . R . 5 . 7 <'],
      drums: { ...BIG_BEAT, kick: ['X...X...X...X...'], ride: ['x.x.x.x.x.x.x.x.'] }, comp: ['X--x--x-x--x--x-'],
      arp: ['0 1 2 +0 1 2 +0 +1 2 +0 +1 +2 +1 +0 2 1'],
      lead: [
        'G5 - - . G5 - F5 . G5 - - - Bb5 - - -', 'A5 - - . F5 - C5 . F5 - - - - - . .',
        'D5 - - . D5 - F5 . G5 - - - F5 - D5 -', 'F5 - - . D5 - Bb4 . D5 - - - - - . .',
      ],
    },
  },
};

const LOUNGE = {
  kick: ['X.....x.X.....x.'], rim: ['x..x..x...x..x..', '..x...x..x..x...'], shaker: ['x,x,x,x,x,x,x,x,'], hat: ['....x.......x...'],
};

/** Hold music for a demolition company. */
const TRAINING: Song = {
  bpm: 102, swing: 0.3, transpose: 0, form: 'A B a A B b',
  bass: 'round', chords: 'keys', leads: ['whistle', 'vibes'], arp: 'pluck',
  sections: {
    a: {
      chords: ['A6/9', 'F#m7', 'Bm7', 'E9'],
      bass: ['R . . . 5 . . . R . . . 3 . 5 .', 'R . . . 5 . . . 8 . . . 5 . 3 <'],
      drums: { ...LOUNGE, snare: ['....x.......x..,'] }, comp: ['..x...x...x...x.', '..x...x.x.....x.'],
      arp: ['0 . . 2 . . 1 . . 3 . . 2 . . .'],
      lead: [
        'C#5 . E5 . F#5 - E5 . C#5 . . . A4 . B4 .', 'C#5 - - . A4 . . . . . . . . . . .',
        'D5 . F#5 . A5 - F#5 . D5 . . . B4 . C#5 .', 'D5 - - . B4 . . . G#4 . A4 . B4 . . .',
      ],
    },
    b: {
      chords: ['Dmaj7', 'C#m7', 'Bm7 E9', 'A6/9'],
      bass: ['R . . . 5 . . . 8 . . . 5 . 3 <'],
      drums: { ...LOUNGE, snare: ['....x..,....x..,'] }, comp: ['x--...x--...x...'],
      arp: ['0 . 1 . 2 . 3 . 2 . 1 . 2 . 3 .'],
      lead: [
        'F#5 - - . E5 . D5 . F#5 - - . A5 - . .', 'E5 - - . D5 . C#5 . E5 - - . G#5 - . .',
        'D5 . C#5 . B4 . D5 . C#5 . B4 . G#4 . B4 .', 'A4 - - - . . . . . . E5 . A5 . . .',
      ],
    },
  },
};

/** The theme, after hours. */
const MENU: Song = {
  bpm: 92, swing: 0.32, transpose: 0, form: 'a A B a A B',
  bass: 'round', chords: 'keys', leads: ['vibes', 'whistle'], arp: 'glass',
  sections: {
    a: {
      chords: ['Em9', 'C9', 'F#m7b5', 'B7b9'],
      bass: ['R . . . 3 . . . 5 . . . 7 . 5 .', 'R . . . 5 . . . 8 . . . 7 . 5 <', 'R . . . 3 . . . t . . . 7 . 8 <', 'R . . . 3 . . . 5 . . . 7 . 2 <'],
      drums: { kick: ['X.........x.....'], snare: ['............x...', '....,.......x.,.'], hat: ['x...x.,.x...x.,.'], rim: ['....x...........'] },
      comp: ['..x-...x-.......', '......x-..x-....'],
      arp: ['. . 0 . . 1 . . 2 . . 3 . . +0 .'],
      lead: [
        'E4 . . G4 . . A4 . Bb4 - A4 . G4 . E4 .', '. . . . D4 . E4 - - - . . . . . .',
        'E4 . . G4 . . A4 . C5 - - . B4 - A4 .', 'B4 - - . F#4 . G4 . A4 . F#4 . D#4 - - .',
      ],
    },
    b: {
      chords: ['Am9', 'D9', 'Gmaj9', 'Cmaj7', 'F#m7b5', 'B7b9', 'Em9', 'B7#9'],
      bass: ['R . . . 3 . . . 5 . . . 3 . 2 <', 'R . . . 5 . . . 8 . . . 5 . 3 <'],
      drums: { kick: ['X.....x...x.....'], snare: ['....,.......x..,'], ride: ['x...x..xx...x..x'], rim: ['....x.......x...'] },
      comp: ['x---....x-......', '..x---....x-....'],
      arp: ['. . 0 . 2 . 1 . 3 . 2 . +0 . 3 .'],
      lead: [
        '. . C5 - B4 . A4 . E5 - - - D5 . C5 .', 'B4 - - . A4 . F#4 . . . . . . . . .',
        '. . B4 - A4 . G4 . D5 - - - C5 . B4 .', 'A4 - - . G4 . E4 . . . . . . . . .',
        '. . A4 - G4 . F#4 . C5 - - - B4 . A4 .', 'D#5 - - - C5 - B4 - A4 - F#4 - D#4 - - .',
        'E4 - - - - - - . . . . . . . . .', '. . . . . . . . . . . . . . . .',
      ],
    },
  },
};

/** Payday. A bossa for someone else's money. */
const DRAFT: Song = {
  bpm: 126, swing: 0.04, transpose: 0, form: 'A B A B b',
  bass: 'round', chords: 'keys', leads: ['vibes', 'whistle'], arp: 'pluck',
  sections: {
    a: {
      chords: ['Am9', 'D9', 'Gmaj9', 'E7b9'],
      bass: ['R - - . . . 5 - R - - . . . 5 -'], drums: LOUNGE, comp: ['x-.x-..x-.x-..x.', '..x-.x-...x-.x-.'],
      arp: ['0 . 2 . . 1 . 3 . . 2 . 1 . . .'],
      lead: [
        'E5 - . C5 - . B4 - C5 - . A4 - . . .', 'F#4 - . A4 - . C5 - E5 - - - D5 - . .',
        'D5 - . B4 - . A4 - B4 - . G4 - . . .', 'F4 - . G#4 - . B4 - D5 - - - C5 - B4 -',
      ],
    },
    b: {
      chords: ['Dm9', 'G13', 'Cmaj9', 'Fmaj7', 'Bm7b5', 'E7b9', 'Am9', 'Am9'],
      bass: ['R - - . . . 5 - 8 - - . . . 5 <'], drums: { ...LOUNGE, openHat: ['......x.......x.'] }, comp: ['x---..x-..x---..'],
      arp: ['0 . 1 . 2 . 3 . +0 . 3 . 2 . 1 .'],
      lead: [
        'F5 - - . E5 - D5 - A5 - - - - - G5 -', 'E5 - - . D5 - B4 - . . . . D5 - E5 -',
        'E5 - - . D5 - C5 - G5 - - - - - F5 -', 'E5 - - . C5 - A4 - . . . . C5 - D5 -',
        'D5 - - . C5 - B4 - F5 - - - - - E5 -', 'D5 - - - B4 - - - G#4 - - - B4 - - -',
        'C5 - - . B4 - A4 - - - - - . . . .', '. . . . E4 . A4 . C5 . B4 . A4 . . .',
      ],
    },
  },
};

/** E phrygian. Something very large is walking towards you. */
const WARDEN: Song = {
  bpm: 150, swing: 0, transpose: 0, form: 'a A B A a~ A B b',
  bass: 'reese', chords: 'stab', leads: ['brass', 'square'], arp: 'pluck',
  sections: {
    a: {
      chords: ['E5', 'F', 'E5', 'Dm'],
      bass: ['R R . R R . R R . R R . 8 . 7 .', 'R R . R R . R R . R R . 5 . 3 <', 'R R . R R . R R . R R . t . 5 .', 'R R . R R . R R . R . 5 . 3 2 <'],
      drums: {
        kick: ['X..X..X.X..X..X.', 'X..X..X.X...X.X.'], snare: ['....X.......X...'], tom: ['................', '..........x.xx.x'],
        hat: ['x.x.x.x.x.x.x.x.'], clank: ['X.......x.......'],
      },
      comp: ['X..X..X.........', 'X..X..X...x.x...'],
      arp: ['0 +0 0 +0 1 +1 1 +1 2 +2 2 +2 1 +1 1 +1'],
      lead: [
        'E4 . E4 . F4 - . . E4 . E4 . Bb4 - A4 -', 'F4 - - - - - - - . . A4 - G4 - F4 -',
        'E4 . E4 . F4 - . . E4 . E4 . B4 - C5 -', 'D5 - - - C5 - - - A4 - - - F4 - - -',
      ],
    },
    b: {
      chords: ['Am', 'Am', 'F', 'F', 'Dm', 'Dm', 'B7#9', 'B7#9'],
      bass: ['R . R R . R R . R . R R . R 5 7', 'R . R R . R R . 8 . 8 8 . 7 5 3'],
      drums: { kick: ['X...X...X...X...'], snare: ['....X.......X.,,'], ride: ['x.x.x.x.x.x.x.x.'], openHat: ['..x...x...x...x.'] },
      comp: ['X---..x---..x---'],
      arp: ['0 1 2 +0 +1 +0 2 1 0 1 2 +0 +1 +2 +1 +0'],
      lead: [
        'A4 - - - C5 - - - E5 - - - - - D5 -', 'C5 - - - B4 - C5 - A4 - - - - - - -',
        'A4 - - - C5 - - - F5 - - - - - E5 -', 'D5 - - - C5 - A4 - F4 - - - - - - -',
        'D5 - - - F5 - - - A5 - - - - - G5 -', 'F5 - - - E5 - F5 - D5 - - - - - - -',
        'D#5 - - - - - - - F#5 - - - - - - -', 'A5 - - - - - - - G5 - F#5 - D#5 - B4 -',
      ],
    },
  },
};

const TWO_STEP = {
  kick: ['X.........x.....', 'X.........x..x..'], snare: ['....X..,.,..X...', '....X..,.,..X..,'], hat: ['x.x.x.x.x.x.x.x.'],
  shaker: [',x,x,x,x,x,x,x,x'],
};

/** The theme at a dead run, over drum and bass. */
const ESCAPE: Song = {
  bpm: 172, swing: 0, transpose: 0, form: 'A B A C B a~ B C',
  bass: 'reese', chords: 'stab', leads: ['square', 'brass'], arp: 'pluck',
  sections: {
    a: {
      chords: ['Em9', 'Em9', 'Cmaj9', 'Cmaj9', 'Am9', 'Am9', 'D9', 'B7#9'],
      bass: ['R - - - - . R . . R - - 5 - 7 -', 'R - - - - . R . . R - - 8 - 7 5'],
      drums: TWO_STEP, comp: ['x..x..x.........', '......x..x..x...'],
      arp: ['0 1 2 3 +0 3 2 1 0 1 2 3 +1 +0 3 2'],
      lead: [
        'E4 - - . G4 - - . A4 - . . Bb4 - A4 .', 'G4 - . . E4 - - - - - . . D4 - E4 -',
        'E4 - - . G4 - - . A4 - . . B4 - - -', 'D5 - - . B4 - - - - - - - . . . .',
        'C5 - - . B4 - - . A4 - . . E5 - - -', 'D5 - . . C5 - - - B4 - - - A4 - - -',
        'F#4 - - . A4 - - . D5 - . . C5 - - .', 'B4 - - - - - - - D#5 - - - F#5 - - -',
      ],
    },
    b: {
      chords: ['Cmaj7', 'D', 'Em9', 'G', 'Cmaj7', 'D', 'B7', 'B7'],
      bass: ['R - - - R - . 8 . . R - 5 - 8 -', 'R - - - R - . 8 . . R - 7 - 5 <'],
      drums: { ...TWO_STEP, ride: ['x...x...x...x...'], openHat: ['..x...x...x...x.'] }, comp: ['X-----..X-----..'],
      arp: ['0 2 1 +0 2 +1 +0 +2 +1 +0 2 +0 1 2 0 1'],
      lead: [
        'E5 - - - - - - - D5 - - - B4 - - -', 'D5 - - - - - A4 - A4 - - - B4 - - -',
        'G5 - - - - - F#5 - E5 - - - D5 - - -', 'B4 - - - - - - - - - . . D5 - E5 -',
        'E5 - - - - - - - G5 - - - F#5 - E5 -', 'F#5 - - - - - - - A5 - - - F#5 - D5 -',
        'D#5 - - - - - - - F#5 - - - - - - -', 'B5 - - - - - - - - - - - . . . .',
      ],
    },
    c: {
      chords: ['Em9', 'G', 'A', 'C', 'Em9', 'G', 'Cmaj7', 'B7#9'],
      bass: ['R R . R . R . R 8 . R . 7 . 5 .', 'R R . R . R . R 8 . 7 . 5 . 3 <'],
      drums: { ...TWO_STEP, kick: ['X..x......x..x..'], clap: ['....x.......x...'] }, comp: ['x.x...x.x...x...'],
      arp: ['+0 0 +1 1 +2 2 +1 1 +0 0 +1 1 +2 2 +0 0'],
      lead: [
        'E5 . E5 . G5 . E5 . Bb5 - A5 - G5 - E5 -', 'D5 . D5 . G5 . D5 . B4 - - - D5 - - -',
        'E5 . E5 . A5 . E5 . C#5 - - - E5 - A5 -', 'G5 - - - E5 - - - C5 - - - E5 - G5 -',
        'E5 . E5 . G5 . E5 . Bb5 - A5 - G5 - E5 -', 'D5 . D5 . G5 . B5 . A5 - G5 - D5 - - -',
        'E5 - - - G5 - - - B5 - - - A5 - G5 -', 'F#5 - - - D#5 - - - A5 - - - F#5 - - -',
      ],
    },
  },
};

export const SONGS = {
  menu: MENU, training: TRAINING, depot: DEPOT, foundry: FOUNDRY, cryo: CRYO, reactor: REACTOR, warden: WARDEN, rush: RUSH, draft: DRAFT,
} as const satisfies Record<string, Song>;

/** Same key as the theme it breaks out of, played by its instruments. */
const ESCAPES: Readonly<Record<ThemeId, Partial<Song>>> = {
  depot: {},
  foundry: { transpose: -2, chords: 'stab', leads: ['brass', 'square'], form: 'A C B A a~ C B B' },
  cryo: { transpose: 2, leads: ['vibes', 'square'], arp: 'glass', form: 'A B C B a~ B A C' },
  reactor: { transpose: -4, bass: 'acid', leads: ['square', 'vibes'], form: 'C A B C a~ B A B' },
  warden: { transpose: 0, leads: ['brass'], form: 'C B C B' },
  rush: { transpose: 3 },
  training: { transpose: 5, leads: ['whistle', 'square'], bpm: 164 },
};

export function escapeSong(theme: ThemeId): Song {
  return { ...ESCAPE, ...ESCAPES[theme] };
}
