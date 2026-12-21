// Spillerinnstillinger. Lagres i nettleseren (localStorage) hvis den er tilgjengelig.
const KEY = 'physics-skate-settings-v1';

export const DEFAULTS = {
  touchSensitivity: 1.0,   // 0.5–2   venstre stikke (lene/dytt/balanse)
  flickSensitivity: 1.0,   // 0.5–2   sveip/mus-flikk (høyere = lettere å få kraftige flikk)
  camDistance: 2.8,        // m       1.6–5
  camHeight: 1.0,          // m       0.4–2.2
  fov: 62,                 // grader  50–80
  camAutoCenter: true,     // kameraet glir tilbake bak deg når du ikke roterer det
  quality: 'auto',         // auto | low | medium | high
  assist: 1.0,             // 0–2     balansehjelp i manual/grind (0 = rå fysikk)
  padDeadzone: 0.15,       // håndkontroll
  volume: 0.7,             // 0–1
  debug: false,
  showFps: false,
};

export const SETTINGS = { ...DEFAULTS };

export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) Object.assign(SETTINGS, DEFAULTS, JSON.parse(raw));
  } catch { /* ingen lagring tilgjengelig – bruk standard */ }
  return SETTINGS;
}

export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(SETTINGS)); } catch { /* ignorer */ }
}

export function resetSettings() {
  Object.assign(SETTINGS, DEFAULTS);
  saveSettings();
}
