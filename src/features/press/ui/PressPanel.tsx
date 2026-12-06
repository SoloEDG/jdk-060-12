import { Blend, Brush, Droplets, Eraser, Stamp } from 'lucide-react';
import type { PassPlan, PressCommand } from '../../../shared/commands';
import type { Impression } from '../../../shared/document';
import { slotCount } from '../../../shared/document';
import { workingPressure } from '../lib/contact';
import { Proof } from './Proof';

const slotNames = Array.from({ length: slotCount }, (_, index) => index + 1);

export function PressPanel({ pressure, sheet, command, canPrint, stale, viewingArchive, plan, setPlan }: {
  pressure: number; sheet: Impression | null; command: (command: PressCommand) => void;
  canPrint: boolean; stale: boolean; viewingArchive: boolean;
  plan: PassPlan; setPlan: (plan: PassPlan) => void;
}) {
  const setRange = (from: number, to: number) => setPlan({ ...plan, from: Math.min(from, to), to: Math.max(from, to) });
  const toggleMask = (slot: number) => setPlan({
    ...plan,
    mask: plan.mask.includes(slot) ? plan.mask.filter(item => item !== slot) : [...plan.mask, slot].sort((a, b) => a - b),
  });
  return <section className="panel press">
    <div className="panel-head"><h2><Stamp size={18} /> 压印装置</h2><span>{viewingArchive ? '馆藏样张' : stale ? '墨已变，待重新压印' : '手动压杆'}</span></div>
    <Proof sheet={sheet} />
    <div className="press-controls">
      <label htmlFor="pressure">印压力度 <output>{pressure}</output></label>
      <input id="pressure" type="range" min="0" max="100" value={pressure}
        onChange={event => command({ type: 'pressure', value: event.currentTarget.valueAsNumber })} />
      <div className="pressure-scale"><span>轻</span><span>清晰区 {workingPressure.min}–{workingPressure.max}</span><span>重</span></div>
      <div className="inks" aria-label="这一遍用墨">
        <Blend size={16} />
        <button type="button" aria-pressed={plan.ink === 'carbon'} onClick={() => setPlan({ ...plan, ink: 'carbon' })}>松烟墨</button>
        <button type="button" aria-pressed={plan.ink === 'cinnabar'} onClick={() => setPlan({ ...plan, ink: 'cinnabar' })}>朱砂墨</button>
      </div>
      <div className="pass-range">
        <label>滚墨轨迹
          <select aria-label="轨迹起点" value={plan.from} onChange={event => setRange(Number(event.currentTarget.value), plan.to)}>
            {slotNames.map(name => <option key={name} value={name - 1}>版位 {String(name).padStart(2, '0')}</option>)}
          </select>
          <span aria-hidden="true">→</span>
          <select aria-label="轨迹止点" value={plan.to} onChange={event => setRange(plan.from, Number(event.currentTarget.value))}>
            {slotNames.map(name => <option key={name} value={name - 1}>版位 {String(name).padStart(2, '0')}</option>)}
          </select>
        </label>
        <div className="mask-row" aria-label="遮条">
          <span>遮条</span>
          {slotNames.map(name => <button
            key={name}
            type="button"
            aria-pressed={plan.mask.includes(name - 1)}
            title={plan.mask.includes(name - 1) ? `揭开版位 ${String(name).padStart(2, '0')}` : `遮住版位 ${String(name).padStart(2, '0')}`}
            onClick={() => toggleMask(name - 1)}
          >{String(name).padStart(2, '0')}</button>)}
        </div>
      </div>
      <div className="pass-actions">
        <button className="primary" type="button" onClick={() => command({ type: 'pass', pass: { ...plan, reload: true } })}>
          <Brush size={15} /> 蘸墨上滚
        </button>
        <button type="button" onClick={() => command({ type: 'pass', pass: { ...plan, reload: false } })}>
          <Droplets size={15} /> 空滚续墨
        </button>
        <button type="button" onClick={() => command({ type: 'clean' })}>
          <Eraser size={15} /> 清洗滚子
        </button>
      </div>
      <div className="press-actions">
        <button className="primary" type="button" disabled={!canPrint} onClick={() => command({ type: 'print' })}>拉杆压印</button>
        <button type="button" disabled={!sheet || stale || viewingArchive} onClick={() => command({ type: 'verify' })}>提交验印</button>
      </div>
      <p className="note">同一张纸可先滚多遍墨再压：遮条挡住的版位不吃墨；不清洗就换色，滚子残墨会泛到后段；清洗掉的墨不再供给后方。</p>
    </div>
  </section>;
}
