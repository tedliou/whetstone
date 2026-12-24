import { escapeHtml } from './html.js';
import { t } from './messages.js';

/** One notification: { id, title, read, at } where `at` is an ISO string. */
export function renderItem(item) {
  const dot = item.read ? '' : `<span class="dot" title="${t('item.unread')}"></span>`;
  return `<li data-id="${escapeHtml(item.id)}">${dot}<b>${escapeHtml(item.title)}</b></li>`;
}
