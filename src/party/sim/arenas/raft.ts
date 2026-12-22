import { anchor, deck, type Arena } from './arena';

/** One broad breakable deck. Where the shelves float changes from round to round. */
export const raft: Arena = {
  id: 'raft',
  name: 'The Raft',
  event: 'dry',
  water: 672,
  tideAfter: 22,
  build(roll) {
    const shelves = [
      [...deck(215, 345, 144), ...deck(921, 345, 144)],
      deck(520, 330, 240),
      [...deck(300, 370, 144), ...deck(836, 290, 144)],
      [...deck(300, 290, 144), ...deck(836, 370, 144)],
    ][Math.floor(roll() * 4)];
    return {
      blocks: [
        ...deck(136, 510, 1008), ...shelves,
        anchor(70, 330), anchor(370, 150), anchor(640, 120), anchor(910, 150), anchor(1210, 330),
      ],
      spawns: [230, 500, 780, 1050].map(x => ({ x, y: 495 })),
      crates: [290, 460, 640, 820, 990],
    };
  },
};
