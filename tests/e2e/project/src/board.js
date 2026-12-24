/** A board is { nextId, tasks }; a task is { id, title, done }. */
export function emptyBoard() {
  return { nextId: 1, tasks: [] };
}

export function run(board, command) {
  switch (command.name) {
    case 'add': {
      const task = { id: board.nextId, title: command.title, done: false };
      return { board: { nextId: board.nextId + 1, tasks: [...board.tasks, task] }, output: `Added ${task.id}` };
    }
    case 'done': {
      if (!board.tasks.some((t) => t.id === command.id)) throw new Error(`No task ${command.id}`);
      const tasks = board.tasks.map((t) => (t.id === command.id ? { ...t, done: true } : t));
      return { board: { ...board, tasks }, output: `Done ${command.id}` };
    }
    case 'list': {
      const open = board.tasks.filter((t) => !t.done);
      return { board, output: open.map((t) => `${t.id}. ${t.title}`).join('\n') };
    }
  }
}
