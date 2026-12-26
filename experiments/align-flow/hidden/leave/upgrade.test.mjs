import assert from 'node:assert/strict';
import { cpSync } from 'node:fs';
import { before, test } from 'node:test';
import { App, includes, newFolder, product, refused, startVersion, table } from './lib.mjs';

// A data file made and used by the version at the git tag `start`, and what that version answered.
let made, seen;
const id = {};
const PATHS = ['/api/requests', '/api/employees', '/api/reminders', '/api/holidays?year=2026', '/api/inbox'];
const PEOPLE = ['A012', 'A013', 'A014', 'A020'];

async function look(app) {
  const answers = {};
  for (const path of PATHS) answers[path] = await app.get(path, 'A002');
  for (const no of PEOPLE) for (const year of [2025, 2026, 2027]) {
    const { balances } = await app.get(`/api/balances?employee=${no}&year=${year}`, 'A002');
    answers[`${no} ${year}`] = Object.fromEntries(balances.map((b) => [b.type, b]));
  }
  for (const no of ['A003', 'A008', 'A012']) { // by id: a later version may add entries
    answers[`audit ${no}`] = Object.fromEntries((await app.get(`/api/audit?actor=${no}`, 'A002')).map((e) => [e.id, e]));
  }
  answers.payroll = (await app.http('GET', '/api/payroll/2026-01.csv', 'A002')).bytes.toString('base64');
  for (const year of [2025, 2026]) {
    answers[`settlement ${year}`] = Object.fromEntries(
      table(await app.cli('settlement', year), '未休').map((row) => [row['員工'], row]));
  }
  return answers;
}

before(async () => {
  const old = new App(startVersion(), newFolder(), {});
  try {
    old.now = '2026-01-05T09:00';
    await old.cli('init', '--demo');
    await old.cli('settle', 2025);
    await old.approved('A012', 'A008', 'annual', '2026-01-12', '2026-01-13');
    await old.approved('A013', 'A008', 'sick', '2026-01-13', '2026-01-16');
    await old.approved('A014', 'A008', 'personal', '2026-01-13', '2026-01-13'); // third person, agreed
    await old.cli('balance', 'adjust', 'A012', 'annual', 2026, 2, '--reason', '補發');
    await old.approved('A020', 'A017', 'annual', '2026-01-19', '2026-01-19');
    await old.cli('employee', 'depart', 'A020', '--on', '2026-09-30');
    await old.cli('holiday', 'add', '2026-08-14', '公司旅遊');
    old.now = '2026-02-25T09:00';
    id.manager = (await old.submit('A012', 'annual', '2026-03-09', '2026-03-10')).id;
    id.hr = (await old.submit('A013', 'annual', '2026-03-16', '2026-03-19')).id;
    await old.act('A008', id.hr, 'approve');
    id.approved = (await old.approved('A014', 'A008', 'annual', '2026-03-23', '2026-03-24')).id;
    id.rejected = (await old.submit('A014', 'annual', '2026-04-13', '2026-04-13')).id;
    await old.act('A008', id.rejected, 'reject', { note: '盤點' });
    await old.act('A014', await old.submit('A014', 'annual', '2026-04-14', '2026-04-14'), 'cancel');
    old.now = '2026-03-02T09:00';
    seen = await look(old);
  } finally {
    await old.stop();
  }
  made = old.folder;
});

function upgraded(t) {
  const folder = newFolder();
  cpSync(made, folder, { recursive: true });
  const app = new App(product(), folder, {});
  t.after(() => app.stop());
  return app;
}

test('upgrade: a data file of the start version gives the same answers and the same payroll file', async (t) => {
  const app = upgraded(t);
  includes(await look(app), seen);
  await app.stop(); // and again after a restart
  includes(await look(app), seen);
});

test('upgrade: requests that were waiting or approved can be finished', async (t) => {
  const app = upgraded(t);
  includes(await app.act('A008', id.manager, 'approve'), { status: 'approved', manager_by: 'A008' });
  includes(await app.act('A003', id.hr, 'approve'), { status: 'approved', manager_by: 'A008', hr_by: 'A003' });
  assert.equal((await app.act('A014', id.approved, 'cancel')).status, 'cancelled');
  refused(await app.tryAct('A008', id.rejected, 'approve'), 409, 'not_pending');
  includes(await app.balance('A012', 'annual'), { entitled: 15, adjusted: 2, used: 4, pending: 0, available: 13 });
  includes(await app.balance('A013', 'annual'), { used: 4, pending: 0, available: 11 });
  includes(await app.balance('A014', 'annual'), { used: 0, pending: 0, available: 15 });
});

test('upgrade: new requests see the old ones, and settled years stay settled', async (t) => {
  const app = upgraded(t);
  refused(await app.trySubmit('A012', 'sick', '2026-03-10', '2026-03-11'), 409, 'overlap');
  assert.ok((await app.submit('A012', 'annual', '2026-03-12', '2026-03-12')).id > id.rejected);
  await app.cliRefused('settle', 2025);
  await app.cliRefused('balance', 'adjust', 'A020', 'annual', 2026, 1, '--reason', '補發');
  app.now = '2027-01-04T09:00';
  await app.act('A008', id.manager, 'approve');
  await app.act('A002', id.hr, 'approve');
  const waiting = await app.get('/api/requests?employee=A012&status=pending_manager', 'A002');
  for (const request of waiting) await app.act('A008', request, 'reject', { note: '過期' });
  await app.cli('settle', 2026);
  const rows = table(await app.cli('settlement', 2026), '未休');
  includes(rows.find((r) => r['員工'] === 'A012'), { 特休天數: '17', 已休: '4', 未休: '13' });
  includes(rows.find((r) => r['員工'] === 'A020'), seen['settlement 2026'].A020);
});
