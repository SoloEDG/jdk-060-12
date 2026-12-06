import { FileText } from 'lucide-react';
import type { Impression } from '../../../shared/document';
import { turnDegrees } from '../../../shared/turn';
import { inkColor } from '../lib/contact';
import { classifyTones, inkList, inkName } from '../model/film';
import { depositRate, loadPerZone, pressRate } from '../model/inking';

const gradeLabel = { faint: '墨迹太淡', clear: '墨迹清楚', spread: '洇墨' };
const fullStrength = pressRate * depositRate * loadPerZone;

export function Proof({ sheet }: { sheet: Impression | null }) {
  const marks = sheet?.marks ?? [null, null, null, null];
  return <div className="proof-paper">
    <div className="proof-title"><span>试印纸</span><span>{sheet ? gradeLabel[sheet.grade] : '未压印'}</span></div>
    <div className={'marks ' + (sheet?.grade ?? 'blank')} aria-label="纸上印迹">
      {marks.map((mark, index) => {
        if (!mark) return <div className="mark" key={index}><span aria-hidden="true">·</span></div>;
        const coloring = classifyTones(mark.tones);
        const total = mark.tones.reduce((sum, tone) => sum + tone.amount, 0);
        const strength = Math.min(1, total / fullStrength);
        const lead = coloring.kind === 'blank' ? null : coloring.kind === 'pure' ? coloring.ink : coloring.lead;
        const title = inkList
          .map(ink => `${inkName[ink]} ${mark.tones.find(tone => tone.ink === ink)?.amount.toFixed(2) ?? '0.00'}`)
          .join(' · ');
        return <div className={'mark' + (coloring.kind === 'mixed' ? ' mixed' : '')} key={index}>
          <b
            title={`转上纸的墨 · ${title}`}
            style={{
              color: lead ? inkColor(lead) : undefined,
              opacity: 0.35 + 0.65 * strength,
              transform: `rotate(${turnDegrees(mark.turn)}deg)`,
            }}
          >{mark.glyph}</b>
          <span className="tone-bar" aria-hidden="true">
            {mark.tones.map(tone => <i key={tone.ink} style={{ width: `${(tone.amount / total) * 100}%`, background: inkColor(tone.ink) }} />)}
          </span>
        </div>;
      })}
    </div>
    <p className="proof-caption"><FileText size={14} /> {sheet ? `纸面快照 · 压力 ${sheet.pressure}` : '先滚墨上字面，再拉杆压印。'}</p>
  </div>;
}
