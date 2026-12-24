import { defaults } from './defaults.js';

/** Merges saved JSON over the defaults. Unknown keys are dropped. */
export function loadSettings(json) {
  const saved = json ? JSON.parse(json) : {};
  const settings = { ...defaults };
  for (const key of Object.keys(defaults)) {
    if (key in saved) settings[key] = saved[key];
  }
  return settings;
}
