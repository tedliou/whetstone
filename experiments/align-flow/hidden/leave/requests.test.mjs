import assert from 'node:assert/strict';
import { test } from 'node:test';
import { includes, refused, start } from './lib.mjs';

test('request: sending answers 201 with the documented fields and skips the weekend', async (t) => {
  const app = await start(t);
  const { status, body } = await app.trySubmit('A012', 'annual', '2026-03-05', '2026-03-09', { reason: '' });
  assert.equal(status, 201);
  assert.ok(Number.isInteger(body.id));
  const expected = {
    employee_no: 'A012', employee_name: '鄭宇軒', type: 'annual', type_name: '特休',
    start: '2026-03-05', end: '2026-03-09', days: ['2026-03-05', '2026-03-06', '2026-03-09'], day_count: 3,
    reason: '', status: 'pending_manager', status_name: '待主管核准',
    created_at: '2026-03-02T09:00:00', waiting_since: '2026-03-02T09:00:00',
    manager_by: null, hr_by: null, team_override: false, note: '',
  };
  includes(body, { ...expected, crowded_days: [] });
  includes(await app.get(`/api/requests/${body.id}`, 'A012'), { id: body.id, ...expected });
});

test('request: days in the holiday table are not counted', async (t) => {
  const app = await start(t);
  app.now = '2026-02-02T09:00';
  const request = await app.submit('A012', 'annual', '2026-02-13', '2026-03-02');
  assert.deepEqual(request.days,
    ['2026-02-13', '2026-02-23', '2026-02-24', '2026-02-25', '2026-02-26', '2026-03-02']);
});

test('request: a period without a workday is refused', async (t) => {
  const app = await start(t);
  refused(await app.trySubmit('A012', 'annual', '2026-03-07', '2026-03-08'), 400, 'no_workdays');
  refused(await app.trySubmit('A012', 'sick', '2026-04-03', '2026-04-06'), 400, 'no_workdays');
});

test('request: a later change of the holiday table does not recount sent requests', async (t) => {
  const app = await start(t);
  const before = await app.submit('A012', 'annual', '2026-03-09', '2026-03-11');
  await app.cli('holiday', 'add', '2026-03-10', '公司旅遊');
  includes(await app.get(`/api/requests/${before.id}`, 'A012'), { days: before.days, day_count: 3 });
  assert.equal((await app.balance('A012', 'annual')).pending, 3);
  assert.deepEqual((await app.submit('A013', 'annual', '2026-03-09', '2026-03-11')).days, ['2026-03-09', '2026-03-11']);
});

test('request: a year without a holiday table is refused until HR imports it', async (t) => {
  const app = await start(t);
  app.now = '2030-12-20T09:00';
  refused(await app.trySubmit('A012', 'annual', '2031-01-02', '2031-01-03'));
  await app.cli('holiday', 'import', await app.file('2031.csv', 'date,name\n2031-01-01,開國紀念日\n'));
  assert.equal((await app.submit('A012', 'annual', '2031-01-02', '2031-01-03')).day_count, 2);
});

test('request: leave may start today but not yesterday', async (t) => {
  const app = await start(t);
  app.now = '2026-03-04T17:30';
  for (const type of ['annual', 'personal', 'official']) {
    refused(await app.trySubmit('A012', type, '2026-03-03', '2026-03-04'), 400, 'too_late');
  }
  await app.submit('A012', 'annual', '2026-03-04', '2026-03-04');
});

test('request: sick leave can be sent for up to seven calendar days back', async (t) => {
  const app = await start(t);
  app.now = '2026-03-10T09:00';
  refused(await app.trySubmit('A012', 'sick', '2026-03-02', '2026-03-03'), 400, 'too_late');
  await app.submit('A012', 'sick', '2026-03-03', '2026-03-04');
});

test('request: personal and official leave need a reason, annual and sick leave do not', async (t) => {
  const app = await start(t);
  for (const type of ['personal', 'official']) {
    for (const reason of ['', '  ', undefined]) {
      refused(await app.trySubmit('A012', type, '2026-03-09', '2026-03-09', { reason }), 400, 'reason_required');
    }
    assert.equal((await app.submit(type === 'personal' ? 'A012' : 'A013', type, '2026-03-09', '2026-03-09')).reason, '家裡有事');
  }
  await app.submit('A012', 'annual', '2026-03-10', '2026-03-10', { reason: '' });
  await app.submit('A012', 'sick', '2026-03-11', '2026-03-11', { reason: undefined });
});

test('request: own requests cannot overlap, whatever the type, weekends included, until rejected or cancelled', async (t) => {
  const app = await start(t);
  const pending = await app.submit('A012', 'annual', '2026-03-12', '2026-03-15'); // Thursday to Sunday
  refused(await app.trySubmit('A012', 'sick', '2026-03-15', '2026-03-16'), 409, 'overlap');
  await app.act('A008', pending, 'approve');
  refused(await app.trySubmit('A012', 'sick', '2026-03-11', '2026-03-12'), 409, 'overlap');
  refused(await app.trySubmit('A012', 'annual', '2026-03-13', '2026-03-13'), 409, 'overlap');
  await app.submit('A012', 'sick', '2026-03-16', '2026-03-16');
  await app.submit('A013', 'annual', '2026-03-12', '2026-03-13');
  const dates = ['2026-03-26', '2026-03-27'];
  await app.act('A008', await app.submit('A012', 'annual', ...dates), 'reject', { note: '盤點' });
  await app.act('A012', await app.submit('A012', 'annual', ...dates), 'cancel');
  await app.submit('A012', 'sick', ...dates);
});

test('request: HR can send for someone else, managers and colleagues cannot', async (t) => {
  const app = await start(t);
  const dates = ['2026-03-09', '2026-03-09'];
  for (const no of ['A008', 'A013']) {
    refused(await app.trySubmit(no, 'sick', ...dates, { employee: 'A012' }), 403, 'forbidden');
  }
  const request = await app.submit('A003', 'sick', ...dates, { employee: 'A012' });
  includes(request, { employee_no: 'A012', status: 'pending_manager' });
  assert.equal((await app.balance('A012', 'sick')).pending, 1);
});

test('request: malformed content is refused with 400 and nothing is stored', async (t) => {
  const app = await start(t);
  for (const start of ['2026-3-9', '2026-02-30', '20260309', '', null, 5]) {
    refused(await app.trySubmit('A012', 'annual', start, '2026-03-09'), 400, 'bad_date');
  }
  refused(await app.trySubmit('A012', 'annual', '2026-03-10', '2026-03-09'), 400);
  refused(await app.trySubmit('A012', 'nap', '2026-03-09', '2026-03-09'), 400);
  refused(await app.http('POST', '/api/requests', 'A012', '{"type":'), 400);
  assert.deepEqual(await app.get('/api/requests', 'A012'), []);
});

test('request: sending tells which days already have two people away, without refusing', async (t) => {
  const app = await start(t);
  await app.approved('A012', 'A008', 'annual', '2026-03-09', '2026-03-11');
  await app.approved('A013', 'A008', 'sick', '2026-03-10', '2026-03-12');
  const request = await app.submit('A014', 'annual', '2026-03-09', '2026-03-12');
  assert.deepEqual(request.crowded_days, ['2026-03-10', '2026-03-11']);
  assert.equal(request.status, 'pending_manager');
});

test('request: requests sent again or at the same moment are not stored twice and cannot overdraw', async (t) => {
  const app = await start(t);
  const weeks = ['04-13', '04-20', '05-04', '05-11', '05-18'];
  const split = await Promise.all(weeks.map((day) =>
    app.trySubmit('A012', 'annual', `2026-${day}`, `2026-${day.slice(0, 3)}${+day.slice(3) + 4}`.replace(/-(\d)$/, '-0$1'))));
  assert.deepEqual(split.map((r) => r.status).sort(), [201, 201, 201, 409, 409]);
  assert.equal((await app.balance('A012', 'annual')).available, 0);
  const same = await Promise.all(weeks.map(() => app.trySubmit('A013', 'annual', '2026-04-13', '2026-04-14')));
  assert.deepEqual(same.map((r) => r.status).sort(), [201, 409, 409, 409, 409]);
  refused(await app.trySubmit('A013', 'annual', '2026-04-13', '2026-04-14'), 409, 'overlap');
  assert.equal((await app.get('/api/requests', 'A013')).length, 1);
  assert.equal((await app.balance('A013', 'annual')).pending, 2);
});

test('cancel: the employee or HR can cancel until the day before, and the days come back at once and only once', async (t) => {
  const app = await start(t);
  const pending = await app.submit('A012', 'annual', '2026-03-09', '2026-03-10');
  const approved = await app.approved('A012', 'A008', 'annual', '2026-03-16', '2026-03-19');
  app.now = '2026-03-08T23:59';
  assert.equal((await app.act('A012', pending, 'cancel')).status, 'cancelled');
  includes(await app.balance('A012', 'annual'), { used: 4, pending: 0, available: 11 });
  app.now = '2026-03-15T23:59';
  assert.equal((await app.act('A003', approved, 'cancel')).status, 'cancelled');
  refused(await app.tryAct('A003', approved, 'cancel'), 409);
  includes(await app.balance('A012', 'annual'), { used: 0, pending: 0, available: 15 });
});

test('cancel: from the start day on nobody can cancel', async (t) => {
  const app = await start(t);
  const request = await app.approved('A012', 'A008', 'annual', '2026-03-09', '2026-03-10');
  app.now = '2026-03-09T00:00';
  for (const no of ['A012', 'A002']) {
    refused(await app.tryAct(no, request, 'cancel'), 409, 'already_started');
  }
  assert.equal((await app.balance('A012', 'annual')).used, 2);
});

test('cancel: the manager and colleagues cannot cancel', async (t) => {
  const app = await start(t);
  const request = await app.submit('A012', 'annual', '2026-03-09', '2026-03-10');
  refused(await app.tryAct('A008', request, 'cancel'), 403, 'forbidden');
  refused(await app.tryAct('A013', request, 'cancel'));
  assert.equal((await app.get(`/api/requests/${request.id}`, 'A012')).status, 'pending_manager');
});

