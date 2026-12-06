export const slotCount = 4;
export type Turn = 0 | 1 | 2 | 3;
export type Sort = { id: string; glyph: string };
export type Placement = { sortId: string; turn: Turn };
export type Plate = readonly (Placement | null)[];
export type Ink = 'carbon' | 'cinnabar';
export type Tone = { ink: Ink; amount: number };
export type Mark = { glyph: string; turn: Turn; sortId: string; sourceSlot: number; tones: readonly Tone[] };
export type Impression = {
  marks: readonly (Mark | null)[];
  pressure: number;
  grade: 'faint' | 'clear' | 'spread';
};
export type Chapter = {
  id: string; title: string; place: string; hint: string; symbols: readonly string[];
  answer: string; unlocked: string;
};
export type Milestone = { chapterId: string; sheet: Impression };
