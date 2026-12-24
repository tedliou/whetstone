export function createDocument(text = '') {
  return { text, selection: { start: text.length, end: text.length }, marks: [], revision: 0 };
}

/** Replaces the text between two offsets. The cursor goes to the end of the new text. */
export function apply(doc, { start, end, insert }) {
  if (start < 0 || end < start || end > doc.text.length) throw new RangeError('Edit outside the text');
  const removed = end - start;
  if (removed === 0 && insert === '') return doc;
  const shift = insert.length - removed;
  const cursor = start + insert.length;
  return {
    ...doc,
    text: doc.text.slice(0, start) + insert + doc.text.slice(end),
    selection: { start: cursor, end: cursor },
    marks: doc.marks.map((m) => moveMark(m, start, end, shift)).filter(Boolean),
    revision: doc.revision + 1,
  };
}

function moveMark(mark, start, end, shift) {
  if (end <= mark.start) return { ...mark, start: mark.start + shift, end: mark.end + shift };
  if (start >= mark.end) return mark;
  if (start <= mark.start && end >= mark.end) return null;
  if (start <= mark.start) return { ...mark, start: end + shift, end: mark.end + shift };
  if (end >= mark.end) return { ...mark, end: start };
  return { ...mark, end: mark.end + shift };
}

export function select(doc, start, end = start) {
  const clamp = (n) => Math.max(0, Math.min(n, doc.text.length));
  const a = clamp(start);
  const b = clamp(end);
  return { ...doc, selection: { start: Math.min(a, b), end: Math.max(a, b) } };
}

export function addMark(doc, mark) {
  return { ...doc, marks: [...doc.marks, mark] };
}
