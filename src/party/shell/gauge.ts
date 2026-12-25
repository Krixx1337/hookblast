import { FURTHEST } from '../render/camera/plans';

/** A slider with a number, for settings that people know by heart from another game. */
export const GAUGES = {
  /** Teeworlds' own range and steps. */
  mouseSens: { name: 'Mouse sens', min: 1, max: 500, step: 1 },
  mouseDistance: { name: 'Aim distance', min: 100, max: 1000, step: 10 },
  /** In percent, 100 showing 1920 × 1080 of the world or a little more. */
  zoom: { name: 'Follow zoom', min: FURTHEST * 100, max: 160, step: 5 },
} as const;
export type Gauge = keyof typeof GAUGES;

export const clampGauge = (gauge: Gauge, value: number): number => {
  const { min, max } = GAUGES[gauge];
  return Math.round(Math.max(min, Math.min(max, value)));
};

/** Logarithmic like Teeworlds' bar, so low values get as much room as high ones. */
export const shareOf = (gauge: Gauge, value: number): number => {
  const { min, max } = GAUGES[gauge];
  return Math.log(value / min) / Math.log(max / min);
};
export const valueAt = (gauge: Gauge, share: number): number => {
  const { min, max, step } = GAUGES[gauge];
  return clampGauge(gauge, Math.round(min * (max / min) ** Math.max(0, Math.min(1, share)) / step) * step);
};
