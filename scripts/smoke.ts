/** 会话冒烟：排版 → 滚墨 → 压印 → 验印 → 余墨再压 → 拆版留墨。运行：npm run check:smoke */
import { routeAction, startSession } from '../src/app/session';
import { balance } from '../src/features/press/model/inking';

declare const process: { exit(code: number): void };
let failures = 0;
const check = (label: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${label}${detail ? ' —— ' + detail : ''}`);
  if (!ok) failures++;
};

let s = startSession();
check('开局第一关，预置两字', s.chapter === 0 && s.plate.filter(Boolean).length === 2);

// 排齐「雨落开门」：纸上阅读顺序与版位相反 → 版位 [门,开,落,雨]
s = routeAction(s, { type: 'plate', command: { type: 'place', sortId: 'sort-7', slot: 2 } });
s = routeAction(s, { type: 'plate', command: { type: 'place', sortId: 'sort-1', slot: 3 } });
check('四格排满', s.plate.every(Boolean));

// 未上墨直接压：纸上留白
s = routeAction(s, { type: 'press', command: { type: 'print' } });
check('未上墨压印全留白', Boolean(s.sheet) && s.sheet!.marks.every(mark => mark === null));

// 蘸松烟滚全版 → 压印 → 验印
s = routeAction(s, { type: 'press', command: { type: 'pass', pass: { ink: 'carbon', from: 0, to: 3, mask: [], reload: true } } });
check('滚墨后样张变陈旧', s.stale);
s = routeAction(s, { type: 'press', command: { type: 'print' } });
check('上墨后压印四字齐全', Boolean(s.sheet) && s.sheet!.marks.every(mark => mark !== null),
  s.sheet?.marks.map(mark => mark?.glyph ?? '·').join('') ?? '');
check('压印后不再陈旧', !s.stale);
s = routeAction(s, { type: 'press', command: { type: 'verify' } });
check('验印通过入藏', s.result?.passed === true && s.milestones.length === 1, s.result?.message);

// 不续墨再压：余墨供第二张
s = routeAction(s, { type: 'press', command: { type: 'print' } });
const second = s.sheet!;
check('余墨再压仍有字（更淡）', second.marks.every(mark => mark !== null));

// 拆版留墨：字粒回箱后墨膜还在
s = routeAction(s, { type: 'plate', command: { type: 'clear' } });
check('拆版后字粒余墨保留', Object.values(s.inkState.films).some(film => film.length > 0));

// 守恒
const diff = balance(s.inkState.ledger, s.inkState.roller, s.inkState.films);
check('全流程收支守恒', Math.abs(diff.carbon) < 1e-9 && Math.abs(diff.cinnabar) < 1e-9);

console.log(failures ? `${failures} 项未通过` : '冒烟通过');
process.exit(failures ? 1 : 0);
