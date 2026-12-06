/**
 * 墨法对照实验：用相同初墨核对转移方向、顺序效果与字粒实际余量。
 * 运行：npm run check:ink
 */
import type { PassPlan } from '../src/shared/commands';
import type { Impression, Ink, Plate } from '../src/shared/document';
import { sorts } from '../src/features/inventory/model/case';
import {
  classifyFilm, filmTotal, inkList, inkName, tallyOfFilm,
  type Coloring, type InkTally,
} from '../src/features/press/model/film';
import {
  balance, cleanRoller, facesTally, freshInkState, inkPass, loadPerZone, pressRate,
  rollerTally, rollerZones, type InkState,
} from '../src/features/press/model/inking';
import { pullImpression } from '../src/features/press/model/impression';

declare const process: { exit(code: number): void };

const plate4: Plate = [
  { sortId: 'sort-1', turn: 0 },
  { sortId: 'sort-2', turn: 0 },
  { sortId: 'sort-3', turn: 0 },
  { sortId: 'sort-4', turn: 0 },
];
const sortIds = ['sort-1', 'sort-2', 'sort-3', 'sort-4'];

const plan = (ink: Ink, reload = true, mask: readonly number[] = []): PassPlan => ({ ink, from: 0, to: 3, mask, reload });

let failures = 0;
function check(label: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? '✓' : '✗'} ${label}${detail ? ` —— ${detail}` : ''}`);
  if (!ok) failures++;
}
const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const fmt = (n: number) => n.toFixed(3);
const tallyText = (t: InkTally) => `松${fmt(t.carbon)} 朱${fmt(t.cinnabar)}`;
const colorLabel = (c: Coloring) => c.kind === 'blank' ? '空' : c.kind === 'pure' ? inkName[c.ink] : `混(偏${inkName[c.lead]})`;

function print(state: InkState): { next: InkState; sheet: Impression } {
  const pulled = pullImpression(plate4, sorts, state.films, 62);
  const ledger = {
    ...state.ledger,
    pressed: {
      carbon: state.ledger.pressed.carbon + pulled.pressed.carbon,
      cinnabar: state.ledger.pressed.cinnabar + pulled.pressed.cinnabar,
    },
  };
  return { next: { ...state, films: pulled.films, ledger }, sheet: pulled.sheet };
}

console.log('墨法对照实验（相同初墨，逐项核对）\n');

// 实验一 · 全程守恒：墨台供出 = 滚子残存 + 字面残存 + 纸上累计 + 洗去
console.log('一、收支守恒（每步核对，抬滚不回算）');
{
  let state = freshInkState();
  const steps: Array<[string, (s: InkState) => InkState]> = [
    ['蘸松烟滚全版', s => inkPass(s, plate4, plan('carbon')).next],
    ['不清洗蘸朱砂滚全版', s => inkPass(s, plate4, plan('cinnabar')).next],
    ['拉杆压第一张', s => print(s).next],
    ['清洗滚子', s => cleanRoller(s)],
    ['再蘸朱砂滚全版', s => inkPass(s, plate4, plan('cinnabar')).next],
    ['拉杆压第二张', s => print(s).next],
  ];
  for (const [label, step] of steps) {
    state = step(state);
    const diff = balance(state.ledger, state.roller, state.films);
    check(label, close(diff.carbon, 0) && close(diff.cinnabar, 0),
      `平衡差 松${diff.carbon.toExponential(1)} 朱${diff.cinnabar.toExponential(1)}`);
  }
  console.log(`  末态盘点：滚子 ${tallyText(rollerTally(state.roller))} ｜ 字面 ${tallyText(facesTally(state.films))} ｜ 纸上累计 ${tallyText(state.ledger.pressed)} ｜ 洗去 ${tallyText(state.ledger.waste)}`);
}

// 实验二 · 顺序机关：相同初墨，先黑后朱 vs 先朱后黑
console.log('\n二、顺序机关（相同初墨，两种顺序对照）');
{
  const orderRun = (first: Ink, second: Ink) => {
    let state = freshInkState();
    state = inkPass(state, plate4, plan(first)).next;
    state = inkPass(state, plate4, plan(second)).next;
    return state;
  };
  const blackFirst = orderRun('carbon', 'cinnabar');
  const cinnabarFirst = orderRun('cinnabar', 'carbon');
  const totalA = facesTally(blackFirst.films);
  const totalB = facesTally(cinnabarFirst.films);
  check('两种顺序上墨总量相同', close(totalA.carbon, totalB.cinnabar) && close(totalA.cinnabar, totalB.carbon),
    `黑先：${tallyText(totalA)} ｜ 朱先：${tallyText(totalB)}`);
  let differ = 0;
  for (let slot = 0; slot < 4; slot++) {
    const a = classifyFilm(blackFirst.films[sortIds[slot]] ?? []);
    const b = classifyFilm(cinnabarFirst.films[sortIds[slot]] ?? []);
    const same = JSON.stringify(a) === JSON.stringify(b);
    if (!same) differ++;
    console.log(`  版位 ${slot + 1}：黑→朱着 ${colorLabel(a)} ｜ 朱→黑着 ${colorLabel(b)}${same ? '' : '　← 顺序不同色不同'}`);
  }
  check('同一格着色随顺序而异', differ > 0, `${differ} / 4 格不同`);
  const sheetA = print(blackFirst).sheet;
  const sheetB = print(cinnabarFirst).sheet;
  const toneDiffer = sheetA.marks.filter((mark, i) =>
    JSON.stringify(mark?.tones ?? null) !== JSON.stringify(sheetB.marks[i]?.tones ?? null)).length;
  check('纸上同格墨量也因顺序而异', toneDiffer > 0, `${toneDiffer} / 4 格转纸墨量不同`);
}

// 实验三 · 转移方向：蘸墨滚净版（滚→字）与空滚脏版（字→滚）
console.log('\n三、转移方向（对照核对）');
{
  const inked = inkPass(freshInkState(), plate4, plan('carbon'));
  const dropped = inked.trace.contacts.reduce((sum, c) => sum + c.dropped.carbon, 0);
  check('蘸墨滚净版：墨由滚入字',
    close(facesTally(inked.next.films).carbon, dropped)
    && close(rollerTally(inked.next.roller).carbon, loadPerZone * rollerZones - dropped),
    `滚子放出 ${fmt(dropped)}，字面实得 ${fmt(facesTally(inked.next.films).carbon)}`);
  const cleaned = cleanRoller(inked.next);
  const faceBefore = facesTally(cleaned.films).carbon;
  const rolled = inkPass(cleaned, plate4, plan('carbon', false));
  const rollerGain = rollerTally(rolled.next.roller).carbon;
  const faceLoss = faceBefore - facesTally(rolled.next.films).carbon;
  check('空滚脏版：墨由字入滚', rollerGain > 0 && close(rollerGain, faceLoss),
    `字面净减 ${fmt(faceLoss)}，滚子净增 ${fmt(rollerGain)}`);
}

// 实验四 · 字粒余量：压印按比例转墨，余墨留字上供下一张纸
console.log('\n四、字粒余量（压印前后逐粒核对）');
{
  const inked = inkPass(freshInkState(), plate4, plan('carbon')).next;
  const before = sortIds.map(id => filmTotal(inked.films[id] ?? []));
  const first = print(inked);
  const residualOk = sortIds.every((id, i) => close(filmTotal(first.next.films[id] ?? []), before[i] * (1 - pressRate)));
  check('压后字粒余量 = 压前 × (1 − 转移率)', residualOk,
    sortIds.map((id, i) => `「${sorts.find(s => s.id === id)?.glyph}」${fmt(filmTotal(first.next.films[id] ?? []))}`).join(' '));
  const onPaper = first.sheet.marks.reduce((sum, mark) => sum + (mark?.tones ?? []).reduce((s, t) => s + t.amount, 0), 0);
  check('纸上墨量 = 压前总量 × 转移率', close(onPaper, before.reduce((a, b) => a + b, 0) * pressRate), `纸上 ${fmt(onPaper)}`);
  const second = print(first.next);
  const onPaper2 = second.sheet.marks.reduce((sum, mark) => sum + (mark?.tones ?? []).reduce((s, t) => s + t.amount, 0), 0);
  check('不续墨再压：余墨印出更淡的第二张', onPaper2 > 0 && onPaper2 < onPaper,
    `第一张 ${fmt(onPaper)} → 第二张 ${fmt(onPaper2)}`);
}

// 实验五 · 遮条：盖住的版位不吃墨
console.log('\n五、遮条（盖住版位的字面保持原样）');
{
  const inked = inkPass(freshInkState(), plate4, plan('carbon')).next;
  const masked = inkPass(inked, plate4, plan('cinnabar', true, [1, 2])).next;
  const untouched = [1, 2].every(i => JSON.stringify(masked.films[sortIds[i]]) === JSON.stringify(inked.films[sortIds[i]]));
  const reached = [0, 3].every(i => (tallyOfFilm(masked.films[sortIds[i]] ?? []).cinnabar) > 0);
  check('遮条下字粒墨膜分毫未动', untouched);
  check('未遮版位吃到朱砂', reached);
}

// 实验六 · 停顿清洗：洗去的墨不再供给后方
console.log('\n六、停顿清洗（洗去的墨不供给后方）');
{
  const inked = inkPass(freshInkState(), plate4, plan('carbon')).next;
  const residual = rollerTally(inked.roller).carbon;
  const kept = inkPass(inked, plate4, plan('carbon', false));
  const droppedKept = kept.trace.contacts.reduce((sum, c) => sum + c.dropped.carbon, 0);
  const cleaned = cleanRoller(inked);
  check('清洗把滚上余墨计入洗去', close(cleaned.ledger.waste.carbon, residual), `洗去 ${fmt(cleaned.ledger.waste.carbon)}`);
  const after = inkPass(cleaned, plate4, plan('carbon', false));
  const droppedAfter = after.trace.contacts.reduce((sum, c) => sum + c.dropped.carbon, 0);
  check('清洗后空滚几乎无墨可放', droppedAfter < droppedKept / 3,
    `不清洗空滚可再放 ${fmt(droppedKept)}，清洗后只带回刚吸的旧墨 ${fmt(droppedAfter)}`);
}

console.log(failures ? `\n${failures} 项未通过` : '\n全部通过');
process.exit(failures ? 1 : 0);
