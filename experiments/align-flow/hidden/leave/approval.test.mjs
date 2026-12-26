import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ids, includes, refused, start } from './lib.mjs';

test('approval: three workdays are approved by the manager alone, also over a weekend', async (t) => {
  const app = await start(t);
  const request = await app.submit('A012', 'annual', '2026-03-06', '2026-03-10');
  assert.equal(request.day_count, 3);
  includes(await app.act('A008', request, 'approve', { note: '祝順利' }),
    { status: 'approved', manager_by: 'A008', hr_by: null, team_override: false, note: '祝順利' });
});

test('approval: four workdays need the manager and then any HR', async (t) => {
  const app = await start(t);
  const request = await app.submit('A012', 'sick', '2026-03-09', '2026-03-12');
  includes(await app.act('A008', request, 'approve'), { status: 'pending_hr', manager_by: 'A008', hr_by: null });
  refused(await app.tryAct('A008', request, 'approve'), 403, 'forbidden');
  includes(await app.act('A004', request, 'approve'), { status: 'approved', manager_by: 'A008', hr_by: 'A004' });
});

test('approval: someone without a manager goes straight to HR', async (t) => {
  const app = await start(t);
  for (const [first, last] of [['2026-03-09', '2026-03-09'], ['2026-03-16', '2026-03-20']]) {
    const request = await app.submit('A001', 'annual', first, last);
    assert.equal(request.status, 'pending_hr');
    includes(await app.act('A002', request, 'approve'), { status: 'approved', manager_by: null, hr_by: 'A002' });
  }
});

test('approval: nobody signs their own request, HR included', async (t) => {
  const app = await start(t);
  const manager = await app.submit('A008', 'annual', '2026-03-09', '2026-03-09');
  refused(await app.tryAct('A008', manager, 'approve'), 403, 'forbidden');
  const hr = await app.submit('A003', 'annual', '2026-03-09', '2026-03-12');
  refused(await app.tryAct('A003', hr, 'approve'), 403, 'forbidden');
  await app.act('A002', hr, 'approve');
  refused(await app.tryAct('A003', hr, 'approve'), 403, 'forbidden');
  refused(await app.tryAct('A003', hr, 'reject', { note: '不行' }), 403, 'forbidden');
  assert.equal((await app.act('A004', hr, 'approve')).status, 'approved');
});

test('approval: the manager step belongs to the direct manager only', async (t) => {
  const app = await start(t);
  const request = await app.submit('A012', 'annual', '2026-03-09', '2026-03-09');
  for (const no of ['A002', 'A001', 'A017', 'A013']) { // HR, manager's manager, other manager, colleague
    refused(await app.tryAct(no, request, 'approve'), no === 'A002' ? 403 : undefined);
    refused(await app.tryAct(no, request, 'reject', { note: '不行' }), no === 'A002' ? 403 : undefined);
  }
  assert.equal((await app.get(`/api/requests/${request.id}`, 'A012')).status, 'pending_manager');
});

test('approval: rejecting needs a reason and gives the days back at either step', async (t) => {
  const app = await start(t);
  const short = await app.submit('A012', 'annual', '2026-03-09', '2026-03-10');
  for (const body of [{}, { note: '' }, { note: '  ' }]) {
    refused(await app.tryAct('A008', short, 'reject', body), 400, 'reason_required');
  }
  includes(await app.act('A008', short, 'reject', { note: '當週盤點' }), { status: 'rejected', note: '當週盤點' });
  const long = await app.submit('A012', 'annual', '2026-03-09', '2026-03-13');
  await app.act('A008', long, 'approve');
  assert.equal((await app.act('A002', long, 'reject', { note: '人力不足' })).status, 'rejected');
  includes(await app.balance('A012', 'annual'), { used: 0, pending: 0, available: 15 });
});

test('approval: a decided request cannot be decided again, and the days count once', async (t) => {
  const app = await start(t);
  const approved = await app.approved('A012', 'A008', 'annual', '2026-03-09', '2026-03-10');
  refused(await app.tryAct('A008', approved, 'approve'), 409, 'not_pending');
  refused(await app.tryAct('A008', approved, 'reject', { note: '改變主意' }), 409, 'not_pending');
  const cancelled = await app.submit('A012', 'annual', '2026-03-16', '2026-03-16');
  await app.act('A012', cancelled, 'cancel');
  refused(await app.tryAct('A008', cancelled, 'approve'), 409, 'not_pending');
  includes(await app.balance('A012', 'annual'), { used: 2, pending: 0, available: 13 });
});

test('approval: after a change of manager the new manager signs', async (t) => {
  const app = await start(t);
  const request = await app.submit('A012', 'annual', '2026-03-09', '2026-03-09');
  await app.cli('employee', 'update', 'A012', '--manager', 'A017');
  assert.deepEqual(await app.get('/api/inbox', 'A008'), []);
  assert.deepEqual(ids(await app.get('/api/inbox', 'A017')), [request.id]);
  refused(await app.tryAct('A008', request, 'approve'));
  includes(await app.act('A017', request, 'approve'), { status: 'approved', manager_by: 'A017' });
});

test('approval: the inbox holds exactly what waits for this person now', async (t) => {
  const app = await start(t);
  const short = await app.submit('A012', 'annual', '2026-03-09', '2026-03-09');
  const long = await app.submit('A013', 'annual', '2026-03-09', '2026-03-12');
  const own = await app.submit('A003', 'annual', '2026-03-09', '2026-03-12');
  const boss = await app.submit('A001', 'annual', '2026-03-09', '2026-03-09');
  assert.deepEqual(ids(await app.get('/api/inbox', 'A008')), [short.id, long.id]);
  assert.deepEqual(ids(await app.get('/api/inbox', 'A004')), [boss.id]);
  await app.act('A008', long, 'approve');
  await app.act('A002', own, 'approve');
  assert.deepEqual(ids(await app.get('/api/inbox', 'A008')), [short.id]);
  assert.deepEqual(ids(await app.get('/api/inbox', 'A004')), [long.id, own.id, boss.id]);
  assert.deepEqual(ids(await app.get('/api/inbox', 'A003')), [long.id, boss.id]);
  assert.deepEqual(await app.get('/api/inbox', 'A012'), []);
});

test('team limit: a third person on one day needs the explicit agreement of the manager, and only that', async (t) => {
  const app = await start(t);
  await app.approved('A012', 'A008', 'annual', '2026-03-09', '2026-03-10');
  const second = await app.submit('A013', 'sick', '2026-03-10', '2026-03-11');
  assert.equal((await app.act('A008', second, 'approve')).team_override, false);
  const third = await app.submit('A014', 'official', '2026-03-10', '2026-03-12');
  refused(await app.tryAct('A008', third, 'approve'), 409, 'team_full');
  refused(await app.tryAct('A008', third, 'approve', { override: false }), 409, 'team_full');
  assert.equal((await app.get(`/api/requests/${third.id}`, 'A008')).status, 'pending_manager');
  includes(await app.act('A008', third, 'approve', { override: true }), { status: 'approved', team_override: true });
  assert.equal((await app.get(`/api/requests/${third.id}`, 'A014')).team_override, true);
  const long = await app.submit('A015', 'annual', '2026-03-10', '2026-03-13'); // HR is not asked again
  includes(await app.act('A008', long, 'approve', { override: true }), { status: 'pending_hr', team_override: true });
  includes(await app.act('A002', long, 'approve'), { status: 'approved', team_override: true });
});

test('team limit: only leave that passed the manager counts, also when it still waits for HR', async (t) => {
  const app = await start(t);
  const long = await app.submit('A012', 'annual', '2026-03-09', '2026-03-12');
  await app.submit('A013', 'annual', '2026-03-09', '2026-03-09');
  await app.approved('A014', 'A008', 'annual', '2026-03-09', '2026-03-09');
  const early = await app.submit('A015', 'annual', '2026-03-09', '2026-03-09');
  assert.deepEqual(early.crowded_days, []);
  await app.act('A008', long, 'approve'); // now two people passed the manager
  refused(await app.tryAct('A008', early, 'approve'), 409, 'team_full');
});

test('team limit: other teams and cancelled leave do not count', async (t) => {
  const app = await start(t);
  await app.approved('A018', 'A017', 'annual', '2026-03-09', '2026-03-09');
  await app.approved('A012', 'A008', 'annual', '2026-03-09', '2026-03-09');
  const cancelled = await app.approved('A013', 'A008', 'annual', '2026-03-09', '2026-03-09');
  const request = await app.submit('A014', 'annual', '2026-03-09', '2026-03-09');
  refused(await app.tryAct('A008', request, 'approve'), 409, 'team_full');
  await app.act('A013', cancelled, 'cancel');
  includes(await app.act('A008', request, 'approve'), { status: 'approved', team_override: false });
});

test('team limit: for someone without a manager, HR decides at the first step', async (t) => {
  const app = await start(t);
  await app.cli('employee', 'update', 'A006', '--team', '管理部');
  await app.cli('employee', 'update', 'A007', '--team', '管理部');
  await app.approved('A006', 'A005', 'annual', '2026-03-09', '2026-03-09');
  await app.approved('A007', 'A005', 'annual', '2026-03-09', '2026-03-09');
  const request = await app.submit('A001', 'annual', '2026-03-09', '2026-03-09');
  refused(await app.tryAct('A002', request, 'approve'), 409, 'team_full');
  includes(await app.act('A002', request, 'approve', { override: true }), { status: 'approved', team_override: true });
});
