// Builds the prompt of one arm: the same task text, then the arm's working rules.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(here, p), 'utf8').trim();

export function prompt(arm) {
  const rules = read(`arms/${arm}.md`);
  return read('prompt.md') + (rules ? `\n\nWork by these rules.\n\n${rules}` : '') + '\n';
}
