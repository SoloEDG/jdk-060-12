import { ArrowLeft, ArrowRight, BoxSelect, RotateCw, Undo2, X } from 'lucide-react';
import type { PlateCommand } from '../../../shared/commands';
import type { Plate, Sort } from '../../../shared/document';
import { describeTurn, turnDegrees } from '../../../shared/turn';
import { inkColor } from '../../press/lib/contact';
import { inkList, inkName, tallyOfFilm, type InkFilm } from '../../press/model/film';
import { slotLabel } from '../lib/letterGeometry';

export function PlatePanel({ plate, sorts, activeSlot, chooseSlot, command, holding, films, mask }: {
  plate: Plate; sorts: readonly Sort[]; activeSlot: number; chooseSlot: (index: number) => void;
  command: (command: PlateCommand) => void; holding: boolean;
  films: Readonly<Record<string, InkFilm>>; mask: readonly number[];
}) {
  const item = plate[activeSlot];
  return <section className="panel matrix">
    <div className="panel-head"><h2><BoxSelect size={18} /> 排版台</h2><span>字面朝上 · 左右镜像</span></div>
    <div className="chase">
      <div className="chase-meta"><span>← 左端</span><span>四格印框</span><span>右端 →</span></div>
      <div className="slots">
        {plate.map((placement, index) => {
          const sort = placement && sorts.find(sort => sort.id === placement.sortId);
          const face = placement ? films[placement.sortId] : undefined;
          const tally = face ? tallyOfFilm(face) : null;
          const total = tally ? tally.carbon + tally.cinnabar : 0;
          const masked = mask.includes(index);
          return <button
            key={index}
            type="button"
            aria-label={`${slotLabel(index)}${sort && placement ? `「${sort.glyph}」${describeTurn(placement.turn)}` : '，空格'}${masked ? '，遮条盖住' : ''}`}
            aria-pressed={activeSlot === index}
            className={(placement ? 'slot filled' : 'slot') + (masked ? ' masked' : '')}
            onClick={() => chooseSlot(index)}
          >
            <b aria-hidden="true" style={placement ? { transform: `rotate(${turnDegrees(placement.turn)}deg) scaleX(-1)` } : {}}>{sort?.glyph || '＋'}</b>
            <small>{(index + 1).toString().padStart(2, '0')}</small>
            {tally && total > 0.005 && <span
              className="face-ink"
              aria-hidden="true"
              title={`字面墨 · ${inkList.map(ink => `${inkName[ink]} ${tally[ink].toFixed(2)}`).join(' · ')}`}
              style={{ opacity: 0.35 + 0.65 * Math.min(1, total / 0.6) }}
            >
              {inkList.flatMap(ink => tally[ink] > 0
                ? [<i key={ink} style={{ width: `${(tally[ink] / total) * 100}%`, background: inkColor(ink) }} />]
                : [])}
            </span>}
            {masked && <span className="mask-strip" aria-hidden="true">遮</span>}
          </button>;
        })}
      </div>
    </div>
    <div className="plate-tools">
      <button type="button" disabled={!item} onClick={() => command({ type: 'rotate', slot: activeSlot })}><RotateCw size={16} /> 转 90°</button>
      <button type="button" aria-label="左移字块" disabled={!item || activeSlot === 0} onClick={() => command({ type: 'swap', from: activeSlot, to: activeSlot - 1 })}><ArrowLeft size={17} /></button>
      <button type="button" aria-label="右移字块" disabled={!item || activeSlot === plate.length - 1} onClick={() => command({ type: 'swap', from: activeSlot, to: activeSlot + 1 })}><ArrowRight size={17} /></button>
      <button type="button" disabled={!item} onClick={() => command({ type: 'return', slot: activeSlot })}><Undo2 size={16} /> 回箱</button>
      <button type="button" disabled={!plate.some(Boolean)} onClick={() => command({ type: 'clear' })}><X size={16} /> 拆版</button>
    </div>
    <p className="note">{holding ? '已取字，选择空格落块。' : '纸上的阅读顺序与版位顺序相反。字粒上的墨拆版后保留，供下一张纸。'}</p>
  </section>;
}
