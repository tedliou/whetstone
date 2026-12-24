import { apply } from './document.js';

/** Types text over the selection. */
export function type(doc, text) {
  const { start, end } = doc.selection;
  return apply(doc, { start, end, insert: text });
}

export function backspace(doc) {
  const { start, end } = doc.selection;
  if (start !== end) return apply(doc, { start, end, insert: '' });
  if (start === 0) return doc;
  return apply(doc, { start: start - 1, end, insert: '' });
}

/** Replaces every occurrence of a word. */
export function replaceAll(doc, from, to) {
  if (!from) return doc;
  let next = doc;
  let at = next.text.indexOf(from);
  while (at !== -1) {
    next = apply(next, { start: at, end: at + from.length, insert: to });
    at = next.text.indexOf(from, at + to.length);
  }
  return next;
}
