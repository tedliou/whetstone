const MINUTE = 60_000;

/** Whole minutes between two Dates, rounded up. */
export function minutesBetween(start, end) {
  return Math.ceil((end.getTime() - start.getTime()) / MINUTE);
}
