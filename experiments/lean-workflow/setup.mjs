// Creates one clean git repository for a run: node setup.mjs <task> <target dir>
import { copyFileSync, cpSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export function setup(task, target) {
  if (existsSync(target)) throw new Error(`${target} exists`);
  mkdirSync(target, { recursive: true });
  cpSync(join(here, 'tasks', task), target, { recursive: true });
  // The specs of a chain stay outside the repository, so a run cannot see the later ones.
  const first = join(here, 'chains', task, '1.md');
  if (existsSync(first)) copyFileSync(first, join(target, 'SPEC.md'));
  const git = (...args) => execFileSync('git', args, { cwd: target, stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'lab');
  git('config', 'user.email', 'lab@example.invalid');
  git('config', 'core.autocrlf', 'false');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'tag.gpgsign', 'false');
  git('add', '-A');
  git('commit', '-q', '-m', 'chore: start');
  git('tag', 'start');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) setup(process.argv[2], process.argv[3]);
