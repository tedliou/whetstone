import { parse } from './parse.js';
import { run, emptyBoard } from './board.js';

export { emptyBoard };

/** Runs one command line on a board and returns { board, output }. */
export function execute(board, argv) {
  return run(board, parse(argv));
}
