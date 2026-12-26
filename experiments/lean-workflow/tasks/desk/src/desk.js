/**
 * A desk is { nextId, tickets }. A ticket is
 * { id, subject, priority, status, openedAt, closedAt }, times as ISO strings in UTC.
 */
export const PRIORITIES = ['urgent', 'high', 'normal'];

export function emptyDesk() {
  return { nextId: 1, tickets: [] };
}

export function openTicket(desk, { subject, priority = 'normal' }, now) {
  const text = subject?.trim();
  if (!text) throw new Error('A ticket needs a subject');
  if (!PRIORITIES.includes(priority)) throw new Error(`Unknown priority: ${priority}`);
  const ticket = { id: desk.nextId, subject: text, priority, status: 'open', openedAt: now.toISOString(), closedAt: null };
  return { ...desk, nextId: desk.nextId + 1, tickets: [...desk.tickets, ticket] };
}

export function closeTicket(desk, id, now) {
  const ticket = desk.tickets.find((t) => t.id === id);
  if (!ticket) throw new Error(`No ticket ${id}`);
  if (ticket.status === 'closed') throw new Error(`Ticket ${id} is already closed`);
  const closed = { ...ticket, status: 'closed', closedAt: now.toISOString() };
  return { ...desk, tickets: desk.tickets.map((t) => (t.id === id ? closed : t)) };
}
