import { asTurn } from '../../../shared/turn';
import type { Impression, Mark, Plate, Sort, Tone } from '../../../shared/document';
import { classifyPressure } from '../lib/contact';
import { emptyTally, filmTotal, inkList, lift, tallyOfLayers, type InkFilm, type InkTally } from './film';
import { pressRate, visibleInk } from './inking';

/**
 * 拉杆压印：每个字粒把字面墨膜的一部分转给纸，其余留在字面上供下一张纸。
 * 纸上看不到全局"选中墨色"，每格的颜色只由实际转上纸的墨决定；
 * 字面墨太薄的格在纸上留白。
 */
export function pullImpression(
  plate: Plate,
  sorts: readonly Sort[],
  films: Readonly<Record<string, InkFilm>>,
  pressure: number,
): { sheet: Impression; films: Readonly<Record<string, InkFilm>>; pressed: InkTally } {
  let nextFilms = films;
  const pressed = emptyTally();
  const marks = Array.from(plate).reverse().map((placement, index): Mark | null => {
    if (!placement) return null;
    const sort = sorts.find(item => item.id === placement.sortId);
    if (!sort) return null;
    const face = nextFilms[sort.id] ?? [];
    const moved = lift(face, pressRate * filmTotal(face));
    nextFilms = { ...nextFilms, [sort.id]: moved.rest };
    const tally = tallyOfLayers(moved.taken);
    const tones: Tone[] = inkList.flatMap(ink => tally[ink] > 0 ? [{ ink, amount: tally[ink] }] : []);
    for (const tone of tones) pressed[tone.ink] += tone.amount;
    if (tally.carbon + tally.cinnabar < visibleInk) return null;
    return {
      glyph: sort.glyph,
      sortId: sort.id,
      turn: asTurn(-placement.turn),
      sourceSlot: plate.length - index - 1,
      tones,
    };
  });
  return {
    sheet: { marks, pressure, grade: classifyPressure(pressure) },
    films: nextFilms,
    pressed,
  };
}
