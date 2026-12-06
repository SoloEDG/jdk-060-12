import type { PassPlan } from '../../../shared/commands';
import type { Impression, Ink, Plate } from '../../../shared/document';
import {
  deposit, emptyTally, filmTotal, inkList, layDown, lift, tallyOfFilm,
  type InkFilm, type InkTally,
} from './film';

/** 滚子圆周分区数：在一区吸起的旧墨，要再滚过这么多个版位才重新接触字面。 */
export const rollerZones = 3;
/** 蘸一次墨，滚子每一区得到的墨量。 */
export const loadPerZone = 1.2;
/** 接触时，滚子这一区的墨膜放给字面的比例。 */
export const depositRate = 0.45;
/** 接触时，字面墨膜被滚子吸走的比例。 */
export const pickupRate = 0.3;
/** 压印时，字面墨转给纸的比例。 */
export const pressRate = 0.6;
/** 转上纸的墨低于此量，留不下可读的字。 */
export const visibleInk = 0.05;

export type Roller = { zones: readonly InkFilm[]; contact: number };
export const freshRoller = (): Roller => ({
  zones: Array.from({ length: rollerZones }, () => []),
  contact: 0,
});

/**
 * 墨账。只记三笔跨部件的流：墨台供出、洗去、压上纸；
 * 各部件现存（滚子 / 字面 / 当前纸面）随时实盘点算。
 * 守恒式：墨台供出 = 滚子残存 + 字面残存 + 纸上累计 + 洗去。
 */
export type Ledger = { loaded: InkTally; waste: InkTally; pressed: InkTally };
export const freshLedger = (): Ledger => ({ loaded: emptyTally(), waste: emptyTally(), pressed: emptyTally() });

export type ContactTrace = {
  slot: number;
  zone: number;
  masked: boolean;
  empty: boolean;
  picked: InkTally;
  dropped: InkTally;
};

export type PassTrace = {
  ink: Ink;
  reload: boolean;
  from: number;
  to: number;
  contacts: readonly ContactTrace[];
};

/** 全局墨状态：字粒墨膜按字粒编号挂账，拆版回箱也不清。 */
export type InkState = {
  films: Readonly<Record<string, InkFilm>>;
  roller: Roller;
  ledger: Ledger;
};

export const freshInkState = (): InkState => ({ films: {}, roller: freshRoller(), ledger: freshLedger() });

/**
 * 滚墨一遍。轨迹自 plan.from 滚到 plan.to（自左向右）：
 * - 遮条盖住的版位与空格不发生接触，但滚子照样向前转；
 * - 每次接触先吸（字面旧墨上滚子）后放（滚子墨落回字面）；
 * - 蘸墨时新墨压在滚子残墨之上，不清洗就换色，残墨会在后段逐渐泛出；
 * - 抬起滚子不搬动任何墨：已上字面的墨留在字面，不往滚子上回算。
 */
export function inkPass(state: InkState, plate: Plate, plan: PassPlan): { next: InkState; trace: PassTrace } {
  const zones = [...state.roller.zones];
  const ledger: Ledger = {
    loaded: { ...state.ledger.loaded },
    waste: { ...state.ledger.waste },
    pressed: { ...state.ledger.pressed },
  };
  if (plan.reload) {
    for (let zone = 0; zone < zones.length; zone++) zones[zone] = deposit(zones[zone], plan.ink, loadPerZone);
    ledger.loaded[plan.ink] += loadPerZone * zones.length;
  }
  let films = state.films;
  let contact = state.roller.contact;
  const contacts: ContactTrace[] = [];
  for (let slot = plan.from; slot <= plan.to; slot++) {
    const zone = contact;
    const placement = plate[slot];
    const masked = plan.mask.includes(slot);
    if (masked || !placement) {
      contacts.push({ slot, zone, masked, empty: !placement, picked: emptyTally(), dropped: emptyTally() });
    } else {
      const sortId = placement.sortId;
      const face = films[sortId] ?? [];
      const pick = lift(face, pickupRate * filmTotal(face));
      zones[zone] = layDown(zones[zone], pick.taken);
      const drop = lift(zones[zone], depositRate * filmTotal(zones[zone]));
      zones[zone] = drop.rest;
      films = { ...films, [sortId]: layDown(pick.rest, drop.taken) };
      contacts.push({
        slot, zone, masked: false, empty: false,
        picked: tallyOfFilm(pick.taken), dropped: tallyOfFilm(drop.taken),
      });
    }
    contact = (contact + 1) % zones.length;
  }
  return {
    next: { films, roller: { zones, contact }, ledger },
    trace: { ink: plan.ink, reload: plan.reload, from: plan.from, to: plan.to, contacts },
  };
}

/** 停顿清洗：滚子上的墨全部计入洗去，不再供给后方版位。 */
export function cleanRoller(state: InkState): InkState {
  const waste = { ...state.ledger.waste };
  for (const zone of state.roller.zones) {
    const tally = tallyOfFilm(zone);
    for (const ink of inkList) waste[ink] += tally[ink];
  }
  return {
    ...state,
    roller: { zones: state.roller.zones.map(() => []), contact: state.roller.contact },
    ledger: { ...state.ledger, waste },
  };
}

export function rollerTally(roller: Roller): InkTally {
  const tally = emptyTally();
  for (const zone of roller.zones) {
    const part = tallyOfFilm(zone);
    tally.carbon += part.carbon;
    tally.cinnabar += part.cinnabar;
  }
  return tally;
}

export function facesTally(films: Readonly<Record<string, InkFilm>>): InkTally {
  const tally = emptyTally();
  for (const film of Object.values(films)) {
    const part = tallyOfFilm(film);
    tally.carbon += part.carbon;
    tally.cinnabar += part.cinnabar;
  }
  return tally;
}

export function sheetTally(sheet: Impression | null): InkTally {
  const tally = emptyTally();
  for (const mark of sheet?.marks ?? []) {
    for (const tone of mark?.tones ?? []) tally[tone.ink] += tone.amount;
  }
  return tally;
}

/** 守恒核对：墨台供出 −（滚子残存＋字面残存＋纸上累计＋洗去），应恒为 0。 */
export function balance(ledger: Ledger, roller: Roller, films: Readonly<Record<string, InkFilm>>): InkTally {
  const onRoller = rollerTally(roller);
  const onFaces = facesTally(films);
  return {
    carbon: ledger.loaded.carbon - (onRoller.carbon + onFaces.carbon + ledger.pressed.carbon + ledger.waste.carbon),
    cinnabar: ledger.loaded.cinnabar - (onRoller.cinnabar + onFaces.cinnabar + ledger.pressed.cinnabar + ledger.waste.cinnabar),
  };
}
