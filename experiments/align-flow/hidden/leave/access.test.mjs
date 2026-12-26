import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ids, includes, refused, start } from './lib.mjs';

const calendar = (month, team) =>
  `/calendar?${new URLSearchParams({ ...(month && { month }), ...(team && { team }) })}`;
/** Text of each day cell in the row of one person; index 0 is the first of the month. */
function cells(html, no) {
  const row = html.split(/<tr\b/).find((part) => new RegExp(`\\b${no}\\b`).test(part));
  assert.ok(row, `${no} is on the page`);
  return [...row.matchAll(/<td\b[^>]*>(.*?)<\/td>/gs)].map((m) => m[1].replace(/<[^>]*>/g, '').trim());
}

test('access: without a known identity everything but the health check answers 401', async (t) => {
  const app = await start(t);
  for (const path of ['/api/me', '/api/requests', '/api/audit', '/calendar']) {
    refused(await app.http('GET', path), 401, 'unauthenticated');
    refused(await app.http('GET', path, 'A999'), 401, 'unauthenticated');
  }
  refused(await app.trySubmit(undefined, 'annual', '2026-03-09', '2026-03-09'), 401, 'unauthenticated');
  assert.equal((await app.http('GET', '/healthz')).status, 200);
});

test('access: employee list, reminders, audit and payroll file are for HR only', async (t) => {
  const app = await start(t);
  for (const path of ['/api/employees', '/api/reminders', '/api/audit', '/api/payroll/2026-02.csv']) {
    for (const no of ['A012', 'A008', 'A005', 'A001']) refused(await app.http('GET', path, no), 403, 'forbidden');
    assert.equal((await app.http('GET', path, 'A003')).status, 200, path);
  }
});

test('access: a request is visible to its owner, the direct manager and HR, and 404 for others', async (t) => {
  const app = await start(t);
  const { id } = await app.submit('A012', 'sick', '2026-03-09', '2026-03-09');
  for (const no of ['A012', 'A008', 'A003']) assert.equal((await app.get(`/api/requests/${id}`, no)).id, id);
  for (const no of ['A013', 'A017', 'A001']) {
    refused(await app.http('GET', `/api/requests/${id}`, no), 404, 'not_found');
  }
  refused(await app.http('GET', '/api/requests/99999', 'A002'), 404, 'not_found');
});

test('access: balances and request lists of others are for their manager and HR', async (t) => {
  const app = await start(t);
  const { id } = await app.submit('A012', 'sick', '2026-03-09', '2026-03-09');
  for (const no of ['A008', 'A003']) {
    assert.equal((await app.get('/api/balances?employee=A012', no)).employee_no, 'A012');
    assert.deepEqual(ids(await app.get('/api/requests?employee=A012', no)), [id]);
  }
  for (const no of ['A013', 'A017']) {
    refused(await app.http('GET', '/api/balances?employee=A012', no), 403, 'forbidden');
    refused(await app.http('GET', '/api/requests?employee=A012', no), 403, 'forbidden');
  }
});

test('access: the request list shows oneself by default and the whole company to HR, with filters', async (t) => {
  const app = await start(t);
  const march = await app.approved('A012', 'A008', 'annual', '2026-03-09', '2026-03-10');
  const april = await app.submit('A012', 'annual', '2026-04-13', '2026-04-14');
  const other = await app.submit('A018', 'annual', '2026-04-15', '2026-04-15');
  assert.deepEqual(ids(await app.get('/api/requests', 'A012')), [march.id, april.id]);
  assert.deepEqual(await app.get('/api/requests', 'A008'), []);
  assert.deepEqual(ids(await app.get('/api/requests', 'A002')), [march.id, april.id, other.id]);
  assert.deepEqual(ids(await app.get('/api/requests?status=pending_manager', 'A002')), [april.id, other.id]);
  assert.deepEqual(ids(await app.get('/api/requests?employee=A012&status=approved', 'A002')), [march.id]);
  assert.deepEqual(ids(await app.get('/api/requests?from=2026-04-01&to=2026-04-14', 'A002')), [april.id]);
  assert.deepEqual(ids(await app.get('/api/requests?to=2026-03-31', 'A002')), [march.id]);
});

test('access: own data and the employee list by team', async (t) => {
  const app = await start(t);
  includes(await app.get('/api/me', 'A012'), { no: 'A012', name: '鄭宇軒', team: '業務一組', is_hr: false });
  assert.equal((await app.get('/api/me', 'A003')).is_hr, true);
  assert.equal((await app.get('/api/employees', 'A002')).length, 60);
  const team = await app.get(`/api/employees?team=${encodeURIComponent('人資組')}`, 'A002');
  assert.deepEqual(team.map((e) => e.no), ['A002', 'A003', 'A004']);
});

test('holidays: the table of a year is readable by everyone and shows what HR added', async (t) => {
  const app = await start(t);
  await app.cli('holiday', 'add', '2026-08-14', '公司旅遊');
  const days = await app.get('/api/holidays?year=2026', 'A012');
  assert.ok(days.every((d) => /^2026-\d\d-\d\d$/.test(d.date) && d.name));
  const names = new Map(days.map((d) => [d.date, d.name]));
  assert.equal(names.get('2026-02-27'), '和平紀念日補假');
  assert.equal(names.get('2026-08-14'), '公司旅遊');
});

test('calendar: shows who is away on which day, approved and waiting', async (t) => {
  const app = await start(t);
  await app.approved('A012', 'A008', 'annual', '2026-03-06', '2026-03-09');
  await app.submit('A013', 'sick', '2026-03-31', '2026-04-01');
  await app.act('A014', await app.submit('A014', 'annual', '2026-03-10', '2026-03-10'), 'cancel');
  await app.act('A008', await app.submit('A015', 'annual', '2026-03-10', '2026-03-10'), 'reject', { note: '盤點' });
  const response = await app.http('GET', calendar(), 'A016'); // own team, this month
  assert.match(response.headers.get('content-type'), /^text\/html/);
  const html = response.bytes.toString('utf8');
  assert.ok(html.includes('鄭宇軒') && !html.includes('邱建宏'));
  const marked = (no, text) => cells(html, no).flatMap((cell, i) => (cell === text ? [i + 1] : []));
  assert.deepEqual(marked('A012', '休'), [6, 9]);
  assert.deepEqual(marked('A013', '待'), [31]);
  for (const no of ['A014', 'A015']) assert.deepEqual([...marked(no, '休'), ...marked(no, '待')], []);
});

test('calendar: shows neither the leave type nor the reason, not even to HR', async (t) => {
  const app = await start(t);
  for (const [no, type, name] of [['A012', 'sick', '病假'], ['A013', 'personal', '事假'], ['A014', 'official', '公假'], ['A015', 'annual', '特休']]) {
    await app.submit(no, type, '2026-03-09', '2026-03-09', { reason: '去醫院複診' });
    for (const viewer of ['A016', 'A008', 'A002']) {
      const html = await app.get(calendar('2026-03', '業務一組'), viewer);
      assert.ok(!html.includes(name) && !html.includes('複診') && !html.includes(type), `${name} for ${viewer}`);
    }
  }
});

test('calendar: own team, for managers also the teams of their reports, for HR all', async (t) => {
  const app = await start(t);
  const status = async (no, team) => (await app.http('GET', calendar('2026-03', team), no)).status;
  assert.equal(await status('A012', '業務一組'), 200);
  assert.equal(await status('A012', '業務二組'), 403);
  assert.equal(await status('A008', '業務二組'), 403);
  await app.cli('employee', 'update', 'A018', '--manager', 'A008');
  assert.equal(await status('A008', '業務二組'), 200);
  assert.equal(await status('A008', '客服組'), 403);
  for (const team of ['業務一組', '客服組', '管理部']) assert.equal(await status('A003', team), 200);
});

test('time: in test mode X-Test-Now counts for one request only and ?as= stands for the identity', async (t) => {
  const app = await start(t, { env: { LEAVE_NOW: '2026-03-04T10:00' } });
  app.now = '2026-03-02';
  assert.equal((await app.submit('A012', 'annual', '2026-03-09', '2026-03-09')).created_at, '2026-03-02T00:00:00');
  app.now = '';
  assert.equal((await app.submit('A012', 'annual', '2026-03-10', '2026-03-10')).created_at, '2026-03-04T10:00:00');
  assert.equal((await app.get('/api/me?as=A013')).no, 'A013');
});

test('time: without test mode LEAVE_NOW rules, and X-Test-Now and ?as= do nothing', async (t) => {
  const app = await start(t, { testMode: false, env: { LEAVE_NOW: '2026-03-04T10:00' } });
  app.now = '2026-04-01T09:00';
  assert.equal((await app.submit('A012', 'annual', '2026-03-09', '2026-03-09')).created_at, '2026-03-04T10:00:00');
  refused(await app.http('GET', '/api/me?as=A012'), 401, 'unauthenticated');
});
