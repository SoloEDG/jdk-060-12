import { useEffect, useReducer, useState } from 'react';
import { CluePanel, chapters } from '../features/clues';
import { SortCase, getSort, sorts } from '../features/inventory';
import { PlatePanel } from '../features/layout';
import { InkLedger, PressPanel } from '../features/press';
import { ProgressTrack, writeArchive } from '../features/progress';
import type { PassPlan, PlateCommand, PressCommand } from '../shared/commands';
import { slotCount } from '../shared/document';
import { WorkshopHeader } from './WorkshopHeader';
import { routeAction, startSession } from './session';

export function Workshop() {
  const [state, dispatch] = useReducer(routeAction, undefined, startSession);
  const [slot, selectSlot] = useState(0);
  const [sort, selectSort] = useState<string | null>(null);
  const [archived, setArchived] = useState<string | null>(null);
  const [plan, setPlan] = useState<PassPlan>({ ink: 'carbon', from: 0, to: slotCount - 1, mask: [], reload: true });
  const chapter = chapters[state.chapter];
  const archiveSheet = state.milestones.find(item => item.chapterId === archived)?.sheet;
  const finished = state.milestones.some(item => item.chapterId === chapter.id);
  const full = state.milestones.length === chapters.length;

  useEffect(() => { writeArchive(state.milestones); }, [state.milestones]);

  function routePlate(command: PlateCommand) {
    setArchived(null);
    if (command.type === 'swap') selectSlot(command.to);
    if (command.type === 'clear') selectSort(null);
    dispatch({ type: 'plate', command });
  }

  function chooseSlot(index: number) {
    selectSlot(index);
    if (sort && !state.plate[index]) {
      routePlate({ type: 'place', sortId: sort, slot: index });
      selectSort(null);
    }
  }

  function routePress(command: PressCommand) {
    setArchived(null);
    dispatch({ type: 'press', command });
  }

  function enter(index: number) {
    if (index === state.chapter) return;
    selectSlot(0);
    selectSort(null);
    setArchived(null);
    dispatch({ type: 'enter', index });
  }

  return <main className="workshop">
    <WorkshopHeader chapter={chapter} index={state.chapter} finished={finished} />
    <div className="workbench">
      <aside className="column">
        <CluePanel chapter={chapter} />
        <SortCase plate={state.plate} selected={sort} choose={id => selectSort(sort === id ? null : id)} films={state.inkState.films} />
      </aside>
      <div className="column central">
        <PlatePanel plate={state.plate} sorts={sorts} activeSlot={slot} chooseSlot={chooseSlot} command={routePlate}
          holding={sort !== null} films={state.inkState.films} mask={plan.mask} />
        <div className={'receipt ' + (state.result?.passed ? 'passed' : 'neutral')} role="status">
          <strong>{full ? '册匣已解' : state.result?.passed ? '验印通过' : '印坊提示'}</strong>
          <span>{state.result?.message ?? (full ? '三张过关样张已入藏。' : sort ? `已取「${getSort(sort)?.glyph}」，点版面空格放入。` : '先蘸墨滚过字面，再拉杆压印。纸上每格的颜色只看实际转上纸的墨。')}</span>
        </div>
        <ProgressTrack chapters={chapters} milestones={state.milestones} active={state.chapter} enter={enter} viewSheet={setArchived} reviewing={archived} blocked={state.plate.some(Boolean)} />
      </div>
      <div className="column press-col">
        <PressPanel pressure={state.pressure} sheet={archiveSheet ?? state.sheet}
          command={routePress} canPrint={state.plate.some(Boolean)} stale={state.stale && !archiveSheet}
          viewingArchive={Boolean(archiveSheet)} plan={plan} setPlan={setPlan} />
        <InkLedger inkState={state.inkState} trace={state.trace} sheet={archiveSheet ?? state.sheet} plate={state.plate} sorts={sorts} />
      </div>
    </div>
  </main>;
}
