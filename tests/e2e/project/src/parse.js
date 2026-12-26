/** Turns arguments into a command: { name, title } | { name, id } | { name }. */
export function parse(argv) {
  const [name, ...rest] = argv;
  if (name === 'add') {
    const title = rest.join(' ').trim();
    if (!title) throw new Error('add needs a title');
    return { name, title };
  }
  if (name === 'done') {
    const id = Number(rest[0]);
    if (!Number.isInteger(id)) throw new Error('done needs a task id');
    return { name, id };
  }
  if (name === 'list') return { name };
  throw new Error(`Unknown command: ${name}`);
}
