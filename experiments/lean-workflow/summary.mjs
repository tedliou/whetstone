// Prints the tables of the report from the scores: node summary.mjs <scores.json>
import { readFileSync } from 'node:fs';

const rows = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const ARMS = ['current', 'tdd-filter', 'lean', 'new', 'trim', 'minimal', 'none'];
const SETS = [ARMS.filter((a) => a !== 'trim'), ['current', 'new', 'trim', 'minimal', 'none'], ['current', 'new', 'minimal', 'none']];
const HARD = ['cache', 'undo', 'cron'];
const sum = (l, f) => l.reduce((s, r) => s + (f(r) ?? 0), 0);
const mean = (l, f) => (l.length ? sum(l, f) / l.length : NaN);
const median = (l, f) => { const v = l.map(f).sort((a, b) => a - b); const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const n = (x, d = 0) => (Number.isFinite(x) ? x.toFixed(d) : '–');
const pct = (a, b) => (b ? `${n((100 * a) / b, 1)}%` : '–');
const tokens = (r) => r.perModel.reduce((s, m) => s + (m.input ?? 0) + (m.cacheWrite ?? 0) + (m.cacheRead ?? 0) + (m.output ?? 0), 0);
const table = (head, body) => console.log([head, head.map(() => '---'), ...body].map((r) => `| ${r.join(' | ')} |`).join('\n') + '\n');

const HEAD = ['組別', '次數', '驗收全過', '秒（中位）', '秒（平均）', '千 token', '美元', '新測試', '測試行數', '抓錯', '可刪', '文案測試'];
const line = (arm, l) => [arm, l.length, l.filter((r) => r.acceptPass === r.acceptTotal).length, n(median(l, (r) => r.wallMs / 1000)), n(mean(l, (r) => r.wallMs / 1000)),
  n(mean(l, tokens) / 1000), n(mean(l, (r) => r.apiPriceUsd), 2), n(mean(l, (r) => r.testsAdded), 1), n(mean(l, (r) => r.testLines)),
  pct(sum(l, (r) => r.caught), sum(l, (r) => r.mutants)), pct(sum(l, (r) => r.total - r.needed), sum(l, (r) => r.total)),
  n(mean(l.filter((r) => r.wording !== null), (r) => r.wording), 1)];

// Only blocks in which every listed arm finished, so each arm answers for the same tasks and rounds.
function balanced(list, arms) {
  const key = (r) => `${r.task}-${r.round}`;
  const has = (k, a) => list.some((r) => key(r) === k && r.arm === a);
  return list.filter((r) => arms.includes(r.arm) && arms.every((a) => has(key(r), a)));
}

const single = rows.filter((r) => !['board', 'desk'].includes(r.task));
for (const [title, list] of [['全部單題', single], ['小題', single.filter((r) => !HARD.includes(r.task))], ['難題', single.filter((r) => HARD.includes(r.task))]]) {
  for (const arms of SETS) {
    const l = balanced(list, arms);
    if (!l.length) continue;
    console.log(`### ${title}（${arms.join('、')} 都有跑的區塊）\n`);
    table(HEAD, arms.map((a) => line(a, l.filter((r) => r.arm === a))));
  }
}

console.log('### 每題的中位秒數\n');
const tasks = [...new Set(single.map((r) => r.task))].sort();
table(['題目', ...ARMS], tasks.map((t) => [t, ...ARMS.map((a) => { const l = single.filter((r) => r.task === t && r.arm === a); return l.length ? n(median(l, (r) => r.wallMs / 1000)) : '–'; })]));

console.log('### board：單一與平行\n');
const board = balanced(rows.filter((r) => r.task === 'board'), ['lean', 'parallel']);
table(HEAD, ['lean', 'parallel'].map((a) => line(a, board.filter((r) => r.arm === a))));

console.log('### desk：同一專案連做五份 spec\n');
const chains = [...new Set(rows.filter((r) => r.task === 'desk').map((r) => `${r.arm} ${r.round}`))]
  .map((c) => rows.filter((r) => r.task === 'desk' && `${r.arm} ${r.round}` === c)).filter((c) => c.length === 5);
table(['組別', '串數', '五步驗收', '總秒數', '總美元', '最後測試數', '測試行數', '套件毫秒', '抓錯', '可刪'], ARMS.flatMap((a) => {
  const l = chains.filter((c) => c[0].arm === a); if (!l.length) return [];
  const last = l.map((c) => c.find((r) => r.step === 5));
  return [[a, l.length, `${sum(l.flat(), (r) => r.acceptPass)}/${sum(l.flat(), (r) => r.acceptTotal)}`, n(mean(l, (c) => sum(c, (r) => r.wallMs / 1000))), n(mean(l, (c) => sum(c, (r) => r.apiPriceUsd)), 2),
    n(mean(last, (r) => r.total)), n(mean(last, (r) => r.testLines)), n(mean(last, (r) => r.suiteMs)), pct(sum(last, (r) => r.caught), sum(last, (r) => r.mutants)), pct(sum(last, (r) => r.total - r.needed), sum(last, (r) => r.total))]];
}));
