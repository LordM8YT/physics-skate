// Meny, innstillinger, kontrollhjelp og HUD.
import { SETTINGS, saveSettings, resetSettings, DEFAULTS } from './settings.js';

const CSS = `
:root{--ink:#f4f1ea;--muted:#b9b4aa;--panel:rgba(18,18,22,.82);--line:rgba(255,255,255,.14);--accent:#ff7a1a;--ok:#5be37d;--bad:#ff5a5a}
.ui,.ui *{box-sizing:border-box}
.ui{font:15px/1.45 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink);-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.ui button{font:inherit;color:inherit;cursor:pointer}
.ui button:focus-visible,.ui input:focus-visible,.ui select:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.overlay{position:fixed;inset:0;z-index:20;display:none;align-items:center;justify-content:center;padding:max(16px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));background:radial-gradient(ellipse at center,rgba(0,0,0,.35),rgba(0,0,0,.7))}
.overlay.on{display:flex}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:24px;width:min(560px,100%);max-height:100%;overflow:auto;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
.title{font-family:"Bebas Neue",Impact,"Arial Black",sans-serif;font-size:clamp(52px,11vw,96px);line-height:.9;letter-spacing:.02em;margin:0;text-align:center}
.title b{color:var(--accent);font-weight:inherit}
.sub{font-family:"Bebas Neue",Impact,sans-serif;font-size:clamp(18px,3.6vw,26px);letter-spacing:.12em;color:var(--muted);text-align:center;margin:6px 0 22px}
.menu{display:grid;gap:10px}
.btn{min-height:48px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.06);padding:10px 16px;font-weight:600;font-size:16px;text-align:center}
.btn:hover{background:rgba(255,255,255,.12)}
.btn.primary{background:var(--accent);border-color:var(--accent);color:#1a0d02}
.btn.primary:hover{filter:brightness(1.08)}
.panel h2{margin:0 0 14px;font-family:"Bebas Neue",Impact,sans-serif;font-size:34px;letter-spacing:.04em;font-weight:400}
.row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr) 48px;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)}
.row label{color:var(--ink)}
.row output{color:var(--muted);text-align:right;font-variant-numeric:tabular-nums}
.row input[type=range]{width:100%;accent-color:var(--accent);height:28px}
.row select{width:100%;min-height:36px;border-radius:8px;background:#222;color:var(--ink);border:1px solid var(--line);font-size:16px}
.row input[type=checkbox]{width:22px;height:22px;accent-color:var(--accent);justify-self:start}
.btnrow{display:flex;gap:10px;margin-top:16px;flex-wrap:wrap}.btnrow .btn{flex:1}
.tabs{display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap}
.tab{border:1px solid var(--line);background:transparent;border-radius:999px;padding:8px 14px;min-height:40px}
.tab.on{background:var(--ink);color:#111}
.keys{display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 14px}
.keys kbd{font:600 13px/1.6 ui-monospace,Menlo,monospace;background:rgba(255,255,255,.1);border:1px solid var(--line);border-radius:6px;padding:1px 7px;white-space:nowrap}
.hint{color:var(--muted);font-size:13px;margin-top:12px}
/* HUD */
.hud{position:fixed;inset:0;pointer-events:none;z-index:8}
.hud .speed{position:absolute;left:max(14px,env(safe-area-inset-left));top:max(12px,env(safe-area-inset-top));text-shadow:0 1px 3px rgba(0,0,0,.6)}
.hud .speed b{font-family:"Bebas Neue",Impact,sans-serif;font-size:44px;font-weight:400;line-height:1;font-variant-numeric:tabular-nums}
.hud .speed span{font-size:13px;color:#e8e4dc;margin-left:4px}
.hud .speed .air{font-size:13px;color:#e8e4dc}
.hud .toast{position:absolute;left:50%;top:14%;transform:translateX(-50%);font-family:"Bebas Neue",Impact,sans-serif;font-size:clamp(30px,6vw,54px);letter-spacing:.03em;text-shadow:0 2px 8px rgba(0,0,0,.6);transition:opacity .3s;white-space:nowrap}
.hud .toast.ok{color:#fff}.hud .toast.bad{color:var(--bad)}
.hud .rot{position:absolute;left:50%;top:calc(14% + 58px);transform:translateX(-50%);font:600 14px ui-monospace,Menlo,monospace;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.7)}
.hud .bal{position:absolute;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);width:min(320px,46vw);text-align:center;font-size:12px;color:#eee;text-shadow:0 1px 2px rgba(0,0,0,.8)}
.hud .bar{position:relative;height:10px;border-radius:6px;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.3);margin-top:4px;overflow:hidden}
.hud .bar i{position:absolute;top:0;bottom:0;width:10px;margin-left:-5px;border-radius:5px;background:#fff}
.hud .bar em{position:absolute;top:0;bottom:0;background:rgba(91,227,125,.35)}
.hud .dbg{position:absolute;right:max(10px,env(safe-area-inset-right));bottom:max(10px,env(safe-area-inset-bottom));font:12px/1.4 ui-monospace,Menlo,monospace;background:rgba(0,0,0,.55);padding:8px 10px;border-radius:8px;white-space:pre;display:none}
.topbtns{position:fixed;right:max(10px,env(safe-area-inset-right));top:max(10px,env(safe-area-inset-top));display:flex;gap:8px;z-index:9}
.round{width:48px;height:48px;border-radius:50%;border:2px solid rgba(255,255,255,.6);background:rgba(0,0,0,.35);color:#fff;font-size:20px;display:grid;place-items:center}
.padtoast{position:fixed;left:50%;bottom:30%;transform:translateX(-50%);background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 16px;z-index:30;display:none}
.rotate{position:fixed;left:50%;top:max(70px,env(safe-area-inset-top));transform:translateX(-50%);background:var(--panel);border-radius:999px;padding:6px 14px;font-size:13px;z-index:9;display:none}
@media (orientation:portrait) and (pointer:coarse){.rotate{display:block}}
@media (pointer:coarse){.hud .bal{top:max(14px,env(safe-area-inset-top));bottom:auto;width:min(260px,40vw)}.hud .toast{top:24%}.hud .rot{top:calc(24% + 52px)}}
@media (prefers-reduced-motion:reduce){.hud .toast{transition:none}}
`;

const CONTROLS = {
  'Tastatur + mus': [
    ['W', 'Dytt (hold for flere spark)'], ['S', 'Fotbrems'], ['A / D', 'Len deg / sving · spinn i lufta · balanse på rail'],
    ['Space', 'Hold = huk, slipp = ollie'], ['Venstre mus + flikk', '↑ ollie · ↖ kickflip · ↗ heelflip · ←/→ shove-it · ↓ manual · ↙ nose manual'],
    ['Q / E', 'Kickflip / heelflip'], ['Z / X', 'Shove-it / pop shove-it'], ['F / G', 'Manual / nose manual (balanser med W/S)'],
    ['Høyre mus + dra', 'Roter kamera'], ['Musehjul', 'Zoom'], ['R', 'Start på nytt'], ['Esc', 'Meny'], ['F1', 'Fysikk-debug'],
  ],
  Touch: [
    ['Venstre halvdel', 'Flytende stikke: ← → len deg / balanse på rail · ↑ dytt · ↓ brems / balanse i manual'],
    ['DYTT', 'Dytt (kan holdes sammen med stikken)'], ['OLLIE', 'Hold = huk, slipp = ollie'],
    ['Sveip høyre side', '↑ ollie · ↖ kickflip · ↗ heelflip · ←/→ shove-it · ↓ manual · ↙ nose manual'],
    ['Dra øverst på skjermen', 'Roter kamera (to fingre: zoom)'], ['↺ / ⏸', 'Start på nytt / meny'],
  ],
  'Håndkontroll': [
    ['Venstre stikke', '← → len deg / balanse på rail · ↑ dytt · ↓ brems / balanse i manual'], ['RT / LT', 'Dytt / brems'],
    ['Høyre stikke', 'Flikk fra midten = triks i den retningen. Trekk ned og hold = huk, flikk så opp = ollie'],
    ['A', 'Hold = huk, slipp = ollie'], ['X / Y / B', 'Kickflip / heelflip / pop shove-it'], ['LB / RB', 'Manual / nose manual'],
    ['D-pad', '← → roter kamera · ↑ ↓ zoom'], ['Start', 'Meny'], ['Select / Back', 'Start på nytt'],
  ],
};

const FIELDS = [
  ['touchSensitivity', 'Touch-følsomhet', 'range', 0.5, 2, 0.05, (v) => `${Math.round(v * 100)}%`],
  ['flickSensitivity', 'Flikk-følsomhet', 'range', 0.5, 2, 0.05, (v) => `${Math.round(v * 100)}%`],
  ['assist', 'Balansehjelp (manual/grind)', 'range', 0, 2, 0.05, (v) => `${Math.round(v * 100)}%`],
  ['camDistance', 'Kamera: avstand', 'range', 1.6, 5, 0.1, (v) => `${v.toFixed(1)} m`],
  ['camHeight', 'Kamera: høyde', 'range', 0.4, 2.2, 0.05, (v) => `${v.toFixed(1)} m`],
  ['fov', 'Kamera: synsvinkel', 'range', 50, 80, 1, (v) => `${v}°`],
  ['camAutoCenter', 'Kamera følger bak deg', 'check'],
  ['quality', 'Grafikk-kvalitet', 'select', [['auto', 'Auto'], ['low', 'Lav'], ['medium', 'Middels'], ['high', 'Høy']]],
  ['padDeadzone', 'Håndkontroll: dødsone', 'range', 0.05, 0.35, 0.01, (v) => v.toFixed(2)],
  ['showFps', 'Vis FPS', 'check'],
  ['debug', 'Fysikk-debug', 'check'],
];

export class UI {
  constructor({ onStart, onRestart, onSettings }) {
    Object.assign(this, { onStart, onRestart, onSettings });
    const fonts = document.createElement('link');
    fonts.rel = 'stylesheet';
    fonts.href = 'https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@400;600&display=swap';
    document.head.append(fonts, Object.assign(document.createElement('style'), { textContent: CSS }));
    this.root = Object.assign(document.createElement('div'), { className: 'ui' });
    document.body.appendChild(this.root);
    this.open = null;
    this.buildHud();
    this.buildMenus();
  }

  el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; }

  buildHud() {
    this.hud = this.el(`<div class="hud">
      <div class="speed"><b id="h-speed">0</b><span>km/t</span><div class="air" id="h-air"></div></div>
      <div class="toast" id="h-toast"></div><div class="rot" id="h-rot"></div>
      <div class="bal" id="h-bal"><span id="h-ballabel">Balanse</span><div class="bar"><em id="h-zone"></em><i id="h-dot"></i></div></div>
      <div class="dbg" id="h-dbg"></div></div>`);
    this.root.appendChild(this.hud);
    this.top = this.el(`<div class="topbtns"><button class="round" id="b-reset" aria-label="Start på nytt" title="Start på nytt (R)">↺</button><button class="round" id="b-menu" aria-label="Meny" title="Meny (Esc)">⏸</button></div>`);
    this.root.appendChild(this.top);
    this.top.querySelector('#b-reset').addEventListener('click', () => this.onRestart());
    this.top.querySelector('#b-menu').addEventListener('click', () => this.show('pause'));
    this.root.appendChild(this.el(`<div class="rotate">Snu telefonen for best kontroll ↻</div>`));
    this.padToast = this.root.appendChild(this.el(`<div class="padtoast"></div>`));
    const $ = (id) => this.hud.querySelector('#' + id);
    this.h = { speed: $('h-speed'), air: $('h-air'), toast: $('h-toast'), rot: $('h-rot'), bal: $('h-bal'), label: $('h-ballabel'), dot: $('h-dot'), zone: $('h-zone'), dbg: $('h-dbg') };
  }

  buildMenus() {
    const start = this.el(`<div class="overlay" id="o-start"><div class="panel">
      <h1 class="title">PHYSICS <b>SKATE</b></h1><div class="sub">NO ANIMATIONS. JUST PHYSICS.</div>
      <div class="menu"><button class="btn primary" data-a="start">Start</button><button class="btn" data-a="controls">Kontroller</button><button class="btn" data-a="settings">Innstillinger</button></div>
      <div class="hint">Alt du ser er simulert: brett, hjul, rytter og fall. Ingen ferdige triks-animasjoner.</div></div></div>`);
    const pause = this.el(`<div class="overlay" id="o-pause"><div class="panel"><h2>Pause</h2>
      <div class="menu"><button class="btn primary" data-a="resume">Fortsett</button><button class="btn" data-a="restart">Start på nytt</button>
      <button class="btn" data-a="controls">Kontroller</button><button class="btn" data-a="settings">Innstillinger</button><button class="btn" data-a="debug">Fysikk-debug: av</button></div></div></div>`);
    const settings = this.el(`<div class="overlay" id="o-settings"><div class="panel"><h2>Innstillinger</h2><div id="s-rows"></div>
      <div class="btnrow"><button class="btn" data-a="defaults">Standard</button><button class="btn primary" data-a="back">Ferdig</button></div></div></div>`);
    const controls = this.el(`<div class="overlay" id="o-controls"><div class="panel"><h2>Kontroller</h2><div class="tabs" id="c-tabs"></div><div class="keys" id="c-keys"></div>
      <div class="hint">Manual: hold balansen med W/S (stikke opp/ned). Grind: ollie med fullt huk opp på rail/ledge, land med truckene på kanten og balanser med A/D.</div>
      <div class="btnrow"><button class="btn primary" data-a="back">Tilbake</button></div></div></div>`);
    this.overlays = { start, pause, settings, controls };
    for (const o of Object.values(this.overlays)) this.root.appendChild(o);
    this.root.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      if (a === 'start' || a === 'resume') this.hide();
      if (a === 'start') this.onStart?.();
      if (a === 'restart') { this.hide(); this.onRestart(); }
      if (a === 'settings') this.show('settings', this.open);
      if (a === 'controls') this.show('controls', this.open);
      if (a === 'back') this.show(this.returnTo ?? 'pause');
      if (a === 'debug') { SETTINGS.debug = !SETTINGS.debug; saveSettings(); this.onSettings(); this.syncPause(); }
      if (a === 'defaults') { resetSettings(); this.renderSettings(); this.onSettings(); }
    });
    this.renderSettings();
    this.renderControls(Object.keys(CONTROLS)[0]);
  }

  renderSettings() {
    const rows = this.overlays.settings.querySelector('#s-rows');
    rows.innerHTML = '';
    for (const [key, label, type, ...opt] of FIELDS) {
      const id = 'set-' + key;
      let input, out = '';
      if (type === 'range') {
        const [min, max, step, fmt] = opt;
        input = `<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${SETTINGS[key]}">`;
        out = `<output id="${id}-o">${fmt(SETTINGS[key])}</output>`;
      } else if (type === 'check') input = `<input type="checkbox" id="${id}" ${SETTINGS[key] ? 'checked' : ''}>`;
      else input = `<select id="${id}">${opt[0].map(([v, t]) => `<option value="${v}" ${SETTINGS[key] === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
      const row = this.el(`<div class="row"><label for="${id}">${label}</label>${input}${out || '<span></span>'}</div>`);
      rows.appendChild(row);
      const el = row.querySelector('#' + id);
      el.addEventListener('input', () => {
        SETTINGS[key] = type === 'check' ? el.checked : type === 'range' ? +el.value : el.value;
        if (type === 'range') row.querySelector('output').textContent = opt[3](SETTINGS[key]);
        saveSettings();
        this.onSettings();
        this.syncPause();
      });
    }
  }

  renderControls(tab) {
    const tabs = this.overlays.controls.querySelector('#c-tabs');
    tabs.innerHTML = Object.keys(CONTROLS).map((t) => `<button class="tab ${t === tab ? 'on' : ''}" data-tab="${t}">${t}</button>`).join('');
    tabs.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => this.renderControls(b.dataset.tab)));
    this.overlays.controls.querySelector('#c-keys').innerHTML =
      CONTROLS[tab].map(([k, d]) => `<div><kbd>${k}</kbd></div><div>${d}</div>`).join('');
  }

  syncPause() {
    const b = this.overlays.pause.querySelector('[data-a=debug]');
    b.textContent = `Fysikk-debug: ${SETTINGS.debug ? 'på' : 'av'}`;
  }

  show(name, returnTo) {
    for (const [k, o] of Object.entries(this.overlays)) o.classList.toggle('on', k === name);
    if (returnTo !== undefined) this.returnTo = returnTo;
    else if (name === 'pause' || name === 'start') this.returnTo = name;
    this.open = name;
    this.syncPause();
    this.focusables()[0]?.focus({ preventScroll: true });
  }
  hide() { for (const o of Object.values(this.overlays)) o.classList.remove('on'); this.open = null; }
  toggle() { if (this.open && this.open !== 'start') this.hide(); else if (!this.open) this.show('pause'); }

  focusables() { return this.open ? [...this.overlays[this.open].querySelectorAll('button,input,select')] : []; }
  // Menynavigasjon med håndkontroll
  padNav(pad) {
    if (!this.open) return;
    const f = this.focusables(), i = f.indexOf(document.activeElement);
    if (pad.menuDown) f[(i + 1) % f.length]?.focus();
    if (pad.menuUp) f[(i - 1 + f.length) % f.length]?.focus();
    if (pad.menuOk && document.activeElement?.click) document.activeElement.click();
    if (pad.menuBack) {
      if (this.open === 'settings' || this.open === 'controls') this.show(this.returnTo ?? 'pause');
      else if (this.open === 'pause') this.hide();
    }
  }

  showPadToast(name) {
    this.padToast.textContent = `Håndkontroll tilkoblet: ${name.split('(')[0].trim().slice(0, 40)}`;
    this.padToast.style.display = 'block';
    clearTimeout(this._pt);
    this._pt = setTimeout(() => { this.padToast.style.display = 'none'; }, 2500);
  }

  // --- HUD ---
  updateHud(s) {
    const h = this.h;
    h.speed.textContent = Math.round(s.speed * 3.6);
    h.air.textContent = s.air > 0.05 ? `Lufttid ${s.air.toFixed(2)} s` : '';
    if (s.toast) { h.toast.textContent = s.toast.text; h.toast.className = 'toast ' + (s.toast.bad ? 'bad' : 'ok'); h.toast.style.opacity = 1; }
    else h.toast.style.opacity = 0;
    h.rot.textContent = s.rotation ?? '';
    // Balansemåler: posisjon 0..1, sone (grønn) [a,b]
    h.label.textContent = s.balance.label;
    h.dot.style.left = `${(s.balance.pos * 100).toFixed(1)}%`;
    h.dot.style.background = s.balance.danger > 0.75 ? 'var(--bad)' : s.balance.danger > 0.45 ? '#ffd166' : '#fff';
    h.zone.style.left = `${s.balance.zone[0] * 100}%`;
    h.zone.style.width = `${(s.balance.zone[1] - s.balance.zone[0]) * 100}%`;
    h.dbg.style.display = s.debugText ? 'block' : 'none';
    if (s.debugText) h.dbg.textContent = s.debugText;
  }
}
