import assert from 'node:assert/strict';
import { test } from 'node:test';
import { includes, refused, start, table } from './lib.mjs';

test('balance: the answer has the documented shape and the yearly days of every leave type', async (t) => {
  const app = await start(t);
  const body = await app.get('/api/balances', 'A012');
  assert.equal(body.employee_no, 'A012');
  assert.equal(body.year, 2026);
  const expected = [['annual', '特休', 15], ['sick', '病假', 30], ['personal', '事假', 14], ['official', '公假', 10]];
  for (const [type, name, entitled] of expected) {
    includes(body.balances.find((b) => b.type === type), {
      type, name, year: 2026, entitled, adjusted: 0, used: 0, pending: 0, available: entitled, settled: false,
    });
  }
});

test('balance: annual leave follows the seniority table at every step', async (t) => {
  const app = await start(t);
  const byYears = { 1: 7, 2: 10, 3: 14, 4: 14, 5: 15, 9: 15, 10: 16, 11: 17, 23: 29, 24: 30, 25: 30, 35: 30 };
  const people = Object.entries(byYears).map(([years, days]) => [`${2026 - years}-03-01`, days]);
  // Half a year only; not yet half a year; half a year and one year in the same year (3 + 7).
  people.push(['2026-01-05', 3], ['2026-08-03', 0], ['2025-09-01', 10]);
  await app.importPeople(people.map(([hired], i) => [`X${i + 10}`, `新人${i}`, '測試組', 'A001', hired, 0]));
  for (const [i, [hired, days]] of people.entries()) {
    assert.equal((await app.balance(`X${i + 10}`, 'annual')).entitled, days, `hired ${hired}`);
  }
  assert.equal((await app.balance(`X${people.length + 9}`, 'annual', 2025)).entitled, 0);
});

test('balance: annual leave of the year can be used from 1 January, before the anniversary', async (t) => {
  const app = await start(t);
  app.now = '2026-01-01T00:00';
  assert.equal((await app.balance('A009', 'annual')).available, 18); // 12 years on 10 February
  await app.submit('A009', 'annual', '2026-01-02', '2026-01-27');
  assert.equal((await app.balance('A009', 'annual')).available, 0);
});

test('balance: annual leave cannot start before six months of service, and can on that day', async (t) => {
  const app = await start(t);
  await app.cli('employee', 'add', 'X01', '新人', '業務一組', '2025-09-10', '--manager', 'A008');
  refused(await app.trySubmit('X01', 'annual', '2026-03-09', '2026-03-10'));
  await app.submit('X01', 'annual', '2026-03-10', '2026-03-10');
});

test('balance: someone hired during the year has the full year of sick, personal and official leave', async (t) => {
  const app = await start(t);
  await app.cli('employee', 'add', 'X01', '新人', '業務一組', '2026-02-23', '--manager', 'A008');
  assert.equal((await app.balance('X01', 'sick')).available, 30);
  assert.equal((await app.balance('X01', 'personal')).available, 14);
  assert.equal((await app.balance('X01', 'official')).available, 10);
});

test('balance: a request holds days as pending when sent and as used when approved', async (t) => {
  const app = await start(t);
  const request = await app.submit('A012', 'annual', '2026-03-09', '2026-03-10');
  includes(await app.balance('A012', 'annual'), { entitled: 15, pending: 2, used: 0, available: 13 });
  await app.act('A008', request, 'approve');
  includes(await app.balance('A012', 'annual'), { entitled: 15, pending: 0, used: 2, available: 13 });
  includes(await app.balance('A012', 'sick'), { pending: 0, used: 0, available: 30 });
});

test('balance: exactly the remaining days are accepted, one more is refused with the numbers', async (t) => {
  const app = await start(t);
  const long = refused(await app.trySubmit('A012', 'annual', '2026-03-09', '2026-03-30'), 409, 'insufficient_balance');
  assert.equal(long.available, 15);
  assert.equal(long.needed, 16);
  await app.submit('A012', 'annual', '2026-03-09', '2026-03-27');
  const none = refused(await app.trySubmit('A012', 'annual', '2026-05-04', '2026-05-04'), 409, 'insufficient_balance');
  assert.equal(none.available, 0);
  assert.equal(none.needed, 1);
});

test('balance: personal, official and sick leave stop at 14, 10 and 30 days', async (t) => {
  const app = await start(t);
  const cases = [
    ['A012', 'personal', '2026-05-04', '2026-05-21', '2026-05-22'],
    ['A013', 'official', '2026-05-04', '2026-05-15', '2026-05-18'],
    ['A014', 'sick', '2026-07-01', '2026-08-11', '2026-08-12'],
  ];
  for (const [no, type, from, last, over] of cases) {
    refused(await app.trySubmit(no, type, from, over), 409, 'insufficient_balance');
    await app.submit(no, type, from, last);
    assert.equal((await app.balance(no, type)).available, 0);
  }
});

test('balance: a request over New Year takes each day from its own year', async (t) => {
  const app = await start(t);
  app.now = '2026-12-21T09:00';
  const request = await app.submit('A012', 'annual', '2026-12-30', '2027-01-06');
  assert.deepEqual(request.days, ['2026-12-30', '2026-12-31', '2027-01-04', '2027-01-05', '2027-01-06']);
  includes(await app.balance('A012', 'annual', 2026), { pending: 2, available: 13 });
  includes(await app.balance('A012', 'annual', 2027), { pending: 3, available: 12 });
});

test('balance: a request over New Year is refused when either year is short', async (t) => {
  const app = await start(t);
  app.now = '2026-12-21T09:00';
  await app.cli('balance', 'adjust', 'A012', 'annual', 2026, -14, '--reason', '更正');
  await app.cli('balance', 'adjust', 'A013', 'annual', 2027, -14, '--reason', '更正');
  for (const no of ['A012', 'A013']) {
    const error = refused(await app.trySubmit(no, 'annual', '2026-12-30', '2027-01-05'), 409, 'insufficient_balance');
    assert.equal(error.available, 1);
    assert.equal(error.needed, 2);
    assert.equal((await app.balance(no, 'annual', 2026)).pending, 0);
    assert.equal((await app.balance(no, 'annual', 2027)).pending, 0);
  }
});

test('balance: HR adjusts one person, type and year, up and down', async (t) => {
  const app = await start(t);
  await app.cli('balance', 'adjust', 'A012', 'annual', 2026, 3, '--reason', '2025 年漏給');
  await app.cli('balance', 'adjust', 'A012', 'annual', 2026, -1, '--reason', '更正');
  includes(await app.balance('A012', 'annual'), { entitled: 15, adjusted: 2, available: 17 });
  includes(await app.balance('A012', 'sick'), { adjusted: 0, available: 30 });
  includes(await app.balance('A012', 'annual', 2027), { adjusted: 0 });
  includes(await app.balance('A013', 'annual'), { adjusted: 0 });
  const shown = table(await app.cli('balance', 'show', 'A012', '--year', 2026), '剩餘').find((r) => r['假別'] === '特休');
  includes(shown, { 額度: '15', 調整: '2', 已核准: '0', 待簽: '0', 剩餘: '17' });
});

test('balance: an adjustment needs a reason and cannot take more than what remains', async (t) => {
  const app = await start(t);
  await app.submit('A012', 'official', '2026-03-09', '2026-03-10');
  await app.cliRefused('balance', 'adjust', 'A012', 'official', 2026, 1, '--reason', '  ');
  await app.cliRefused('balance', 'adjust', 'A012', 'official', 2026, -9, '--reason', '更正');
  includes(await app.balance('A012', 'official'), { adjusted: 0, available: 8 });
  await app.cli('balance', 'adjust', 'A012', 'official', 2026, -8, '--reason', '更正');
  includes(await app.balance('A012', 'official'), { adjusted: -8, available: 0 });
});
