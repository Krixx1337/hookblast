import type { Mods } from '../heist-types';

export const MAX_HEAT = 5;

export interface HeatRule {
  /** Active at this heat and above. */
  readonly heat: number;
  readonly name: string;
  readonly text: string;
  apply?(mods: Mods): void;
  /** Multiplies the price of a heart between levels. */
  readonly healCost?: number;
}

export const HEAT_RULES: readonly HeatRule[] = [
  { heat: 1, name: 'On Edge', text: 'Enemies attack 15% sooner.', apply: (mods) => { mods.enemyReaction *= 0.85; } },
  { heat: 2, name: 'Manhunt', text: '50% more hunters.', apply: (mods) => { mods.hunters *= 1.5; } },
  { heat: 3, name: 'Private Healthcare', text: 'Buying a heart costs double.', healCost: 2 },
  { heat: 4, name: 'Thick Plating', text: 'Enemies take 35% more damage to kill.', apply: (mods) => { mods.enemyHealth *= 1.35; } },
  { heat: 5, name: 'Bad Foundations', text: 'The collapse is 25% faster.', apply: (mods) => { mods.collapseSpeed *= 1.25; } },
];

/** Score multiplier per heat. */
const MULTIPLIERS = [1, 1.25, 1.5, 1.75, 2, 2.5] as const;

export function clampHeat(heat: number): number {
  return Math.max(0, Math.min(MAX_HEAT, Math.floor(heat) || 0));
}

export function activeHeatRules(heat: number): readonly HeatRule[] {
  return HEAT_RULES.filter((rule) => rule.heat <= heat);
}

export function heatMultiplier(heat: number): number {
  return MULTIPLIERS[clampHeat(heat)];
}
