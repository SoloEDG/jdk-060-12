import { Grid2X2 } from 'lucide-react';
import type { Plate } from '../../../shared/document';
import { inkColor } from '../../press/lib/contact';
import { inkList, tallyOfFilm, type InkFilm } from '../../press/model/film';
import { partitionCase } from '../lib/availability';
import { sorts } from '../model/case';

export function SortCase({ plate, selected, choose, films }: {
  plate: Plate; selected: string | null; choose: (id: string) => void;
  films: Readonly<Record<string, InkFilm>>;
}) {
  const inventory = partitionCase(sorts, plate);
  const free = inventory.filter(sort => sort.slot === undefined).length;
  return <section className="panel bin">
    <div className="panel-head"><h2><Grid2X2 size={17} /> 活字字箱</h2><span>{free} / {sorts.length} 可用</span></div>
    <div className="drawer">{inventory.map(sort => {
      const face = films[sort.id];
      const tally = face ? tallyOfFilm(face) : null;
      const total = tally ? tally.carbon + tally.cinnabar : 0;
      const inky = tally !== null && total > 0.005;
      return <button
        key={sort.id}
        type="button"
        className="sort"
        aria-label={`取字「${sort.glyph}」${inky ? `，余墨 ${total.toFixed(2)}` : ''}`}
        aria-pressed={selected === sort.id}
        disabled={sort.slot !== undefined}
        onClick={() => choose(sort.id)}
      >
        <strong>{sort.glyph}</strong>
        <small>{sort.slot === undefined ? sort.id.slice(5).padStart(2, '0') : '在版'}</small>
        {inky && <span className="sort-ink" aria-hidden="true">
          {inkList.flatMap(ink => tally[ink] > 0
            ? [<i key={ink} style={{ width: `${(tally[ink] / total) * 100}%`, background: inkColor(ink) }} />]
            : [])}
        </span>}
      </button>;
    })}</div>
    <p className="note">选字后点一个空格放入。拆版后，活字回到原来的匣位，字上剩墨保留。</p>
  </section>;
}
