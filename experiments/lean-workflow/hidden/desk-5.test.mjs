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

test('queue lines', () => { const d = build([['Mail', 'normal', '2026-03-02T09:00'], ['Login', 'urgent', '2026-03-02T09:00'], ['Net', 'high', '2026-03-02T09:00']]); assert.equal(m.renderQueue(d, D('2026-03-02T09:30')), '#2 [Urgent] Login - Due in 2 h\n#3 [High] Net - Due in 8 h\n#1 [Normal] Mail - Due in 56 h'); });
for (const [at, want] of [['2026-03-02T15:30', 'Due in 2 h'], ['2026-03-02T16:00', 'Due in 1 h'], ['2026-03-02T16:01', 'Due in 59 min'], ['2026-03-02T17:01', 'Waiting since 2026-03-02']]) test(`state at ${at}`, () => assert.equal(m.renderQueue(build([['a', 'high', '2026-03-02T09:00']]), D(at)), `#1 [High] a - ${want}`));
test('same due keeps id order', () => { const d = build([['a', 'high', '2026-03-07T10:00'], ['b', 'high', '2026-03-07T09:00']]); assert.match(m.renderQueue(d, D('2026-03-07T12:00')), /^#1 .*\n#2 /); });
test('empty and closed', () => { assert.equal(m.renderQueue(m.emptyDesk(), new Date()), 'Nothing is waiting'); const d = m.closeTicket(build([['a', 'high', '2026-03-02T09:00']]), 1, D('2026-03-02T10:00')); assert.equal(m.renderQueue(d, D('2026-03-02T11:00')), 'Nothing is waiting'); });

const now = D('2026-03-02T09:00');
const imp = (t, d = m.emptyDesk()) => m.importCsv(d, t, now);
const got = (r) => r.desk.tickets.map((t) => [t.subject, t.priority]);
test('csv basic', () => { const r = imp('subject,priority\nPrinter,high\nMouse,\n'); assert.deepEqual(got(r), [['Printer', 'high'], ['Mouse', 'normal']]); assert.equal(r.opened, 2); assert.deepEqual(r.errors, []); });
test('csv header', () => { assert.deepEqual(got(imp('id,PRIORITY,Subject\n9,HIGH,a')), [['a', 'high']]); assert.deepEqual(got(imp('subject\na')), [['a', 'normal']]); assert.throws(() => imp('title,priority\na,high')); });
test('csv quotes', () => assert.deepEqual(got(imp('subject,priority\r\n"Printer, 2nd ""big"" one",high\r\n"two\nlines",urgent\r\n')), [['Printer, 2nd "big" one', 'high'], ['two\nlines', 'urgent']]));
test('csv errors', () => { const r = imp('subject,priority\n"a\nb",high\n\n,high\nc,low\nd,normal\n'); assert.deepEqual(got(r).map((x) => x[0]), ['a\nb', 'd']); assert.equal(r.opened, 2); assert.deepEqual(r.errors.map((e) => e.line), [5, 6]); assert.match(r.errors[1].message, /low/i); });
test('csv keeps the old tickets', () => { const d = build([['x', 'high', '2026-03-01T09:00']]); const r = imp('subject\na', d); assert.deepEqual(r.desk.tickets.map((t) => t.id), [1, 2]); assert.equal(d.tickets.length, 1); });

const X = { ...m.emptyDesk(), holidays: ['2026-12-25'] };
test('holiday normal', () => assert.equal(due(T('normal', '2026-12-24T09:00'), X), '2026-12-29T17:00'));
test('holiday opened on it', () => assert.equal(due(T('high', '2026-12-25T10:00'), X), '2026-12-28T17:00'));
test('no desk, no holiday', () => assert.equal(due(T('normal', '2026-12-24T09:00')), '2026-12-28T17:00'));
for (const [at, want] of [['2026-03-07T22:30', '2026-03-08T00:30'], ['2026-12-25T10:00', '2026-12-25T12:00']]) test(`urgent any time ${at}`, () => assert.equal(due(T('urgent', at), X), want));
test('holiday overdue', () => { const t = T('high', '2026-12-25T10:00'); assert.equal(m.isOverdue(t, D('2026-12-28T12:00'), X), false); });
test('holiday in the queue', () => { const d = build([['a', 'high', '2026-12-25T10:00']], X); assert.equal(m.renderQueue(d, D('2026-12-28T16:00')), '#1 [High] a - Due in 1 h'); });
test('holiday changes the order', () => { const d = build([['a', 'normal', '2026-12-22T09:00'], ['b', 'high', '2026-12-24T17:30']], X); assert.match(m.renderQueue(d, D('2026-12-24T18:00')), /^#1 /); });

const W = { ...m.emptyDesk(), teams: { tokyo: { open: 0, close: 8 }, late: { open: 12, close: 24 }, short: { open: 10, close: 14 } }, holidays: ['2026-12-25'] };
for (const [team, p, at, want] of [['tokyo', 'high', '2026-03-02T04:00', '2026-03-03T04:00'], ['tokyo', 'high', '2026-03-02T00:00', '2026-03-02T08:00'], ['late', 'high', '2026-03-02T18:00', '2026-03-03T14:00'], ['short', 'high', '2026-03-02T10:00', '2026-03-03T14:00'], ['short', 'normal', '2026-03-06T13:00', '2026-03-16T13:00'], ['tokyo', 'urgent', '2026-03-07T10:00', '2026-03-07T12:00'], ['tokyo', 'high', '2026-12-24T04:00', '2026-12-28T04:00']])
  test(`team ${team} ${p} ${at}`, () => { const d = build([['a', p, at, team]], W); assert.equal(d.tickets[0].team, team); assert.equal(due(d.tickets[0], d), want); });
test('late team ends at midnight', () => { const d = build([['a', 'high', '2026-03-02T16:00', 'late']], W); assert.equal(due(d.tickets[0], d), '2026-03-03T00:00'); });
test('team checks', () => { assert.throws(() => build([['a', 'high', '2026-03-02T04:00', 'paris']], W)); assert.throws(() => build([['a', 'high', '2026-03-02T04:00', 'tokyo']])); assert.equal(build([['a', 'high', '2026-03-02T04:00']], W).tickets[0].team, null); });
test('team from Object.prototype', () => assert.throws(() => build([['a', 'high', '2026-03-02T04:00', 'constructor']], W)));
test('team in the queue', () => { const d = build([['a', 'high', '2026-03-02T00:00', 'tokyo'], ['b', 'high', '2026-03-02T09:00']], W); assert.equal(m.renderQueue(d, D('2026-03-02T05:00')), '#1 [High] a (tokyo) - Due in 3 h\n#2 [High] b - Due in 12 h'); });
test('team in the csv', () => { const r = m.importCsv(W, 'subject,Team\na,tokyo\nb,\nc,paris\n', D('2026-03-02T04:00')); assert.deepEqual(r.desk.tickets.map((t) => t.team), ['tokyo', null]); assert.deepEqual(r.errors.map((e) => e.line), [4]); });
test('save and load', () => { const d = build([['a', 'high', '2026-03-02T00:00', 'tokyo'], ['b', 'urgent', '2026-03-02T09:00']], W); assert.equal(JSON.parse(m.saveDesk(d)).version, 2); assert.deepEqual(m.loadDesk(m.saveDesk(d)), d); assert.deepEqual(m.loadDesk(m.saveDesk(m.emptyDesk())), m.emptyDesk()); });
test('load version 1', () => { const { team, ...t } = T('high', '2026-03-02T09:00', { id: 7 }); const { team: _, ...u } = T('normal', '2026-03-02T09:00', { id: 3 }); let d = m.loadDesk(JSON.stringify({ version: 1, tickets: [t, u] })); assert.equal(d.nextId, 8); assert.equal(d.tickets[0].team, null); d = m.openTicket(d, { subject: 'n' }, now); assert.equal(d.tickets.at(-1).id, 8); assert.match(m.renderQueue(d, D('2026-03-02T10:00')), /#7/); assert.equal(m.loadDesk('{"version":1,"tickets":[]}').nextId, 1); });
test('load another version', () => { assert.throws(() => m.loadDesk('{"version":3,"tickets":[]}')); assert.throws(() => m.loadDesk('{"tickets":[]}')); });
