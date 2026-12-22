import { anchor, deck, type Arena } from './arena';

/**
 * Three decks with jets between and beside them. A jet is a lift, a rescue or a trap, and the one in
 * the middle punches through the floor.
 */
export const geyser: Arena = {
  id: 'geyser',
  name: 'Geyser Grounds',
  event: 'dry',
  water: 672,
  tideAfter: 22,
  build(roll) {
    const high = roll() < 0.5;
    return {
      blocks: [
        ...deck(130, 500, 288), ...deck(496, high ? 540 : 500, 288), ...deck(862, 500, 288),
        ...(high ? deck(544, 260, 192) : [...deck(312, 270, 96), ...deck(872, 270, 96)]),
        anchor(150, 230), anchor(1130, 230), ...(high ? [anchor(380, 130), anchor(900, 130)] : [anchor(640, 130)]),
      ],
      spawns: [{ x: 200, y: 485 }, { x: 560, y: high ? 525 : 485 }, { x: 720, y: high ? 525 : 485 }, { x: 1080, y: 485 }],
      crates: high ? [600, 250, 1030] : [360, 920, 560, 720],
      geysers: [
        { x: 457, y: 672, height: 520 }, { x: 823, y: 672, height: 520 },
        { x: 70, y: 672, height: 440 }, { x: 1210, y: 672, height: 440 },
        { x: 640, y: 672, height: 400, width: 88 },
      ],
    };
  },
};
