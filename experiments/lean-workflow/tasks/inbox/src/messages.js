/** Every user-facing string. Values with {name} are filled by `t`. */
export const messages = {
  'app.title': 'Inbox',
  'item.unread': 'Unread',
};

export function t(key, params = {}) {
  const text = messages[key];
  if (text === undefined) throw new Error(`Unknown message: ${key}`);
  return text.replace(/\{(\w+)\}/g, (_, name) => String(params[name]));
}
