import type { Ink } from './document';

export type PlateCommand =
  | { type: 'place'; sortId: string; slot: number }
  | { type: 'swap'; from: number; to: number }
  | { type: 'rotate'; slot: number }
  | { type: 'return'; slot: number }
  | { type: 'clear' };

/** 一遍滚墨的方案：用色、轨迹起止（版位序号，含端点）、遮条盖住的版位、是否先蘸墨。 */
export type PassPlan = {
  ink: Ink;
  from: number;
  to: number;
  mask: readonly number[];
  reload: boolean;
};

export type PressCommand =
  | { type: 'pressure'; value: number }
  | { type: 'pass'; pass: PassPlan }
  | { type: 'clean' }
  | { type: 'print' }
  | { type: 'verify' };
