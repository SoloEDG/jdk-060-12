import type { Ink } from '../../../shared/document';

/**
 * 墨膜：字粒字面或滚子一区上叠着的墨。
 * 层与层有序，最后落下的在膜顶；一切转移（滚子吸放、压印上纸）都从膜顶先走，
 * 所以先滚黑后滚朱与先朱后黑，在同一格上留下的层序不同，着色也不同。
 */
export type InkLayer = { ink: Ink; amount: number };
export type InkFilm = readonly InkLayer[];
export type InkTally = Record<Ink, number>;

export const inkList: readonly Ink[] = ['carbon', 'cinnabar'];
export const inkName: Record<Ink, string> = { carbon: '松烟', cinnabar: '朱砂' };

const EPSILON = 1e-9;

export const emptyTally = (): InkTally => ({ carbon: 0, cinnabar: 0 });

export function filmTotal(film: InkFilm): number {
  return film.reduce((sum, layer) => sum + layer.amount, 0);
}

export function tallyOfLayers(layers: readonly InkLayer[]): InkTally {
  const tally = emptyTally();
  for (const layer of layers) tally[layer.ink] += layer.amount;
  return tally;
}

export const tallyOfFilm = tallyOfLayers;

/** 新墨落在膜顶；与顶层同色则并入一层。 */
export function deposit(film: InkFilm, ink: Ink, amount: number): InkFilm {
  if (amount <= EPSILON) return film;
  const top = film[film.length - 1];
  if (top && top.ink === ink) return [...film.slice(0, -1), { ink, amount: top.amount + amount }];
  return [...film, { ink, amount }];
}

/** 自膜顶向下取走至多 amount 的墨；taken 按取出先后排列（先取的是顶层）。 */
export function lift(film: InkFilm, amount: number): { taken: readonly InkLayer[]; rest: InkFilm } {
  const taken: InkLayer[] = [];
  const rest = [...film];
  let remain = amount;
  while (remain > EPSILON && rest.length > 0) {
    const top = rest[rest.length - 1];
    const take = Math.min(top.amount, remain);
    remain -= take;
    taken.push({ ink: top.ink, amount: take });
    if (top.amount - take <= EPSILON) rest.pop();
    else rest[rest.length - 1] = { ink: top.ink, amount: top.amount - take };
  }
  return { taken, rest };
}

/** 把从别处取下的墨叠到本膜上：对方膜顶的墨最后落下，停在新的膜顶。 */
export function layDown(film: InkFilm, taken: readonly InkLayer[]): InkFilm {
  let next = film;
  for (let index = taken.length - 1; index >= 0; index--) {
    next = deposit(next, taken[index].ink, taken[index].amount);
  }
  return next;
}

/** 着色判定用的加权份额：越靠膜顶权重越大（每深一层乘以 decay）。 */
export function appearance(film: InkFilm, decay = 0.6): InkTally {
  const shares = emptyTally();
  let weight = 1;
  for (let index = film.length - 1; index >= 0; index--) {
    shares[film[index].ink] += film[index].amount * weight;
    weight *= decay;
  }
  return shares;
}

export type Coloring =
  | { kind: 'blank' }
  | { kind: 'pure'; ink: Ink }
  | { kind: 'mixed'; lead: Ink; shares: InkTally };

/** 颜色机关：按实际着色判定。无墨为空；主色份额达到 pureAt 为纯色，否则为混色。 */
export function classifyShares(shares: InkTally, pureAt = 0.85): Coloring {
  const total = shares.carbon + shares.cinnabar;
  if (total <= EPSILON) return { kind: 'blank' };
  const lead: Ink = shares.carbon >= shares.cinnabar ? 'carbon' : 'cinnabar';
  if (shares[lead] / total >= pureAt) return { kind: 'pure', ink: lead };
  return {
    kind: 'mixed',
    lead,
    shares: { carbon: shares.carbon / total, cinnabar: shares.cinnabar / total },
  };
}

/** 字面看起来的颜色（膜顶优先）。 */
export const classifyFilm = (film: InkFilm): Coloring => classifyShares(appearance(film));

/** 纸上印迹的颜色（按实际转上纸的墨量）。 */
export const classifyTones = (tones: readonly InkLayer[]): Coloring => classifyShares(tallyOfLayers(tones));
