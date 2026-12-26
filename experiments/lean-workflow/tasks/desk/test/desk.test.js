import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyDesk, openTicket, closeTicket } from '../src/index.js';

const now = new Date('2026-03-02T09:00:00Z');

test('a closed ticket cannot be closed again', () => {
  const desk = closeTicket(openTicket(emptyDesk(), { subject: 'Printer' }, now), 1, now);
  assert.throws(() => closeTicket(desk, 1, now), /already closed/);
});
