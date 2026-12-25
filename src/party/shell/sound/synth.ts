/** Every party sound, computed from maths once at the start. Rubber, bubbles, splashes and small silly voices. */

export const RATE = 44100;
const TAU = Math.PI * 2;

/** What a recipe can use. Filters and noise keep state, so each sound gets its own kit. */
interface Kit {
  noise(): number;
  filter(): (input: number, frequency: number, width: number) => { low: number; band: number };
}

interface Recipe {
  seconds: number;
  make(kit: Kit): (t: number) => number;
}

const fall = (t: number, speed: number): number => (t < 0 ? 0 : Math.exp(-t * speed));
const rise = (t: number, seconds: number): number => Math.max(0, Math.min(1, t / seconds));
const drive = (value: number, amount: number): number => Math.tanh(value * amount);

/** A tone sliding from one pitch to another. Written as a phase, so it never clicks. */
function slide(t: number, from: number, to: number, speed: number): number {
  if (t < 0) return 0;
  return Math.sin(TAU * (to * t + ((from - to) / speed) * (1 - Math.exp(-t * speed))));
}

const tone = (t: number, frequency: number): number => (t < 0 ? 0 : Math.sin(TAU * frequency * t));

/** Small rising blips at uneven moments: water closing over something. */
function bubbles(t: number, count: number, from: number, spread: number): number {
  let sum = 0;
  for (let index = 0; index < count; index += 1) {
    const local = t - from - spread * ((index * 0.618) % 1);
    const pitch = 260 + ((index * 197) % 520);
    if (local > 0 && local < 0.09) sum += slide(local, pitch, pitch * 2.6, 14) * fall(local, 42) * rise(local, 0.004);
  }
  return sum;
}

/** Notes one after another, like a toy marimba. */
function notes(t: number, frequencies: readonly number[], gap: number, decay: number): number {
  return frequencies.reduce((sum, frequency, index) => {
    const local = t - index * gap;
    return sum + (tone(local, frequency) + 0.35 * tone(local, frequency * 4) * fall(local, 40)) * fall(local, decay);
  }, 0);
}

/** Vowels as the two loudest bands of a voice, in Hz. */
const VOWELS = { ee: [380, 2600], ah: [850, 1400], oo: [380, 900], eh: [620, 1900], wa: [700, 1150] } as const;

/** A tiny singing voice: harmonics of a pitch, shaped by a mouth. */
function voice(
  seconds: number, pitch: (share: number) => number, from: keyof typeof VOWELS, to: keyof typeof VOWELS,
  loudness: (t: number) => number = (t) => rise(t, 0.012) * rise(seconds - t, 0.07),
): Recipe {
  return {
    seconds,
    make() {
      let phase = 0;
      return (t) => {
        const share = Math.min(1, t / seconds);
        const base = pitch(share) * (1 + 0.025 * Math.sin(TAU * 11 * t));
        phase += base / RATE;
        const mouth = VOWELS[from].map((band, index) => band + (VOWELS[to][index] - band) * share);
        let sum = 0;
        for (let harmonic = 1; harmonic <= 10; harmonic += 1) {
          const frequency = base * harmonic;
          if (frequency > 7000) break;
          const shape = mouth.reduce((level, band) => level + 1 / (1 + ((frequency - band) / 260) ** 2), 0.07 / harmonic);
          sum += Math.sin(TAU * phase * harmonic) * shape;
        }
        return sum * loudness(t);
      };
    },
  };
}

const plain = (seconds: number, at: (t: number) => number): Recipe => ({ seconds, make: () => at });
const noisy = (seconds: number, make: Recipe['make']): Recipe => ({ seconds, make });

const splash = (seconds: number, depth: number): Recipe => noisy(seconds, ({ noise, filter }) => {
  const spray = filter();
  const body = filter();
  return (t) => {
    const n = noise();
    const low = body(n, 420 * depth, 0.7).low * fall(t, 9 / seconds) * rise(t, 0.012);
    const high = spray(n, 2400 + 2600 * fall(t, 6), 0.9).band * fall(t - 0.03, 6 / seconds) * rise(t, 0.05);
    return drive(1.9 * low + 0.8 * high, 1.5) + 0.65 * slide(t, 190 * depth, 48, 13) * fall(t, 11) + 0.4 * bubbles(t, 14, 0.16, seconds * 0.7);
  };
});

const RECIPES = {
  // Movement
  jump: plain(0.17, (t) => (slide(t, 210, 560, 9) + 0.3 * slide(t, 420, 1120, 9)) * fall(t, 17) * rise(t, 0.004)),
  flip: plain(0.17, (t) => slide(t, 420, 1250, 12) * fall(t, 20) * rise(t, 0.004) + 0.5 * slide(t - 0.05, 700, 1700, 14) * fall(t - 0.05, 30)),
  land: noisy(0.16, ({ noise, filter }) => {
    const squish = filter();
    return (t) => slide(t, 170, 62, 26) * fall(t, 24) + 0.9 * squish(noise(), 700 * fall(t, 14) + 160, 0.6).low * fall(t, 28);
  }),
  // Weapons
  pop: noisy(0.24, ({ noise, filter }) => {
    const air = filter();
    return (t) => drive(slide(t, 520, 92, 34) * fall(t, 16) + 0.7 * air(noise(), 1500, 0.8).band * fall(t, 40), 1.8);
  }),
  cannon: noisy(0.5, ({ noise, filter }) => {
    const air = filter();
    return (t) => drive(1.2 * slide(t, 260, 40, 20) * fall(t, 8) + 1.7 * air(noise(), 2600 * fall(t, 9) + 240, 0.7).low * fall(t, 9), 1.8);
  }),
  boom: noisy(0.7, ({ noise, filter }) => {
    const body = filter();
    return (t) => drive(1.4 * slide(t, 150, 36, 13) * fall(t, 6.5) + 1.8 * body(noise(), 2100 * fall(t, 11) + 130, 0.7).low * fall(t, 8), 1.7)
      + 0.22 * bubbles(t, 7, 0.12, 0.4);
  }),
  splat: noisy(0.34, ({ noise, filter }) => {
    const wet = filter();
    return (t) => (t < 0.012 ? noise() : 0) + 1.5 * wet(noise(), 1500 * fall(t, 8) + 500, 0.55).band * fall(t, 13) + 0.45 * bubbles(t, 8, 0.03, 0.22);
  }),
  // Hook
  zip: noisy(0.13, ({ noise, filter }) => {
    const air = filter();
    return (t) => (0.7 * slide(t, 500, 1900, 10) + 0.8 * air(noise(), 3000, 0.7).band) * fall(t, 24) * rise(t, 0.006);
  }),
  suction: plain(0.13, (t) => drive(slide(t, 1300, 240, 55) * fall(t, 32) + 0.6 * slide(t - 0.028, 300, 900, 40) * fall(t - 0.028, 45), 1.6)),
  squeak: plain(0.22, (t) => drive(slide(t, 820, 1500, 9) * (0.7 + 0.3 * tone(t, 62)) * rise(t, 0.01) * fall(t, 9), 1.5)),
  whistle: plain(0.42, (t) => (slide(t, 520, 1900, 3.2) + 0.15 * slide(t, 1040, 3800, 3.2)) * rise(t, 0.03) * rise(0.42 - t, 0.1)),
  // Hits
  bonk: noisy(0.2, ({ noise }) => (t) => drive(slide(t, 460, 150, 30) * fall(t, 17) + 0.5 * noise() * fall(t, 90), 2)),
  slap: noisy(0.3, ({ noise, filter }) => {
    const skin = filter();
    return (t) => drive(1.3 * slide(t, 330, 70, 24) * fall(t, 13) + 1.8 * skin(noise(), 1900, 0.8).band * fall(t, 30), 2);
  }),
  // A rubbery thump, then pins going everywhere.
  strike: noisy(0.75, ({ noise, filter }) => {
    const wood = filter();
    return (t) => {
      let pins = 0;
      for (let index = 0; index < 9; index += 1) {
        const local = t - 0.06 - 0.36 * ((index * 0.618) % 1);
        pins += tone(local, 820 + ((index * 331) % 900)) * fall(local, 34) * (1 - index * 0.06);
      }
      return drive(1.5 * slide(t, 300, 60, 16) * fall(t, 11) + 0.9 * pins + 0.7 * wood(noise(), 1500, 0.5).band * fall(t - 0.05, 9) * rise(t, 0.05), 1.6)
        * rise(0.75 - t, 0.1);
    };
  }),
  // Voices. Each gummy plays them at its own pitch.
  yelp: voice(0.2, (s) => 520 + 330 * Math.sin(Math.PI * Math.min(1, s * 1.3)), 'ee', 'ah'),
  wail: voice(0.85, (s) => 900 - 520 * s + 30 * Math.sin(s * 44), 'ah', 'oo'),
  giggle: voice(0.42, (s) => 640 + 130 * Math.sin(s * 19) - 90 * s, 'eh', 'ee', (t) => Math.max(0, Math.sin((TAU * t) / 0.14 - 0.5)) * rise(0.42 - t, 0.06)),
  woohoo: voice(0.6, (s) => (s < 0.34 ? 480 + 260 * s : 780 + 240 * Math.sin((s - 0.34) * 4.2)), 'oo', 'oo', (t) => rise(t, 0.02) * (Math.abs(t - 0.2) < 0.02 ? 0.15 : 1) * rise(0.6 - t, 0.12)),
  phew: voice(0.4, (s) => 620 - 260 * s, 'eh', 'oo'),
  quack: plain(0.36, (t) => {
    const local = t % 0.18;
    const pitch = 235 - 130 * local;
    let sum = 0;
    for (let harmonic = 1; harmonic < 14; harmonic += 1) sum += Math.sin(TAU * pitch * harmonic * local) / (1 + ((pitch * harmonic - 1150) / 420) ** 2);
    return drive(sum, 1.4) * rise(local, 0.012) * rise(0.145 - local, 0.05);
  }),
  // The park
  splash: splash(0.95, 1),
  plop: splash(0.4, 1.9),
  crunch: noisy(0.26, ({ noise, filter }) => {
    const shell = filter();
    return (t) => drive(2 * shell(noise() * (fall(t % 0.045, 60) + 0.15), 1700, 0.5).band * fall(t, 13) + 0.8 * slide(t, 240, 80, 20) * fall(t, 20), 1.6);
  }),
  boing: plain(0.42, (t) => drive(Math.sin(TAU * (190 * t + 420 * t * t) + 3.4 * tone(t, 17) * fall(t, 5)) * fall(t, 7), 1.6)),
  gurgle: plain(0.8, (t) => (bubbles(t, 24, 0, 0.7) + 0.35 * slide(t, 60, 130, 2) * rise(t, 0.2)) * rise(0.8 - t, 0.15)),
  whoosh: noisy(0.8, ({ noise, filter }) => {
    const jet = filter();
    return (t) => jet(noise(), 500 + 2600 * rise(t, 0.18) * fall(t - 0.18, 3), 0.55).band * rise(t, 0.06) * fall(t - 0.1, 4) + 0.35 * slide(t, 70, 240, 6) * fall(t, 6);
  }),
  /** Low gravity comes, and goes: a wobbly slide up, or down. */
  floaty: plain(1.2, (t) => (slide(t, 240, 760, 2.2) + 0.5 * slide(t, 362, 1144, 2.2)) * (0.7 + 0.3 * tone(t, 7)) * rise(t, 0.08) * rise(1.2 - t, 0.5)),
  sinking: plain(1.2, (t) => (slide(t, 760, 210, 1.6) + 0.5 * slide(t, 1144, 316, 1.6)) * (0.7 + 0.3 * tone(t, 7)) * rise(t, 0.05) * rise(1.2 - t, 0.4)),
  jingle: plain(0.62, (t) => notes(t, [1568, 1318.5, 1046.5, 1318.5], 0.09, 11)),
  thud: noisy(0.26, ({ noise }) => (t) => drive(slide(t, 200, 58, 24) * fall(t, 16) + 0.3 * noise() * fall(t, 60), 1.8) + 0.3 * notes(t - 0.04, [1046.5], 0, 18)),
  treasure: plain(0.5, (t) => notes(t, [523.25, 659.25, 783.99, 1046.5], 0.055, 10)),
  horn: plain(0.95, (t) => {
    const blast = t < 0.36 ? t : t - 0.42;
    const pitch = t < 0.36 ? 233 : 174.6;
    return drive(tone(blast, pitch) + 0.6 * tone(blast, pitch * 1.26) + 0.5 * tone(blast, pitch * 2), 2.2) * rise(blast, 0.02) * rise((t < 0.36 ? 0.36 : 0.53) - blast, 0.1);
  }),
  // Volley
  bop: plain(0.2, (t) => drive(slide(t, 390, 205, 22) * fall(t, 16) + 0.35 * tone(t, 930) * fall(t, 34), 1.5)),
  smash: noisy(0.36, ({ noise, filter }) => {
    const air = filter();
    return (t) => drive(1.5 * slide(t, 620, 95, 24) * fall(t, 12) + 1.7 * air(noise(), 2700 * fall(t, 6) + 300, 0.7).band * fall(t, 13), 2);
  }),
  referee: plain(0.34, (t) => (tone(t, 2350 + 110 * Math.sign(tone(t, 31))) + 0.4 * tone(t, 2790)) * rise(t, 0.01) * rise(0.34 - t, 0.05)),
  cheer: noisy(1.5, ({ noise, filter }) => {
    const mouths = [filter(), filter(), filter()];
    return (t) => {
      const n = noise();
      const crowd = mouths[0](n, 720 + 60 * tone(t, 3), 0.25).band + 0.8 * mouths[1](n, 1300 + 120 * tone(t, 4.3), 0.2).band + 0.5 * mouths[2](n, 2700, 0.3).band;
      return crowd * (0.75 + 0.25 * tone(t, 7.7)) * rise(t, 0.12) * rise(1.5 - t, 0.9);
    };
  }),
  // The match
  save: plain(0.36, (t) => notes(t, [783.99, 1174.7], 0.08, 11)),
  count: plain(0.2, (t) => (tone(t, 587.33) + 0.4 * tone(t, 2349.3) * fall(t, 40)) * fall(t, 17) * rise(t, 0.003)),
  go: plain(0.55, (t) => drive(tone(t, 880) + 0.7 * tone(t, 1108.7) + 0.6 * tone(t, 1318.5), 1.5) * fall(t, 6) * rise(t, 0.004)),
  wah: voice(0.9, (s) => 294 * 2 ** (-Math.floor(s * 3) / 12), 'wa', 'wa', (t) => Math.abs(Math.sin((Math.PI * t) / 0.3)) * rise(0.9 - t, 0.1)),
  stroke: noisy(0.16, ({ noise, filter }) => {
    const water = filter();
    return (t) => water(noise(), 900 + 1500 * rise(t, 0.08), 0.5).band * fall(t, 20) * rise(t, 0.02) + 0.5 * slide(t, 400, 1000, 14) * fall(t, 26);
  }),
  point: plain(0.42, (t) => notes(t, [783.99, 1046.5, 1568], 0.06, 9)),
  stamp: noisy(0.3, ({ noise }) => (t) => drive(slide(t, 300, 60, 26) * fall(t, 13) + 0.6 * noise() * fall(t, 60), 2) + 0.35 * notes(t - 0.03, [1568, 2093], 0.04, 14)),
  // Menus
  hover: plain(0.06, (t) => slide(t, 620, 880, 30) * fall(t, 60) * rise(t, 0.003)),
  click: plain(0.13, (t) => slide(t, 340, 980, 26) * fall(t, 28) * rise(t, 0.002)),
  back: plain(0.14, (t) => slide(t, 760, 260, 24) * fall(t, 26) * rise(t, 0.002)),
  join: plain(0.42, (t) => notes(t, [523.25, 783.99, 1046.5], 0.07, 10) + 0.6 * slide(t, 240, 700, 12) * fall(t, 14)),
  // Tough floors. New ones go last: the noise in a sound depends on its place in this list.
  // Thick and dry: a low knock with two snaps in it, where foam goes crunch.
  crack: noisy(0.2, ({ noise, filter }) => {
    const crumb = filter();
    return (t) => drive(1.2 * slide(t, 190, 70, 30) * fall(t, 20) + 1.5 * crumb(noise() * (fall(t, 70) + 0.8 * fall(t - 0.05, 80)), 720, 0.6).band, 1.7);
  }),
  rattle: noisy(0.5, ({ noise, filter }) => {
    const pebbles = filter();
    return (t) => pebbles(noise() * fall(t % 0.055, 75), 1150 + 350 * tone(t, 9), 0.4).band * rise(t, 0.06) * rise(0.5 - t, 0.25);
  }),
  // Boomerangs. A throw chops the air, slower as it leaves.
  whirl: noisy(0.55, ({ noise, filter }) => {
    const air = filter();
    return (t) => air(noise(), 700 + 1900 * fall(t, 5), 0.4).band * (0.3 + 0.7 * Math.abs(slide(t, 17, 9, 4))) * rise(t, 0.015) * fall(t, 5) + 0.3 * slide(t, 420, 130, 9) * fall(t, 10);
  }),
  flutter: noisy(0.24, ({ noise, filter }) => {
    const air = filter();
    return (t) => air(noise(), 1500, 0.35).band * Math.abs(tone(t, 13)) * rise(t, 0.03) * rise(0.24 - t, 0.08);
  }),
  // Foam on a wall: hollow and short.
  tock: noisy(0.14, ({ noise }) => (t) => drive(slide(t, 720, 390, 40) * fall(t, 34) + 0.4 * tone(t, 1240) * fall(t, 55) + 0.35 * noise() * fall(t, 130), 1.7)),
  // A smack in the palm with a happy ring after it.
  snatch: noisy(0.3, ({ noise, filter }) => {
    const palm = filter();
    return (t) => drive(1.6 * palm(noise(), 1500, 0.7).band * fall(t, 48) + 0.9 * slide(t, 300, 120, 30) * fall(t, 26), 1.8) + 0.55 * notes(t - 0.02, [1318.5, 1975.5], 0.045, 16);
  }),
  // Two fingers in the mouth, as if for a dog.
  fetch: plain(0.34, (t) => slide(t, 1250, 2050, 13) * rise(t, 0.012) * rise(0.15 - t, 0.04) + slide(t - 0.17, 2150, 1300, 11) * rise(t - 0.17, 0.012) * rise(0.34 - t, 0.06)),
  clang: noisy(0.5, ({ noise }) => (t) => drive([1, 1.52, 2.31, 3.17].reduce((sum, ratio, index) => sum + tone(t, 690 * ratio) * fall(t, 9 + index * 5) / (1 + index * 0.4), 0.8 * noise() * fall(t, 110)), 1.3)),
  // Quick and clean, then it comes apart with a wet pop.
  slice: noisy(0.42, ({ noise, filter }) => {
    const air = filter();
    return (t) => 1.7 * air(noise(), 2200 + 4200 * rise(t, 0.1), 0.35).band * rise(t, 0.02) * fall(t - 0.07, 30)
      + drive(1.2 * slide(t - 0.12, 640, 130, 26) * fall(t - 0.12, 16), 1.6) + 0.4 * bubbles(t, 6, 0.15, 0.2);
  }),
  // A thin stick through the air: up, and gone.
  swish: noisy(0.2, ({ noise, filter }) => {
    const air = filter();
    return (t) => air(noise(), 1500 + 4200 * Math.sin(Math.PI * Math.min(1, t / 0.15)), 0.3).band * rise(t, 0.03) * fall(t - 0.06, 26);
  }),
  // Higher and longer than a clang, with a shine that climbs after it.
  parry: noisy(0.7, ({ noise }) => (t) => drive([1, 1.41, 2.09, 2.83, 3.9].reduce((sum, ratio, index) => sum + tone(t, 1080 * ratio) * fall(t, 6 + index * 4) / (1 + index * 0.35), 1.1 * noise() * fall(t, 120))
    + 0.9 * slide(t, 420, 90, 30) * fall(t, 18), 1.4) + 0.4 * slide(t - 0.05, 1500, 3300, 7) * fall(t - 0.05, 9) * rise(t - 0.05, 0.02)),
  // One turn of a saw blade. Played over and over, faster as it speeds up.
  whirr: noisy(0.22, ({ noise, filter }) => {
    const air = filter();
    return (t) => (air(noise(), 2100, 0.3).band * (0.55 + 0.45 * tone(t, 36)) + 0.5 * drive(tone(t, 185) + 0.6 * tone(t, 372), 2.4)) * rise(t, 0.05) * rise(0.22 - t, 0.09);
  }),
  // Old wood under load: a groan that sticks and slips.
  creak: noisy(0.75, ({ noise, filter }) => {
    const wood = filter();
    let phase = 0;
    return (t) => {
      phase += (26 + 30 * t + 13 * Math.sin(t * 21)) / RATE;
      const stick = (phase % 1) ** 6;
      return drive(3 * wood(stick * 2 - 0.3 + 0.12 * noise(), 620 + 260 * Math.sin(t * 9), 0.16).band, 1.3) * rise(t, 0.05) * rise(0.75 - t, 0.16);
    };
  }),
  // Tree meets floor, and then its splinters do.
  crash: noisy(0.95, ({ noise, filter }) => {
    const body = filter();
    const bits = filter();
    return (t) => {
      let logs = 0;
      for (let index = 0; index < 6; index += 1) {
        const local = t - 0.07 - 0.42 * ((index * 0.618) % 1);
        logs += tone(local, 240 + ((index * 173) % 310)) * fall(local, 26) * (1 - index * 0.09);
      }
      return drive(1.7 * slide(t, 125, 34, 12) * fall(t, 6) + 1.5 * body(noise(), 1300 * fall(t, 8) + 150, 0.7).low * fall(t, 6) + 0.8 * logs
        + 0.8 * bits(noise() * fall(t % 0.06, 55), 1900, 0.5).band * fall(t, 6) * rise(t, 0.04), 1.7) * rise(0.95 - t, 0.15);
    };
  }),
  // Treasure, but this one has plans.
  special: plain(0.75, (t) => notes(t, [392, 523.25, 783.99, 1046.5, 1568], 0.05, 8) + 0.45 * slide(t - 0.22, 500, 1700, 5) * (0.6 + 0.4 * tone(t, 19)) * fall(t - 0.22, 7) * rise(t - 0.22, 0.03)),
  // Water going stiff: small bells running up, and a crackle.
  freeze: noisy(0.5, ({ noise, filter }) => {
    const frost = filter();
    return (t) => 0.8 * notes(t, [1318.5, 1760, 2349.3, 3136], 0.035, 13) + 0.9 * frost(noise() * fall(t % 0.045, 70), 3400, 0.4).band * fall(t, 7) * rise(0.5 - t, 0.1);
  }),
  // A window, but a small one.
  shatter: noisy(0.6, ({ noise, filter }) => {
    const glass = filter();
    return (t) => drive(1.2 * glass(noise(), 3800, 0.5).band * fall(t, 13) + [2093, 2794, 3520, 4186].reduce((sum, pitch, index) => sum + 0.4 * tone(t - index * 0.03, pitch) * fall(t - index * 0.03, 15), 0) + 0.7 * slide(t, 260, 80, 30) * fall(t, 22), 1.4) * rise(0.6 - t, 0.1);
  }),
  // A swim ring landing on a swim ring: a thump, and wet rubber giving a little squeak.
  rubber: plain(0.3, (t) => drive(1.3 * slide(t, 190, 56, 24) * fall(t, 14) + 0.5 * slide(t - 0.035, 640, 1280, 13) * (0.7 + 0.3 * tone(t, 68)) * rise(t - 0.035, 0.01) * fall(t - 0.035, 17), 1.7)),
  // Dry wood or bamboo giving way: two quick cracks and a hollow knock.
  snap: noisy(0.2, ({ noise, filter }) => {
    const grain = filter();
    return (t) => drive(2.2 * grain(noise() * (fall(t, 110) + 0.7 * fall(t - 0.028, 120)), 1500, 0.4).band + 0.9 * slide(t, 460, 170, 40) * fall(t, 26) + 0.3 * tone(t, 940) * fall(t, 60), 1.8);
  }),
  // A lump of ice coming apart. Duller and shorter than `shatter`, which is somebody.
  chink: noisy(0.24, ({ noise, filter }) => {
    const chips = filter();
    return (t) => drive(1.6 * chips(noise() * (fall(t, 60) + 0.5 * fall(t % 0.05, 90)), 2900, 0.5).band * fall(t, 16) + 0.5 * tone(t, 1870) * fall(t, 34) + 0.35 * tone(t, 2710) * fall(t, 48) + 0.8 * slide(t, 300, 110, 30) * fall(t, 28), 1.5);
  }),
  // A small temple bell breaking off: low and round where a clang is bright, a bit out of tune with itself, and soon choked.
  toll: noisy(0.8, ({ noise, filter }) => {
    const strike = filter();
    return (t) => (drive([0.5, 1, 1.19, 1.51, 2.02, 2.74].reduce((sum, ratio, index) => sum + (tone(t, 370 * ratio) + 0.4 * tone(t, 374 * ratio)) * fall(t, 4 + index * 3) / (1 + index * 0.35), 0), 0.8)
      + 1.2 * strike(noise(), 1300, 0.6).band * fall(t, 70)) * rise(0.8 - t, 0.25);
  }),
} satisfies Record<string, Recipe>;

export type Sound = keyof typeof RECIPES;
export const SOUNDS = Object.keys(RECIPES) as Sound[];

/** All sounds come out equally loud, so the mix only depends on the cues. */
export function render(sound: Sound): Float32Array<ArrayBuffer> {
  const { seconds, make } = RECIPES[sound];
  let seed = 0x51a7 + SOUNDS.indexOf(sound) * 6271;
  const at = make({
    noise: () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      return seed / 0x80000000;
    },
    filter() {
      let low = 0;
      let band = 0;
      return (input, frequency, width) => {
        const step = 2 * Math.sin((Math.PI * Math.min(frequency, RATE / 7)) / RATE);
        low += step * band;
        band += step * (input - low - width * band);
        return { low, band };
      };
    },
  });
  const samples = new Float32Array(Math.ceil(seconds * RATE));
  const fade = RATE * 0.012;
  let peak = 0;
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = at(index / RATE) * Math.min(1, (samples.length - 1 - index) / fade);
    peak = Math.max(peak, Math.abs(samples[index]));
  }
  for (let index = 0; index < samples.length; index += 1) samples[index] /= peak;
  return samples;
}
