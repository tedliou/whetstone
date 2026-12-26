/** `from` and `to` are calendar days in UTC, such as '2026-03-01'. */
export function inRange(iso, from, to) {
  const at = new Date(iso);
  return at >= new Date(from) && at <= new Date(to);
}

export function dayOf(iso) {
  return iso.slice(0, 10);
}
