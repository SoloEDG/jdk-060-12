import { Scale } from 'lucide-react';
import type { Impression, Plate, Sort } from '../../../shared/document';
import { filmTotal, inkList, inkName, tallyOfFilm, type InkTally } from '../model/film';
import { balance, facesTally, rollerTally, sheetTally, type InkState, type PassTrace } from '../model/inking';

const fmt = (value: number) => value.toFixed(2);
const tallyText = (tally: InkTally) => inkList.map(ink => `${inkName[ink]} ${fmt(tally[ink])}`).join(' · ');
const MIX_MIN_SHARE = 0.15;
const MIX_MIN_TOTAL = 0.05;

function mixedLabel(tally: InkTally) {
  const total = tally.carbon + tally.cinnabar;
  if (total < MIX_MIN_TOTAL) return false;
  return Math.min(tally.carbon, tally.cinnabar) / total >= MIX_MIN_SHARE;
}

export function InkLedger({ inkState, trace, sheet, plate, sorts }: {
  inkState: InkState; trace: PassTrace | null; sheet: Impression | null;
  plate: Plate; sorts: readonly Sort[];
}) {
  const { roller, films, ledger } = inkState;
  const onRoller = rollerTally(roller);
  const onFaces = facesTally(films);
  const onSheet = sheetTally(sheet);
  const diff = balance(ledger, roller, films);

  const mixed: string[] = [];
  roller.zones.forEach((zone, index) => {
    const tally = tallyOfFilm(zone);
    if (mixedLabel(tally)) mixed.push(`滚子第 ${index + 1} 区（${tallyText(tally)}）`);
  });
  for (const sort of sorts) {
    const film = films[sort.id];
    if (!film) continue;
    const tally = tallyOfFilm(film);
    if (mixedLabel(tally)) {
      const slot = plate.findIndex(placement => placement?.sortId === sort.id);
      mixed.push(`字粒「${sort.glyph}」${slot === -1 ? '在箱' : `在版位 ${String(slot + 1).padStart(2, '0')}`}（${tallyText(tally)}）`);
    }
  }
  sheet?.marks.forEach((mark, index) => {
    if (!mark) return;
    const tally = tallyOfFilm(mark.tones);
    if (mixedLabel(tally)) mixed.push(`纸上第 ${index + 1} 格「${mark.glyph}」（${tallyText(tally)}）`);
  });

  const stocked = sorts.flatMap(sort => {
    const film = films[sort.id];
    const total = film ? filmTotal(film) : 0;
    if (!film || total < 0.005) return [];
    const slot = plate.findIndex(placement => placement?.sortId === sort.id);
    return [{ sort, tally: tallyOfFilm(film), total, slot }];
  });

  return <section className="panel ledger">
    <div className="panel-head"><h2><Scale size={17} /> 墨账</h2><span>滚子 · 字面 · 纸面收支</span></div>
    <table className="ledger-table">
      <thead><tr><th>墨色</th><th>墨台供出</th><th>滚子残存</th><th>字面残存</th><th>纸上累计</th><th>洗去</th><th>平衡差</th></tr></thead>
      <tbody>{inkList.map(ink => <tr key={ink}>
        <th>{inkName[ink]}</th>
        <td>{fmt(ledger.loaded[ink])}</td>
        <td>{fmt(onRoller[ink])}</td>
        <td>{fmt(onFaces[ink])}</td>
        <td>{fmt(ledger.pressed[ink])}</td>
        <td>{fmt(ledger.waste[ink])}</td>
        <td className={Math.abs(diff[ink]) < 1e-6 ? 'balanced' : 'off'}>{fmt(diff[ink])}</td>
      </tr>)}</tbody>
    </table>
    <p className="note">抬起滚子不搬动任何墨：已转上字面的墨不回算进滚子。当前纸面存墨 {tallyText(onSheet)}；平衡差恒为 0 即收支守恒。</p>
    <div className="ledger-block">
      <h3>混色区域</h3>
      {mixed.length ? <ul className="mixed-list">{mixed.map(item => <li key={item}>{item}</li>)}</ul>
        : <p className="note">暂无两墨共处的地方。</p>}
    </div>
    <div className="ledger-block">
      <h3>字粒余量</h3>
      {stocked.length ? <table className="ledger-table">
        <thead><tr><th>字粒</th><th>位置</th><th>松烟</th><th>朱砂</th><th>合计</th></tr></thead>
        <tbody>{stocked.map(({ sort, tally, total, slot }) => <tr key={sort.id}>
          <th>「{sort.glyph}」</th>
          <td>{slot === -1 ? '在箱' : `版位 ${String(slot + 1).padStart(2, '0')}`}</td>
          <td>{fmt(tally.carbon)}</td>
          <td>{fmt(tally.cinnabar)}</td>
          <td>{fmt(total)}</td>
        </tr>)}</tbody>
      </table> : <p className="note">字粒上还没有墨。</p>}
    </div>
    <div className="ledger-block">
      <h3>最近一遍滚墨</h3>
      {trace ? <TraceView trace={trace} rollerLeft={onRoller} /> : <p className="note">尚未滚墨。</p>}
    </div>
    <p className="note">对照法子：相同初墨下，先松后朱与先朱后松各滚一遍，比较同格着色；蘸墨滚净版可见墨由滚入字，空滚脏版可见墨由字入滚，方向与字粒余量都在账上可核。</p>
  </section>;
}

function TraceView({ trace, rollerLeft }: { trace: PassTrace; rollerLeft: InkTally }) {
  return <>
    <p className="trace-head">
      {trace.reload ? `蘸${inkName[trace.ink]}墨` : `空滚（不蘸墨）`} · 版位 {String(trace.from + 1).padStart(2, '0')} → {String(trace.to + 1).padStart(2, '0')}
    </p>
    <ol className="trace-list">{trace.contacts.map((contact, index) => {
      const slot = String(contact.slot + 1).padStart(2, '0');
      if (contact.masked) return <li key={index}><span>版位 {slot}</span><span>遮条挡开，未接触</span></li>;
      if (contact.empty) return <li key={index}><span>版位 {slot}</span><span>空格，未接触</span></li>;
      const pickedTotal = contact.picked.carbon + contact.picked.cinnabar;
      const carry = trace.contacts.slice(index + 1).find(later => later.zone === contact.zone);
      const carryText = pickedTotal <= 0 ? null : carry
        ? `旧墨随第 ${contact.zone + 1} 区滚往版位 ${String(carry.slot + 1).padStart(2, '0')}`
        : `旧墨留在滚子第 ${contact.zone + 1} 区`;
      return <li key={index}>
        <span>版位 {slot} · 第 {contact.zone + 1} 区</span>
        <span>吸 {tallyText(contact.picked)} ｜ 放 {tallyText(contact.dropped)}{carryText ? `（${carryText}）` : ''}</span>
      </li>;
    })}</ol>
    <p className="note">抬滚结算：滚上余墨 {tallyText(rollerLeft)}（可回收），已上字面的墨留在字粒上，不回算。</p>
  </>;
}
