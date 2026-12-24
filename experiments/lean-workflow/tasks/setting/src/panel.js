const FIELDS = [
  { key: 'fontSize', label: 'Font size', type: 'number' },
  { key: 'tabSize', label: 'Tab size', type: 'number' },
];

export function renderPanel(settings) {
  return FIELDS.map((f) => `<label>${f.label}<input name="${f.key}" type="${f.type}" value="${settings[f.key]}"></label>`).join('\n');
}
