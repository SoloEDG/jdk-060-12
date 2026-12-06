import { chapters, readProof, type Reading } from '../features/clues';
import { sorts } from '../features/inventory';
import { editPlate, emptyPlate } from '../features/layout';
import {
  cleanRoller, freshInkState, inkPass, pullImpression,
  type InkState, type PassTrace,
} from '../features/press';
import { addMilestone, canEnter, initialChapter, readArchive } from '../features/progress';
import type { PlateCommand, PressCommand } from '../shared/commands';
import type { Impression, Milestone, Plate } from '../shared/document';

export type Session = {
  chapter: number;
  plate: Plate;
  pressure: number;
  inkState: InkState;
  trace: PassTrace | null;
  sheet: Impression | null;
  milestones: readonly Milestone[];
  stale: boolean;
  result: Reading | null;
};

export type Action =
  | { type: 'plate'; command: PlateCommand }
  | { type: 'press'; command: PressCommand }
  | { type: 'enter'; index: number };

export function startSession(): Session {
  const milestones = readArchive();
  const chapter = initialChapter(chapters, milestones);
  let plate = emptyPlate();
  if (chapter === 0) {
    plate = editPlate(plate, { type: 'place', sortId: 'sort-2', slot: 0 }, sorts);
    plate = editPlate(plate, { type: 'place', sortId: 'sort-3', slot: 1 }, sorts);
  }
  return {
    chapter, plate, pressure: 62,
    inkState: freshInkState(), trace: null, sheet: null,
    milestones, stale: false, result: null,
  };
}

export function routeAction(state: Session, action: Action): Session {
  if (action.type === 'enter') {
    if (action.index === state.chapter || state.plate.some(Boolean) || !canEnter(chapters, state.milestones, action.index)) return state;
    return { ...state, chapter: action.index, sheet: null, stale: false, result: null };
  }
  if (action.type === 'plate') {
    const plate = editPlate(state.plate, action.command, sorts);
    return plate === state.plate ? state : { ...state, plate, stale: Boolean(state.sheet), result: null };
  }
  const command = action.command;
  if (command.type === 'pressure') return { ...state, pressure: command.value, stale: Boolean(state.sheet), result: null };
  if (command.type === 'pass') {
    const plan = command.pass;
    if (plan.from < 0 || plan.to >= state.plate.length || plan.from > plan.to) return state;
    const { next, trace } = inkPass(state.inkState, state.plate, plan);
    return { ...state, inkState: next, trace, stale: Boolean(state.sheet), result: null };
  }
  if (command.type === 'clean') {
    return { ...state, inkState: cleanRoller(state.inkState), stale: Boolean(state.sheet), result: null };
  }
  if (command.type === 'print') {
    if (!state.plate.some(Boolean)) return state;
    const { sheet, films, pressed } = pullImpression(state.plate, sorts, state.inkState.films, state.pressure);
    const ledger = {
      ...state.inkState.ledger,
      pressed: {
        carbon: state.inkState.ledger.pressed.carbon + pressed.carbon,
        cinnabar: state.inkState.ledger.pressed.cinnabar + pressed.cinnabar,
      },
    };
    return { ...state, sheet, inkState: { ...state.inkState, films, ledger }, stale: false, result: null };
  }
  if (!state.sheet || state.stale) return state;
  const chapter = chapters[state.chapter];
  const result = readProof(chapter, state.sheet);
  const milestones = result.passed ? addMilestone(state.milestones, chapter.id, state.sheet) : state.milestones;
  return { ...state, result, milestones };
}
