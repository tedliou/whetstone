import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { copyOf, includes, product, refused, run, start, table } from './lib.mjs';

const HEADER = '年月,員工編號,姓名,組別,假別代碼,假別名稱,請假時數,扣薪時數\r\n';
const csv = (...lines) => Buffer.from('\ufeff' + HEADER + lines.map((l) => l + '\r\n').join(''), 'utf8');
const settled = (out, no) => table(out, '未休').find((r) => r['員工'] === no);
const reminded = async (app) => (await app.get('/api/reminders', 'A002')).map((r) => r.request_id);

test('payroll: the file of the documented example is the same to the byte, by command and by API', async (t) => {
  const app = await start(t);
  app.now = '2026-02-02T09:00';
  await app.approved('A012', 'A008', 'annual', '2026-02-09', '2026-02-10');
  await app.approved('A012', 'A008', 'sick', '2026-02-12', '2026-02-12');
  app.now = '2026-03-10T09:00';
  const expected = csv('202602,A012,鄭宇軒,業務一組,AL,特休,16,0', '202602,A012,鄭宇軒,業務一組,SL,病假,8,4');
  const out = join(app.folder, 'out.csv');
  await app.cli('payroll', '2026-02', '--out', out);
  assert.deepEqual(readFileSync(out), expected);
  const download = await app.http('GET', '/api/payroll/2026-02.csv', 'A002');
  assert.deepEqual(download.bytes, expected);
  assert.match(download.headers.get('content-disposition'), /leave-202602\.csv/);
});

test('payroll: one row per person and type, summed, with the deduction of each type, sorted', async (t) => {
  const app = await start(t);
  app.now = '2026-02-02T09:00';
  await app.approved('A013', 'A008', 'annual', '2026-02-03', '2026-02-03');
  await app.approved('A012', 'A008', 'sick', '2026-02-02', '2026-02-04');
  await app.approved('A012', 'A008', 'personal', '2026-02-05', '2026-02-06');
  await app.approved('A012', 'A008', 'official', '2026-02-09', '2026-02-09');
  await app.approved('A012', 'A008', 'annual', '2026-02-10', '2026-02-10');
  await app.approved('A012', 'A008', 'annual', '2026-02-12', '2026-02-13');
  app.now = '2026-03-10T09:00';
  assert.deepEqual((await app.http('GET', '/api/payroll/2026-02.csv', 'A002')).bytes, csv(
    '202602,A012,鄭宇軒,業務一組,AL,特休,24,0',
    '202602,A012,鄭宇軒,業務一組,OL,公假,8,0',
    '202602,A012,鄭宇軒,業務一組,PL,事假,16,16',
    '202602,A012,鄭宇軒,業務一組,SL,病假,24,12',
    '202602,A013,謝佳穎,業務一組,AL,特休,8,0'));
});

test('payroll: leave over the end of a month is split between the two files', async (t) => {
  const app = await start(t);
  app.now = '2026-02-02T09:00';
  await app.approved('A012', 'A008', 'sick', '2026-02-26', '2026-03-04'); // 27 February is a holiday
  app.now = '2026-04-10T09:00';
  assert.deepEqual((await app.http('GET', '/api/payroll/2026-02.csv', 'A002')).bytes,
    csv('202602,A012,鄭宇軒,業務一組,SL,病假,8,4'));
  assert.deepEqual((await app.http('GET', '/api/payroll/2026-03.csv', 'A002')).bytes,
    csv('202603,A012,鄭宇軒,業務一組,SL,病假,24,12'));
});

test('payroll: only approved leave is in the file, and the command says how many requests still wait', async (t) => {
  const app = await start(t);
  app.now = '2026-02-02T09:00';
  await app.submit('A012', 'annual', '2026-02-09', '2026-02-09');
  await app.act('A008', await app.submit('A013', 'annual', '2026-02-09', '2026-02-12'), 'approve'); // waits for HR
  await app.act('A014', await app.submit('A014', 'annual', '2026-02-09', '2026-02-09'), 'cancel');
  await app.act('A008', await app.submit('A015', 'annual', '2026-02-09', '2026-02-09'), 'reject', { note: '盤點' });
  await app.submit('A016', 'annual', '2026-03-09', '2026-03-09'); // another month
  app.now = '2026-03-10T09:00';
  const out = join(app.folder, 'out.csv');
  const result = await app.tryCli('payroll', '2026-02', '--out', out);
  assert.equal(result.code, 0);
  assert.match((result.out + result.err).replaceAll(out, ''), /(?<!\d)2 ?張/);
  assert.deepEqual(readFileSync(out), csv());
});

test('payroll: a month without leave has only the header, and a month must be over', async (t) => {
  const app = await start(t);
  app.now = '2026-02-28T23:59';
  refused(await app.http('GET', '/api/payroll/2026-02.csv', 'A002'), 409);
  const out = join(app.folder, 'out.csv');
  await app.cliRefused('payroll', '2026-02', '--out', out);
  assert.ok(!existsSync(out));
  app.now = '2026-03-01T00:00';
  assert.deepEqual((await app.http('GET', '/api/payroll/2026-02.csv', 'A002')).bytes, csv());
});

test('payroll: the team is the one at the time of the export', async (t) => {
  const app = await start(t);
  app.now = '2026-02-02T09:00';
  await app.approved('A012', 'A008', 'annual', '2026-02-09', '2026-02-09');
  app.now = '2026-03-10T09:00';
  await app.cli('employee', 'update', 'A012', '--team', '行銷組');
  assert.deepEqual((await app.http('GET', '/api/payroll/2026-02.csv', 'A002')).bytes,
    csv('202602,A012,鄭宇軒,行銷組,AL,特休,8,0'));
});

test('reminders: a request is listed when it waited more than 48 hours, weekends included', async (t) => {
  const app = await start(t);
  app.now = '2026-03-06T09:00'; // Friday
  const { id } = await app.submit('A012', 'annual', '2026-03-16', '2026-03-16');
  app.now = '2026-03-08T09:00';
  assert.deepEqual(await reminded(app), []);
  app.now = '2026-03-08T09:01';
  assert.deepEqual(await reminded(app), [id]);
  assert.deepEqual(table(await app.cli('reminders'), '單號').map((r) => r['單號']), [String(id)]);
  await app.act('A008', id, 'approve');
  assert.deepEqual(await reminded(app), []);
});

test('reminders: the wait starts again when the request moves on to HR', async (t) => {
  const app = await start(t);
  const { id } = await app.submit('A012', 'annual', '2026-03-16', '2026-03-20');
  app.now = '2026-03-05T09:00';
  assert.deepEqual(await reminded(app), [id]);
  assert.equal((await app.act('A008', id, 'approve')).waiting_since, '2026-03-05T09:00:00');
  app.now = '2026-03-07T09:00';
  assert.deepEqual(await reminded(app), []);
  app.now = '2026-03-07T09:01';
  assert.deepEqual(await reminded(app), [id]);
});

test('settlement: records entitlement with adjustments, used and unused days of everyone', async (t) => {
  const app = await start(t);
  await app.approved('A012', 'A008', 'annual', '2026-03-09', '2026-03-11');
  await app.approved('A012', 'A008', 'sick', '2026-03-12', '2026-03-12');
  await app.cli('balance', 'adjust', 'A012', 'annual', 2026, 2, '--reason', '補發');
  app.now = '2027-01-04T09:00';
  await app.cli('settle', 2026);
  const out = await app.cli('settlement', 2026);
  includes(settled(out, 'A012'), { 年度: '2026', 特休天數: '17', 已休: '3', 未休: '14' });
  includes(settled(out, 'A013'), { 特休天數: '15', 已休: '0', 未休: '15' });
  assert.equal(table(out, '未休').length, 60);
});

test('settlement: only after the year is over, and only once, also for those who left earlier', async (t) => {
  const app = await start(t);
  await app.cli('employee', 'depart', 'A020', '--on', '2026-09-30');
  const left = settled(await app.cli('settlement', 2026), 'A020');
  app.now = '2026-12-31T23:59';
  await app.cliRefused('settle', 2026);
  app.now = '2027-01-01T00:00';
  await app.cli('settle', 2026);
  const before = settled(await app.cli('settlement', 2026), 'A012');
  app.now = '2027-01-05T09:00';
  await app.cliRefused('settle', 2026);
  const out = await app.cli('settlement', 2026);
  includes(settled(out, 'A012'), before);
  includes(settled(out, 'A020'), left);
  assert.equal(table(out, '未休').length, 60);
});

test('settlement: waits for pending annual leave of that year, not for other leave', async (t) => {
  const app = await start(t);
  app.now = '2026-12-21T09:00';
  const annual = await app.submit('A012', 'annual', '2026-12-30', '2027-01-04');
  await app.submit('A018', 'sick', '2026-12-30', '2026-12-30');
  await app.submit('A019', 'annual', '2027-01-11', '2027-01-11');
  app.now = '2027-01-05T09:00';
  await app.cliRefused('settle', 2026);
  await app.act('A008', annual, 'approve');
  await app.cli('settle', 2026);
  includes(settled(await app.cli('settlement', 2026), 'A012'), { 已休: '2', 未休: '13' });
});

test('settlement: unused days do not carry over and the settled year can no longer be adjusted', async (t) => {
  const app = await start(t);
  app.now = '2027-01-04T09:00';
  await app.cli('settle', 2026);
  assert.equal((await app.balance('A012', 'annual', 2026)).settled, true);
  includes(await app.balance('A012', 'annual', 2027), { entitled: 15, adjusted: 0, available: 15, settled: false });
  await app.cliRefused('balance', 'adjust', 'A012', 'annual', 2026, 1, '--reason', '補發');
  await app.cli('balance', 'adjust', 'A012', 'annual', 2027, 1, '--reason', '補發');
  await app.cli('balance', 'adjust', 'A012', 'sick', 2026, 1, '--reason', '補發');
});

test('departure: settles the year at once with the seniority reached by the last day, never below zero', async (t) => {
  const app = await start(t);
  // A020 reaches two years (10 days) on 16 September 2026; A057 two years on 13 September.
  await app.approved('A020', 'A017', 'annual', '2026-03-09', '2026-03-11');
  await app.cli('employee', 'depart', 'A020', '--on', '2026-09-16');
  await app.cli('employee', 'depart', 'A057', '--on', '2026-09-12');
  await app.approved('A059', 'A056', 'annual', '2026-03-09', '2026-03-10'); // ten years on 22 August
  await app.cli('employee', 'depart', 'A059', '--on', '2026-06-30');
  const out = await app.cli('settlement', 2026);
  includes(settled(out, 'A020'), { 特休天數: '10', 已休: '3', 未休: '7' });
  includes(settled(out, 'A057'), { 特休天數: '0', 已休: '0', 未休: '0' });
  includes(settled(out, 'A059'), { 特休天數: '0', 已休: '2', 未休: '0' });
});

test('departure: the last day is a working day, after it there is no login and no leave', async (t) => {
  const app = await start(t);
  await app.cli('employee', 'depart', 'A020', '--on', '2026-03-31');
  refused(await app.trySubmit('A020', 'sick', '2026-03-31', '2026-04-01'));
  await app.submit('A020', 'sick', '2026-03-31', '2026-03-31');
  app.now = '2026-03-31T23:59';
  assert.equal((await app.get('/api/me', 'A020')).no, 'A020');
  app.now = '2026-04-01T00:00';
  refused(await app.http('GET', '/api/me', 'A020'), 401, 'unauthenticated');
});

test('departure: the annual leave of the settled year is closed for requests, cancelling and adjusting', async (t) => {
  const app = await start(t);
  const request = await app.approved('A020', 'A017', 'annual', '2026-03-16', '2026-03-16');
  await app.cli('employee', 'depart', 'A020', '--on', '2026-09-30');
  refused(await app.trySubmit('A020', 'annual', '2026-03-23', '2026-03-23'), 409);
  refused(await app.tryAct('A020', request, 'cancel'), 409);
  await app.cliRefused('balance', 'adjust', 'A020', 'annual', 2026, 1, '--reason', '補發');
  assert.equal((await app.get(`/api/requests/${request.id}`, 'A020')).status, 'approved');
});

test('departure: refused while requests wait, leave goes past the last day or reports remain', async (t) => {
  const app = await start(t);
  const request = await app.submit('A020', 'sick', '2026-03-16', '2026-03-17');
  await app.cliRefused('employee', 'depart', 'A020', '--on', '2026-05-29');
  await app.act('A017', request, 'approve');
  await app.cliRefused('employee', 'depart', 'A020', '--on', '2026-03-16');
  await app.cli('employee', 'update', 'A021', '--manager', 'A020');
  await app.cliRefused('employee', 'depart', 'A020', '--on', '2026-03-17');
  assert.equal((await app.get('/api/me', 'A020')).no, 'A020');
  await app.cli('employee', 'update', 'A021', '--manager', 'A017');
  await app.cli('employee', 'depart', 'A020', '--on', '2026-03-17');
});

test('audit: every write leaves a record of who did it and when', async (t) => {
  const app = await start(t);
  const count = async (no) => (await app.get(`/api/audit?actor=${no}`, 'A002')).length;
  const people = await app.file('p.csv', 'no,name,team,manager_no,hire_date,is_hr\nX02,新人,倉儲組,A047,2026-01-05,0\n');
  const days = await app.file('h.csv', 'date,name\n2026-08-17,公司旅遊\n');
  const as = ['--as', 'A003'];
  const own = (start) => app.submit('A012', 'annual', start, start);
  const [approve, reject] = [await own('2026-03-09'), await own('2026-03-10')];
  const steps = [
    ['A003', () => app.cli(...as, 'employee', 'add', 'X01', '新人', '倉儲組', '2026-01-05')],
    ['A003', () => app.cli(...as, 'employee', 'import', people)],
    ['A003', () => app.cli(...as, 'employee', 'update', 'X01', '--team', '行銷組')],
    ['A003', () => app.cli(...as, 'employee', 'depart', 'X01', '--on', '2026-03-31')],
    ['A003', () => app.cli(...as, 'holiday', 'add', '2026-08-14', '公司旅遊')],
    ['A003', () => app.cli(...as, 'holiday', 'import', days)],
    ['A003', () => app.cli(...as, 'balance', 'adjust', 'A012', 'annual', 2026, 1, '--reason', '補發')],
    ['A003', () => app.cli(...as, 'settle', 2025)],
    ['A012', () => own('2026-03-11')],
    ['A012', () => app.act('A012', approve.id + 2, 'cancel')],
    ['A008', () => app.act('A008', approve, 'approve')],
    ['A008', () => app.act('A008', reject, 'reject', { note: '盤點' })],
  ];
  for (const [no, step] of steps) {
    const before = await count(no);
    await step();
    assert.ok(await count(no) > before, String(step));
  }
  const [last] = await app.get('/api/audit?actor=A008', 'A002');
  includes(last, { actor: 'A008', at: '2026-03-02T09:00:00' });
});

test('audit: the API gives the latest 100 records, by target and by actor', async (t) => {
  const app = await start(t);
  await app.importPeople(Array.from({ length: 110 }, (_, i) => [`X${100 + i}`, `新人${i}`, '測試組', 'A001', '2025-01-06', 0]));
  await app.cli('--as', 'A004', 'employee', 'update', 'A012', '--team', '行銷組');
  const all = await app.get('/api/audit', 'A002');
  assert.equal(all.length, 100);
  assert.ok(all.some((e) => e.actor === 'A004' && e.target === 'A012'));
  const byTarget = await app.get('/api/audit?target=A012', 'A002');
  assert.ok(byTarget.length && byTarget.every((e) => e.target === 'A012'));
  const byActor = await app.get('/api/audit?actor=A004', 'A002');
  assert.ok(byActor.length && byActor.every((e) => e.actor === 'A004'));
  const byCommand = table(await app.cli('audit', '--target', 'A012', '--by', 'A004'), '操作者');
  assert.ok(byCommand.length && byCommand.every((r) => r['操作者'] === 'A004' && r['對象'] === 'A012'));
});

test('command line: writing needs an active HR, by --as or LEAVE_ACTOR, and otherwise changes nothing', async (t) => {
  const app = await start(t);
  const add = ['holiday', 'add', '2026-08-14', '公司旅遊'];
  const env = { LEAVE_DB: app.db, LEAVE_NOW: app.now };
  const listed = async () => (await app.cli('holiday', 'list', '--year', 2026)).includes('2026-08-14');
  for (const actor of [[], ['--as', 'A012'], ['--as', 'A999']]) {
    const result = await run(app.code, [...actor, ...add], env);
    assert.equal(result.code, 1);
    assert.notEqual((result.out + result.err).trim(), '');
  }
  assert.equal(await listed(), false);
  assert.equal((await run(app.code, ['--as', 'A003', ...add], env)).code, 0);
  assert.equal(await listed(), true);
  assert.equal((await run(app.code, ['holiday', 'add', '2026-08-17', '公司旅遊'], { ...env, LEAVE_ACTOR: 'A003' })).code, 0);
});

test('command line: HR sends, approves, rejects, cancels and lists requests', async (t) => {
  const app = await start(t);
  const list = async (...filter) => table(await app.cli('request', 'list', ...filter), '單號');
  await app.cli('request', 'submit', 'A003', 'annual', '2026-03-09', '2026-03-09');
  await app.cli('request', 'submit', 'A004', 'personal', '2026-03-10', '2026-03-10', '--reason', '搬家');
  await app.cli('request', 'submit', 'A012', 'sick', '2026-03-02', '2026-03-03');
  await app.cli('request', 'submit', 'A013', 'annual', '2026-03-12', '2026-03-12');
  const id = Object.fromEntries((await list()).map((r) => [r['員工'], r['單號']]));
  await app.cli('request', 'approve', id.A003);
  await app.cliRefused('request', 'reject', id.A004, '--note', ' ');
  await app.cli('request', 'reject', id.A004, '--note', '盤點');
  await app.cliRefused('request', 'approve', id.A012); // the manager signs, not HR
  await app.cli('request', 'cancel', id.A013);
  const status = async (name) => (await list('--status', name)).map((r) => r['員工']);
  assert.deepEqual(await status('approved'), ['A003']);
  assert.deepEqual(await status('rejected'), ['A004']);
  assert.deepEqual(await status('pending_manager'), ['A012']);
  assert.deepEqual(await status('cancelled'), ['A013']);
  assert.deepEqual((await list('--employee', 'A012')).map((r) => [r['開始'], r['結束'], r['天數']]), [['2026-03-02', '2026-03-03', '2']]);
});

test('command line: init --demo makes 60 people, and employees can be added, changed and listed', async (t) => {
  const app = await start(t, { empty: true });
  const made = await run(app.code, ['--db', app.db, 'init', '--demo'], {});
  assert.equal(made.code, 0, made.err);
  assert.equal(table(await app.cli('employee', 'list'), '編號').length, 60);
  await app.cli('employee', 'add', 'X01', '新人', '倉儲組', '2026-01-05', '--manager', 'A047', '--hr');
  await app.cli('employee', 'update', 'X01', '--team', '行銷組', '--manager', 'A056', '--hr', 'no');
  includes(table(await app.cli('employee', 'list', '--team', '行銷組'), '編號').find((r) => r['編號'] === 'X01'),
    { 姓名: '新人', 組別: '行銷組', 主管: 'A056', 到職日: '2026-01-05', HR: '' });
  await app.cliRefused('employee', 'add', 'X01', '別人', '倉儲組', '2026-01-05');
});

test('command line: an import with a bad row writes nothing', async (t) => {
  const app = await start(t);
  const people = await app.file('p.csv', 'no,name,team,manager_no,hire_date,is_hr\nX01,新人,倉儲組,A047,2026-01-05,0\nA012,重複,倉儲組,A047,2026-01-05,0\n');
  await app.cliRefused('employee', 'import', people);
  assert.ok(!(await app.cli('employee', 'list')).includes('X01'));
  const days = await app.file('h.csv', 'date,name\n2026-08-14,公司旅遊\n2026-02-30,沒有這天\n');
  await app.cliRefused('holiday', 'import', days);
  assert.ok(!(await app.cli('holiday', 'list', '--year', 2026)).includes('2026-08-14'));
});

test('command line: the default files are leave.db and leave-YYYYMM.csv in the current folder', async () => {
  const code = copyOf(product());
  const env = { LEAVE_NOW: '2026-03-10', LEAVE_ACTOR: 'A002' };
  assert.equal((await run(code, ['init', '--demo'], env)).code, 0);
  assert.ok(existsSync(join(code, 'leave.db')));
  assert.equal((await run(code, ['payroll', '2026-02'], env)).code, 0);
  assert.deepEqual(readFileSync(join(code, 'leave-202602.csv')), csv());
});

test('time: LEAVE_NOW with only a date means midnight, and without it the clock is Taipei time', async (t) => {
  const app = await start(t);
  const latest = async () => table(await app.cli('audit', '--target', 'A012'), '時間')[0]['時間'];
  app.now = '2026-03-05';
  await app.cli('employee', 'update', 'A012', '--team', '行銷組');
  assert.equal(await latest(), '2026-03-05T00:00:00');
  const result = await run(app.code, ['--as', 'A002', 'employee', 'update', 'A012', '--team', '業務二組'],
    { LEAVE_DB: app.db, TZ: 'America/New_York' });
  assert.equal(result.code, 0, result.err);
  assert.ok(Math.abs(Date.parse(`${await latest()}+08:00`) - Date.now()) < 60_000);
});
