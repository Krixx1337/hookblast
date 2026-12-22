import type { Difficulty } from '../sim/types';

/** How well a bot plays. Everything a difficulty changes is here: never physics or information. */
export interface Skill {
  /** Ticks before it notices something. */
  reaction: number;
  /** Typical aim error in radians. */
  error: number;
  /** Fastest hand, in radians per second. */
  turn: number;
  /** Ticks between changes of plan. */
  think: number;
  /** Extra ticks between shots, on top of reloading. */
  rest: number;
  /** Ways back to safety it weighs up in an emergency. */
  options: number;
  /** Chance of mashing buttons in an emergency instead of thinking. */
  panic: number;
  /** How often it tries blast jumps, grabs, dodges and other clever things, 0–1. */
  tricks: number;
  /** How far off its guess of a moving target can be, as a share. */
  misjudge: number;
  /** How much it would rather pick on another bot than on a person. */
  mercy: number;
  /** How far off it reads the ball's landing, in pixels. */
  misread: number;
}

export const SKILLS: Readonly<Record<Difficulty, Skill>> = {
  easy: { reaction: 28, error: 0.21, turn: 5.5, think: 85, rest: 150, options: 3, panic: 0.55, tricks: 0.08, misjudge: 1.0, mercy: 0.15, misread: 85 },
  normal: { reaction: 14, error: 0.06, turn: 13, think: 50, rest: 60, options: 12, panic: 0.12, tricks: 0.45, misjudge: 0.4, mercy: 0, misread: 65 },
  hard: { reaction: 8, error: 0.02, turn: 24, think: 32, rest: 36, options: 40, panic: 0.02, tricks: 0.9, misjudge: 0.1, mercy: 0, misread: 45 },
};
