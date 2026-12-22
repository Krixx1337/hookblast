import type { CharacterInput, CharacterState, Rect, Vec2 } from '@hookblast/physics';

export type Mode = 'playground' | 'ring' | 'volley' | 'race';
export type Input = CharacterInput & { fire: boolean };
export interface Player extends CharacterState {
  id: number;
  aim: Vec2;
  score: number;
  respawn: number;
  shield: number;
  cooldown: number;
  jumpBuffer?: number;
  coyote?: number;
  reaction?: number;
}

// Coordinates in world pixels (1280 × 720), durations in 60 Hz ticks.
export interface Round {
  mode: Mode;
  seed?: number;
  tick: number;
  remaining: number;
  over: boolean;
  result: string;
  hits: { victim: number; attacker: number; strength: number; tick: number }[];
  groundedTicks: number[];
  still?: { position: Vec2; ticks: number };
  notice?: { text: string; until: number };
  players: Player[];
  platforms: Rect[];
  gates: Vec2[];
  ball?: { position: Vec2; velocity: Vec2; radius: number };
  grenades: { position: Vec2; velocity: Vec2; owner: number; age?: number }[];
  blasts: { position: Vec2; radius: number; age: number }[];
}
