import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
const m = await import(pathToFileURL(join(process.env.REPO, 'src/index.js')));
const D = (s) => new Date(s + ':00Z');
const T = (priority, openedAt, extra = {}) => ({ id: 1, subject: 's', priority, status: 'open', openedAt: D(openedAt).toISOString(), closedAt: null, team: null, ...extra });
const due = (t, desk) => m.dueAt(t, desk).toISOString().slice(0, 16);
const build = (list, base = m.emptyDesk()) => list.reduce((d, [subject, priority, at, team]) => m.openTicket(d, { subject, priority, ...(team ? { team } : {}) }, D(at)), base);
test('desk still works', () => { const d = build([['a', 'high', '2026-03-02T09:00']]); assert.equal(d.tickets[0].status, 'open'); assert.throws(() => m.openTicket(d, { subject: ' ' }, new Date())); assert.throws(() => m.openTicket(d, { subject: 'x', priority: 'low' }, new Date())); });

for (const [p, at, want] of [
  ['high', '2026-03-02T09:00', '2026-03-02T17:00'], ['high', '2026-03-02T10:30', '2026-03-03T10:30'], ['high', '2026-03-06T16:00', '2026-03-09T16:00'],
  ['high', '2026-03-02T17:00', '2026-03-03T17:00'], ['high', '2026-03-02T03:00', '2026-03-02T17:00'], ['high', '2026-03-07T12:00', '2026-03-09T17:00'],
  ['normal', '2026-03-02T09:00', '2026-03-04T17:00'], ['normal', '2026-03-05T12:00', '2026-03-10T12:00'],
]) test(`due ${p} ${at}`, () => assert.equal(due(T(p, at)), want));
test('overdue edges', () => { const t = T('high', '2026-03-02T09:00'); assert.equal(m.isOverdue(t, D('2026-03-02T17:00')), false); assert.equal(m.isOverdue(t, D('2026-03-02T17:01')), true); });
test('overdue closed', () => { const c = (at) => T('high', '2026-03-02T09:00', { status: 'closed', closedAt: D(at).toISOString() }); assert.equal(m.isOverdue(c('2026-03-02T17:00'), D('2026-05-01T00:00')), false); assert.equal(m.isOverdue(c('2026-03-02T17:30'), D('2026-05-01T00:00')), true); });

for (const [at, want] of [['2026-03-02T16:00', '2026-03-03T10:00'], ['2026-03-07T12:00', '2026-03-09T11:00'], ['2026-03-06T16:59', '2026-03-09T10:59']]) test(`due urgent ${at}`, () => assert.equal(due(T('urgent', at)), want));

test('queue lines', () => { const d = build([['Mail', 'normal', '2026-03-02T09:00'], ['Login', 'urgent', '2026-03-02T09:00'], ['Net', 'high', '2026-03-02T09:00']]); assert.equal(m.renderQueue(d, D('2026-03-02T09:30')), '#2 [Urgent] Login - Due in 2 h\n#3 [High] Net - Due in 8 h\n#1 [Normal] Mail - Due in 56 h'); });
for (const [at, want] of [['2026-03-02T15:30', 'Due in 2 h'], ['2026-03-02T16:00', 'Due in 1 h'], ['2026-03-02T16:01', 'Due in 59 min'], ['2026-03-02T17:01', 'Overdue']]) test(`state at ${at}`, () => assert.equal(m.renderQueue(build([['a', 'high', '2026-03-02T09:00']]), D(at)), `#1 [High] a - ${want}`));
test('same due keeps id order', () => { const d = build([['a', 'high', '2026-03-07T10:00'], ['b', 'high', '2026-03-07T09:00']]); assert.match(m.renderQueue(d, D('2026-03-07T12:00')), /^#1 .*\n#2 /); });
test('empty and closed', () => { assert.equal(m.renderQueue(m.emptyDesk(), new Date()), 'No open tickets'); const d = m.closeTicket(build([['a', 'high', '2026-03-02T09:00']]), 1, D('2026-03-02T10:00')); assert.equal(m.renderQueue(d, D('2026-03-02T11:00')), 'No open tickets'); });
