// The order of the runs. A block is one task with every arm, started together, so
// stopping after any block leaves comparable data.
// new is the text of skills/implement as rewritten, added on 2026-12-25 02:30. tdd-filter
// has shown what it can after three rounds.
export const ARMS = ['current', 'lean', 'none', 'minimal', 'new'];
const TASKS = ['cache', 'undo', 'cron', 'fee', 'inbox', 'range', 'money', 'retry', 'setting'];

export function* blocks(rounds) {
  for (let round = 1; round <= rounds; round++) {
    // Rotate, so no task always runs first.
    const tasks = TASKS.map((_, i) => TASKS[(i + round - 1) % TASKS.length]);
    for (const task of tasks) yield { round, task, arms: round <= 3 ? [...ARMS, 'tdd-filter'] : ARMS };
    yield { round, task: 'board', arms: ['lean', 'parallel'] };
    // Five specs one after another in the same repository, a new session for each.
    yield { round, task: 'desk', arms: ARMS, steps: 5 };
  }
}
