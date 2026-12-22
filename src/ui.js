// Meny, innstillinger, kontrollhjelp og HUD.
import '@fontsource-variable/archivo/wdth.css';
import { GOALS, RUN_TIME, fmt } from './score.js';
import { Setup, STEPS, isCustom, forgetMap } from './padmap.js';
import { SETTINGS, saveSettings, resetSettings, DEFAULTS } from './settings.js';

const CSS = `
:root{--curb:#f2c230;--tar:#1b2230;--soft:#5a4705;--line:rgba(27,34,48,.22);--fall:#d8342b}
.ui,.ui *{box-sizing:border-box}
.ui{font:500 16px/1.45 "Archivo Variable",system-ui,sans-serif;color:var(--tar);-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.ui button{font:inherit;color:inherit;cursor:pointer;background:none;border:0;padding:0}
/* Menyene er en malt flate langs kanten; parken er synlig ved siden av */
.overlay{position:fixed;inset:0;z-index:20;display:none}
.overlay.on{display:block}
.sheet{position:absolute;left:0;top:0;bottom:0;width:min(46vw,600px);background:var(--curb);display:flex;flex-direction:column;justify-content:center;
  padding:max(20px,env(safe-area-inset-top)) 32px max(20px,env(safe-area-inset-bottom)) max(clamp(20px,4vw,56px),env(safe-area-inset-left))}
.sheet.wide{width:min(100vw,680px);justify-content:flex-start}
.title{font-size:min(6.6vw,17vh,86px);font-weight:900;font-stretch:125%;line-height:.88;letter-spacing:-.035em;margin:0 0 .16em -.05em}
.title span{display:block}
.sub{font-weight:650;font-size:clamp(13px,1.5vw,18px);margin:0 0 clamp(12px,5vh,44px)}
.menu{display:flex;flex-direction:column;margin:0 -32px 0 calc(-1*clamp(20px,4vw,56px))}
.ui .item{text-align:left;font-weight:700;font-size:clamp(18px,3.6vh,26px);line-height:1.2;min-height:44px;padding:8px 32px 8px clamp(20px,4vw,56px)}
.ui .item.big{font-size:clamp(26px,7vh,50px);font-weight:850;font-stretch:112%;letter-spacing:-.02em}
.ui .item:focus{background:var(--tar);color:var(--curb);outline:0}
.sheet h2{font-size:clamp(28px,6vh,46px);font-weight:900;font-stretch:120%;letter-spacing:-.03em;line-height:1;margin:0 0 clamp(10px,2.5vh,22px)}
.scroll{flex:0 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;margin:0 -12px;padding:0 12px;scrollbar-color:var(--tar) transparent;scrollbar-width:thin}
.scroll h3{font-size:19px;font-weight:800;margin:20px 0 4px}.scroll h3:first-child{margin-top:0}
.row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr) 52px;align-items:center;gap:14px;min-height:46px;border-bottom:1px solid var(--line)}
.row output{text-align:right;font-weight:700;font-variant-numeric:tabular-nums}
.row input{accent-color:var(--tar)}
.row input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:44px;margin:0;background:transparent;cursor:pointer}
.row input[type=range]::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:linear-gradient(var(--tar),var(--tar)) 0/var(--fill,50%) 100% no-repeat,var(--line)}
.row input[type=range]::-moz-range-track{height:6px;border-radius:3px;background:var(--line)}
.row input[type=range]::-moz-range-progress{height:6px;border-radius:3px;background:var(--tar)}
.row input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:22px;height:22px;margin-top:-8px;border-radius:50%;background:var(--tar)}
.row input[type=range]::-moz-range-thumb{width:22px;height:22px;border:0;border-radius:50%;background:var(--tar)}
.row input[type=checkbox]{-webkit-appearance:none;appearance:none;width:50px;height:28px;margin:0;border-radius:14px;border:2px solid var(--tar);cursor:pointer;
  background:radial-gradient(circle at 12px 50%,var(--tar) 8px,transparent 8.5px)}
.row input[type=checkbox]:checked{background:radial-gradient(circle at 34px 50%,var(--curb) 8px,var(--tar) 8.5px)}
.ui .row input:focus-visible,.ui .seg button:focus-visible,.ui .tab:focus-visible,.ui .round:focus-visible{outline:3px solid var(--tar);outline-offset:2px}
.seg{display:flex;grid-column:2/4}
.ui .seg button,.ui .tab{min-height:44px;padding:0 12px;font-weight:650;border-bottom:3px solid transparent}
.ui .seg button{flex:1;min-height:40px}
.ui .seg button.on,.ui .tab.on{border-color:var(--tar);font-weight:850}
.tabs{display:flex;gap:4px;margin:0 0 12px -12px}
.actions{display:flex;gap:10px;margin-top:16px;flex:none}
.ui .act{min-height:48px;padding:0 24px;font-weight:750;border:2px solid var(--tar)}
.ui .act.main{background:var(--tar);color:var(--curb)}
.ui .act:focus-visible{outline:3px solid var(--tar);outline-offset:3px}
.keys{display:grid;grid-template-columns:minmax(92px,auto) minmax(0,1fr);margin:0}
.keys dt,.keys dd{margin:0;padding:8px 0;border-bottom:1px solid var(--line)}
.keys dt{font-weight:800;padding-right:20px}
.padbox{border:2px solid var(--tar);padding:12px 14px;margin:0 0 12px}.padbox[hidden],.padbtns [hidden]{display:none}.padbox p{margin:0;font-weight:800;font-size:18px}.padbox .live{font-weight:550;font-size:15px;margin:2px 0 10px;min-height:1.45em}.padbtns{display:flex;flex-wrap:wrap;gap:8px}
.note{margin:14px 0 0;color:var(--soft);font-size:15px;max-width:60ch}
/* HUD: stille til noe skjer */
.hud{position:fixed;inset:0;pointer-events:none;z-index:8;color:#fff}
body.inmenu :is(.hud,.topbtns,.rotate,.firsthint,.tc-push,.tc-hint,.tc-fhint){visibility:hidden}
.speed{position:absolute;left:max(24px,env(safe-area-inset-left));bottom:max(20px,env(safe-area-inset-bottom));text-shadow:0 1px 6px rgba(20,26,40,.65);display:flex;align-items:baseline;gap:6px}
.speed b{font-size:60px;font-weight:850;font-stretch:110%;letter-spacing:-.04em;line-height:.9;font-variant-numeric:tabular-nums;min-width:1.15em;text-align:right}
.speed span{font-weight:650}
.speed .fakie{background:#fff;color:var(--tar);text-shadow:none;font-weight:800;padding:1px 8px;margin-left:8px}
.play{position:absolute;left:50%;transform:translateX(-50%);bottom:max(26px,env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:center;gap:12px;width:min(92vw,900px)}
.line{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:6px;opacity:0;transition:opacity .25s}
.line.on{opacity:1}
.line span{background:var(--tar);color:#fff;font-weight:700;font-size:17px;padding:4px 10px}
.line b{background:var(--curb);color:var(--tar);font-weight:900;font-stretch:118%;letter-spacing:-.025em;font-size:clamp(24px,3.6vw,40px);line-height:1.1;padding:5px 14px 6px}
.line.bad b{background:var(--fall);color:#fff}
.line b.hit{animation:hit .16s ease-out}
@keyframes hit{from{transform:scale(1.22)}}
.pts{font-weight:850;font-stretch:110%;font-size:26px;line-height:1.1;font-variant-numeric:tabular-nums;text-shadow:0 1px 6px rgba(20,26,40,.8);min-height:29px}
.pts.bank{font-size:40px;color:var(--curb)}
.run{position:absolute;left:max(24px,env(safe-area-inset-left));top:max(16px,env(safe-area-inset-top));background:var(--tar);padding:8px 16px 9px;display:flex;align-items:baseline;gap:14px;font-variant-numeric:tabular-nums}
.run[hidden],.name[hidden]{display:none}
.run b{font-size:32px;font-weight:850;font-stretch:110%;letter-spacing:-.02em;line-height:1}.run span{font-weight:750;font-size:20px;color:var(--curb)}
.run.low{background:var(--fall)}.run.low span{color:#fff}
.count{font-weight:600;font-size:.72em;margin-left:.4em}
.where{margin:0 0 6px}
.goals,.ranks{list-style:none;margin:0;padding:0}
.goals li{display:flex;justify-content:space-between;gap:16px;padding:11px 0;border-bottom:1px solid var(--line);font-weight:650}
.goals .done{color:var(--soft)}.goals .done span{color:var(--tar);font-weight:850}
.ranks{counter-reset:r}.ranks li{counter-increment:r;display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:0 10px;padding:9px 0;border-bottom:1px solid var(--line);align-items:baseline}
.ranks li::before{content:counter(r);font-weight:850}.ranks b{font-weight:750;overflow:hidden;text-overflow:ellipsis}.ranks strong{font-weight:850;font-variant-numeric:tabular-nums;grid-column:3;grid-row:1}
.ranks span{grid-column:2/4;font-size:14px;color:var(--soft)}.ranks .empty{display:block}.ranks .empty::before{content:none}
.ranks .mine{background:var(--tar);color:var(--curb);margin:0 -12px;padding:9px 12px}.ranks .mine span{color:#fff}
.big{font-size:clamp(34px,8vh,64px);font-weight:900;font-stretch:118%;letter-spacing:-.03em;line-height:1;margin:0}
.name{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;margin:16px 0;font-weight:700}
.name input{font:inherit;font-size:18px;color:var(--tar);background:transparent;border:2px solid var(--tar);border-radius:0;padding:9px 12px;width:210px;-webkit-user-select:text;user-select:text}
.name input:focus{outline:3px solid var(--tar);outline-offset:2px}
.rot{font-weight:750;font-size:19px;font-variant-numeric:tabular-nums;text-shadow:0 1px 6px rgba(20,26,40,.8);min-height:27px}
.bal{width:min(340px,44vw);opacity:0;transition:opacity .2s;text-align:center;font-weight:750;text-shadow:0 1px 6px rgba(20,26,40,.8);font-variant-numeric:tabular-nums}
.bal.on{opacity:1}
.bar{position:relative;height:14px;background:var(--tar);margin-top:6px}
.bar em{position:absolute;top:0;bottom:0;background:#fff;opacity:.38}
.bar i{position:absolute;top:-5px;bottom:-5px;width:8px;margin-left:-4px;background:var(--curb)}
.dbg{position:absolute;left:max(24px,env(safe-area-inset-left));top:calc(max(16px,env(safe-area-inset-top)) + 64px);font-size:13px;line-height:1.5;font-variant-numeric:tabular-nums;background:var(--tar);padding:8px 12px;white-space:pre;display:none}
.topbtns{position:fixed;right:max(16px,env(safe-area-inset-right));top:max(14px,env(safe-area-inset-top));display:flex;gap:8px;z-index:9}
.ui .round{width:48px;height:48px;background:var(--tar);color:#fff;display:grid;place-items:center}
.ui .round:hover{background:var(--curb);color:var(--tar)}
.ui .round:focus-visible{outline-color:#fff}
.round svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:square}
.padtoast,.rotate{position:fixed;left:50%;transform:translateX(-50%);background:var(--tar);color:#fff;font-weight:650;padding:9px 16px;z-index:30;display:none;white-space:nowrap}
.padtoast{top:20px}.rotate{top:calc(max(14px,env(safe-area-inset-top)) + 60px);z-index:9;font-size:14px}
.firsthint{position:fixed;left:50%;top:max(18px,env(safe-area-inset-top));transform:translateX(-50%);display:none;gap:22px;background:var(--tar);color:#fff;padding:10px 18px;z-index:8;white-space:nowrap}
.firsthint.on{display:flex}.firsthint b{color:var(--curb);font-weight:850;margin-right:7px}
@media (pointer:coarse){
  .speed{top:max(14px,env(safe-area-inset-top));bottom:auto}.speed b{font-size:44px}
  .play{top:max(16px,env(safe-area-inset-top));bottom:auto;width:50vw;gap:6px}.line{order:-1;gap:4px}
  .line b{font-size:21px;padding:3px 10px 4px}.line span{font-size:13px;padding:3px 8px}.dbg{top:118px}.run{top:66px;padding:5px 10px 6px;gap:9px}.run b{font-size:22px}.run span{font-size:16px}.pts{font-size:20px;min-height:0}.pts.bank{font-size:28px}
}
@media (orientation:portrait) and (pointer:coarse){.rotate{display:block}.play{top:calc(max(14px,env(safe-area-inset-top)) + 112px);width:92vw}.bal{width:60vw}}
@media (orientation:portrait) and (max-width:820px){
  .sheet,.sheet.wide{width:100%;top:auto;max-height:88%;padding-top:28px}
  .title{font-size:min(14vw,86px)}.sub{margin-bottom:20px;font-size:16px}.ui .item.big{font-size:36px}
  .row{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 48px}
}
@media (max-height:460px) and (orientation:landscape){#o-start .menu,#o-pause .menu{display:grid;grid-template-columns:1fr 1fr}#o-start .big,#o-pause .big{grid-column:1/3}.ui .item{font-size:16px;padding-right:8px}.ui .item:nth-child(odd){padding-left:16px}.big{font-size:30px}.name{margin:8px 0}#o-start .sheet,#o-pause .sheet{width:min(52vw,600px)}.title{font-size:min(6.6vw,15vh,86px)}}
@media (max-height:460px){.sheet{padding-top:14px;padding-bottom:14px}.sub{margin-bottom:10px}.actions{margin-top:10px}}
@media (max-width:900px){.firsthint{display:none!important}}
@media (prefers-reduced-motion:reduce){.line,.bal{transition:none}.line b.hit{animation:none}}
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
    ['Dytt', 'Dytt (kan holdes sammen med stikken)'], ['Ollie', 'Hold = huk, slipp = ollie'],
    ['Sveip høyre side', '↑ ollie · ↖ kickflip · ↗ heelflip · ←/→ shove-it · ↓ manual · ↙ nose manual'],
    ['Dra øverst på skjermen', 'Roter kamera (to fingre: zoom)'], ['Knappene øverst', 'Start på nytt / pause'],
  ],
  'Håndkontroll': [
    ['Venstre stikke', '← → len deg / balanse på rail · ↑ dytt · ↓ brems / balanse i manual'], ['RT / LT', 'Dytt / brems'],
    ['Høyre stikke', 'Flikk fra midten = triks i den retningen. Trekk ned og hold = huk, flikk så opp = ollie'],
    ['A', 'Hold = huk, slipp = ollie'], ['X / Y / B', 'Kickflip / heelflip / pop shove-it'], ['LB / RB', 'Manual / nose manual'],
    ['D-pad', '← → roter kamera · ↑ ↓ zoom'], ['Start', 'Meny'], ['Select / Back', 'Start på nytt'],
  ],
};

const pct = (v) => `${Math.round(v * 100)} %`;
const num = (v, d) => v.toFixed(d).replace('.', ',');
const GROUPS = [
  ['Styring', [
    ['assist', 'Balansehjelp', 'range', 0, 2, 0.05, pct],
    ['flickSensitivity', 'Følsomhet, flikk', 'range', 0.5, 2, 0.05, pct],
    ['touchSensitivity', 'Følsomhet, touch', 'range', 0.5, 2, 0.05, pct],
    ['padDeadzone', 'Dødsone, håndkontroll', 'range', 0.05, 0.35, 0.01, pct],
  ]],
  ['Kamera', [
    ['camDistance', 'Avstand', 'range', 1.6, 5, 0.1, (v) => `${num(v, 1)} m`],
    ['camHeight', 'Høyde', 'range', 0.4, 2.2, 0.05, (v) => `${num(v, 1)} m`],
    ['fov', 'Synsvinkel', 'range', 50, 80, 1, (v) => `${v}°`],
    ['camAutoCenter', 'Følg bak rytteren', 'check'],
  ]],
  ['Lyd', [
    ['volume', 'Volum', 'range', 0, 1, 0.05, pct],
  ]],
  ['Skjerm', [
    ['quality', 'Grafikk', 'select', [['auto', 'Auto'], ['low', 'Lav'], ['medium', 'Middels'], ['high', 'Høy']]],
    ['showFps', 'Vis bilder per sekund', 'check'],
    ['debug', 'Vis fysikken', 'check'],
  ]],
];

const ICON = {
  reset: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.4-5.3M5 3.5v5h5"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>',
};
const COARSE = matchMedia('(pointer: coarse)');

const pretty = (r) => ({ ...r, detail: r.detail.replace(/\d{4,}/g, (n) => fmt(+n)) });

export class UI {
  constructor({ pad, score, store, online, onPlay, onHome, onRestart, onSettings }) {
    Object.assign(this, { pad, score, store, online, onPlay, onHome, onRestart, onSettings });
    document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
    this.root = Object.assign(document.createElement('div'), { className: 'ui' });
    document.body.appendChild(this.root);
    this.open = null;
    this.seen = -1;
    this.buildHud();
    this.buildMenus();
    addEventListener('keydown', (e) => this.keyNav(e));
  }

  el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; }

  buildHud() {
    this.hud = this.el(`<div class="hud">
      <div class="speed"><b id="h-speed">0</b><span>km/t</span><span class="fakie" id="h-fakie" hidden>Fakie</span></div>
      <div class="play"><div class="rot" id="h-rot"></div><div class="line" id="h-line"></div><div class="pts" id="h-pts" role="status"></div>
        <div class="bal" id="h-bal"><span id="h-ballabel"></span><div class="bar"><em id="h-zone"></em><i id="h-dot"></i></div></div></div>
      <div class="run" id="h-run" hidden><b id="h-total">0</b><span id="h-time"></span></div>
      <div class="dbg" id="h-dbg"></div></div>`);
    this.root.appendChild(this.hud);
    this.top = this.el(`<div class="topbtns"><button class="round" id="b-reset" aria-label="Start på nytt" title="Start på nytt (R)">${ICON.reset}</button><button class="round" id="b-menu" aria-label="Pause" title="Pause (Esc)">${ICON.pause}</button></div>`);
    this.root.appendChild(this.top);
    // blur(): ellers ville mellomrom (ollie) trykket på knappen en gang til
    this.top.querySelector('#b-reset').addEventListener('click', (e) => { e.currentTarget.blur(); this.onRestart(); });
    this.top.querySelector('#b-menu').addEventListener('click', () => this.show('pause'));
    this.root.appendChild(this.el(`<div class="rotate">Snu telefonen for bedre plass</div>`));
    this.padToast = this.root.appendChild(this.el(`<div class="padtoast"></div>`));
    this.firstHint = this.root.appendChild(this.el(`<div class="firsthint"><span><b>W</b>dytt</span><span><b>A D</b>sving</span><span><b>Space</b>hold og slipp for ollie</span><span><b>Q</b>kickflip</span></div>`));
    const $ = (id) => this.hud.querySelector('#' + id);
    this.h = { speed: $('h-speed'), fakie: $('h-fakie'), line: $('h-line'), pts: $('h-pts'), run: $('h-run'), total: $('h-total'), time: $('h-time'), rot: $('h-rot'), bal: $('h-bal'), label: $('h-ballabel'), dot: $('h-dot'), zone: $('h-zone'), dbg: $('h-dbg') };
  }

  buildMenus() {
    const item = (a, text, big) => `<button class="item${big ? ' big' : ''}" data-a="${a}">${text}</button>`;
    const start = this.el(`<div class="overlay" id="o-start"><div class="sheet">
      <h1 class="title"><span>PHYSICS</span><span>SKATE</span></h1><p class="sub">NO ANIMATIONS. JUST PHYSICS.</p>
      <div class="menu">${item('start', 'Start', true)}${item('run', 'Runde på 2 minutter')}${item('goals', 'Oppdrag <span class="count" id="g-count"></span>')}${item('board', 'Toppliste')}${item('controls', 'Kontroller')}${item('settings', 'Innstillinger')}</div></div></div>`);
    const pause = this.el(`<div class="overlay" id="o-pause"><div class="sheet"><h2>Pause</h2>
      <div class="menu">${item('resume', 'Fortsett', true)}${item('restart', 'Start på nytt')}${item('goals', 'Oppdrag')}${item('controls', 'Kontroller')}${item('settings', 'Innstillinger')}${item('home', 'Til hovedmenyen')}</div></div></div>`);
    const back = (t) => `<div class="actions"><button class="act main" data-a="back">${t}</button></div>`;
    const goals = this.el(`<div class="overlay" id="o-goals"><div class="sheet wide"><h2>Oppdrag</h2><div class="scroll"><ul class="goals" id="g-list"></ul></div>${back('Tilbake')}</div></div>`);
    const board = this.el(`<div class="overlay" id="o-board"><div class="sheet wide"><h2>Toppliste</h2><div class="tabs" id="b-tabs"><button class="tab" data-list="run">Runder</button><button class="tab" data-list="line">Beste linjer</button></div>
      <p class="note where" id="b-where"></p><div class="scroll"><ol class="ranks" id="b-list"></ol></div>${back('Tilbake')}</div></div>`);
    const result = this.el(`<div class="overlay" id="o-result"><div class="sheet wide"><h2 id="r-head"></h2><p class="big" id="r-points"></p><p class="note" id="r-note"></p>
      <label class="name" id="r-name"><span>Navnet ditt, vises for alle</span><input type="text" maxlength="14" autocomplete="off" spellcheck="false" id="r-input"></label>
      <div class="scroll"><ol class="ranks" id="r-list"></ol></div>
      <div class="actions"><button class="act main" data-a="run">Ny runde</button><button class="act" data-a="home">Hovedmeny</button></div></div></div>`);
    const settings = this.el(`<div class="overlay" id="o-settings"><div class="sheet wide"><h2>Innstillinger</h2><div class="scroll" id="s-rows"></div>
      <div class="actions"><button class="act main" data-a="back">Ferdig</button><button class="act" data-a="defaults">Tilbakestill alt</button></div></div></div>`);
    const controls = this.el(`<div class="overlay" id="o-controls"><div class="sheet wide"><h2>Kontroller</h2><div class="tabs" id="c-tabs"></div>
      <div class="scroll"><div class="padbox" id="c-pad" hidden><p id="p-status"></p><p class="live" id="p-live"></p><div class="padbtns"><button class="act" id="p-setup">Sett opp knappene</button><button class="act" id="p-reset" hidden>Bruk standardoppsett</button></div></div><dl class="keys" id="c-keys"></dl>
      <p class="note">Grind: ta en ollie med fullt huk, og land med truckene på kanten.</p></div>
      <div class="actions"><button class="act main" data-a="back">Tilbake</button></div></div></div>`);
    this.overlays = { start, pause, settings, controls, goals, board, result };
    for (const o of Object.values(this.overlays)) this.root.appendChild(o);
    this.root.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      if (['start', 'run', 'resume', 'restart'].includes(a)) this.hide();
      if (a === 'start' || a === 'run') { this.onPlay(a === 'run'); this.showFirstHint(); }
      if (a === 'restart') { if (this.score.mode === 'run') this.onPlay(true); else this.onRestart(); }
      if (a === 'home') { this.onHome(); this.show('start'); }
      if (a === 'goals') { this.renderGoals(); this.show('goals', this.open); }
      if (a === 'board') { this.renderBoard('run'); this.show('board', this.open); }
      if (a === 'settings') { this.renderSettings(); this.show('settings', this.open); }
      if (a === 'controls') this.show('controls', this.open);
      if (a === 'back') this.show(this.returnTo ?? 'pause');
      if (a === 'defaults') { resetSettings(); this.renderSettings(); this.onSettings(); }
    });
    board.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => this.renderBoard(b.dataset.list)));
    result.querySelector('#r-input').addEventListener('input', (e) => { this.store.rename(this.resultRow, e.target.value);
      if (!this.global) { this.renderRanks('#r-list', 'run', this.resultRow); return; }
      this.online.rename().then((n) => n !== null && this.renderGlobal('#r-list', 'run'));
    });
    controls.querySelector('#p-setup').addEventListener('click', () => { if (this.pad.setup) this.stopSetup(); else this.pad.setup = new Setup(); });
    controls.querySelector('#p-reset').addEventListener('click', () => { forgetMap(this.pad.name); });
    // Bare ett punkt er markert om gangen, også når musa tar over for tastaturet
    this.root.addEventListener('pointermove', (e) => {
      const b = e.pointerType === 'mouse' && e.target.closest('.item');
      if (b && b !== document.activeElement) b.focus({ preventScroll: true });
    });
    this.renderSettings();
    this.renderControls(COARSE.matches ? 'Touch' : 'Tastatur + mus');
  }

  renderSettings() {
    const rows = this.overlays.settings.querySelector('#s-rows');
    rows.innerHTML = '';
    for (const [title, fields] of GROUPS) {
      rows.appendChild(this.el(`<h3>${title}</h3>`));
      for (const f of fields) rows.appendChild(this.settingRow(f));
    }
  }

  settingRow([key, label, type, ...opt]) {
    const id = 'set-' + key;
    const save = (v) => { SETTINGS[key] = v; saveSettings(); this.onSettings(); };
    if (type === 'select') {
      const row = this.el(`<div class="row"><span id="${id}-l">${label}</span><div class="seg" role="group" aria-labelledby="${id}-l">${
        opt[0].map(([v, t]) => `<button data-v="${v}">${t}</button>`).join('')}</div></div>`);
      const btns = [...row.querySelectorAll('button')];
      const sync = () => btns.forEach((b) => { const on = b.dataset.v === SETTINGS[key]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      btns.forEach((b) => b.addEventListener('click', () => { save(b.dataset.v); sync(); }));
      sync();
      return row;
    }
    if (type === 'check') {
      const row = this.el(`<div class="row"><label for="${id}">${label}</label><input type="checkbox" role="switch" id="${id}" ${SETTINGS[key] ? 'checked' : ''}><span></span></div>`);
      row.querySelector('input').addEventListener('input', (e) => save(e.target.checked));
      return row;
    }
    const [min, max, step, fmt] = opt;
    const row = this.el(`<div class="row"><label for="${id}">${label}</label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${SETTINGS[key]}"><output for="${id}"></output></div>`);
    const el = row.querySelector('input'), out = row.querySelector('output');
    const sync = () => {
      out.textContent = fmt(+el.value);
      el.setAttribute('aria-valuetext', out.textContent);
      el.style.setProperty('--fill', `${((el.value - min) / (max - min)) * 100}%`);
    };
    el.addEventListener('input', () => { save(+el.value); sync(); });
    sync();
    return row;
  }

  renderControls(tab) {
    const tabs = this.overlays.controls.querySelector('#c-tabs');
    tabs.innerHTML = Object.keys(CONTROLS).map((t) => `<button class="tab ${t === tab ? 'on' : ''}" aria-pressed="${t === tab}" data-tab="${t}">${t}</button>`).join('');
    tabs.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
      this.renderControls(b.dataset.tab);
      tabs.querySelector('.tab.on').focus({ preventScroll: true });
    }));
    this.overlays.controls.querySelector('#c-pad').hidden = tab !== 'Håndkontroll';
    this.stopSetup();
    this.overlays.controls.querySelector('#c-keys').innerHTML =
      CONTROLS[tab].map(([k, d]) => `<dt>${k}</dt><dd>${d}</dd>`).join('');
  }

  renderGoals() {
    this.overlays.goals.querySelector('#g-list').replaceChildren(...GOALS.map((g) => {
      const li = Object.assign(document.createElement('li'), { textContent: g.text, className: this.store.goalDone(g.id) ? 'done' : '' });
      li.append(Object.assign(document.createElement('span'), { textContent: this.store.goalDone(g.id) ? 'Klart' : '' }));
      return li;
    }));
  }
  goalToast(g) {
    const left = GOALS.filter((x) => !this.store.goalDone(x.id)).length;
    this.toast(left ? `Oppdrag klart: ${g.text}` : `Alle oppdrag klart! Siste: ${g.text}`, 4000);
  }
  // Navn skrives av spillere: alltid textContent, aldri HTML
  renderRanks(sel, kind, mine, rows = this.store.list(kind)) {
    const ol = this.root.querySelector(sel);
    if (!rows.length) { ol.replaceChildren(Object.assign(document.createElement('li'), { className: 'empty', textContent: kind === 'run' ? 'Ingen runder ennå. Kjør en runde på 2 minutter for å komme på lista.' : 'Ingen linjer ennå. Land flere triks etter hverandre for å komme på lista.' })); return; }
    ol.replaceChildren(...rows.map((r) => {
      const li = document.createElement('li'); if (r === mine || r.mine) li.className = 'mine';
      if (r.place) li.style.counterSet = `r ${r.place}`;
      for (const [tag, text] of [['b', r.name], ['span', r.detail], ['strong', fmt(r.points)]]) li.append(Object.assign(document.createElement(tag), { textContent: text }));
      return li;
    }));
  }
  // Den felles lista. Svarer ikke nettet, vises lista på enheten i stedet
  async renderGlobal(sel, kind) {
    const rows = await this.online.top(kind).catch(() => null);
    if (rows) this.renderRanks(sel, kind, null, rows.map(pretty));
    return !!rows;
  }
  async renderBoard(kind) {
    this.overlays.board.querySelectorAll('.tab').forEach((b) => { const on = b.dataset.list === kind; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    this.boardKind = kind;
    const where = this.overlays.board.querySelector('#b-where');
    where.textContent = 'Henter topplista …';
    this.overlays.board.querySelector('#b-list').replaceChildren();
    const rows = await this.online.top(kind).catch(() => null);
    if (this.boardKind !== kind) return;                  // spilleren rakk å bytte fane
    if (rows) this.renderRanks('#b-list', kind, null, rows.map(pretty)); else this.renderRanks('#b-list', kind);
    where.textContent = rows ? 'Alle spillere' : 'Får ikke kontakt med den felles lista. Dette er resultatene på denne enheten.';
  }
  showResult(r, placed, sent) {
    const $ = (id) => this.overlays.result.querySelector(id);
    this.resultRow = placed?.row ?? null;
    $('#r-head').textContent = placed?.place === 1 ? 'Ny rekord!' : 'Runden er over';
    $('#r-points').textContent = `${fmt(r.points)} poeng`;
    $('#r-note').textContent = r.points ? `Beste linje ga ${fmt(r.bestLine)}.${placed ? ` Du er nummer ${placed.place} på denne enheten.` : ' Ikke nok til topplista denne gangen.'}` : 'Land triks etter hverandre uten å falle for å få poeng.';
    $('#r-name').hidden = !placed;
    $('#r-input').value = this.store.data.name;
    this.renderRanks('#r-list', 'run', this.resultRow);
    this.show('result');
    this.global = false;
    const id = (this.resultId = {});
    sent?.then(async (s) => {
      if (!s || id !== this.resultId) return;
      this.global = true;
      $('#r-name').hidden = false;
      const best = s.best > r.points ? ` Rekorden din er ${fmt(s.best)}.` : '';
      $('#r-note').textContent = `Beste linje ga ${fmt(r.bestLine)}.${best} Du er nummer ${s.place} av alle spillere.`;
      $('#r-head').textContent = s.place === 1 && !best ? 'Du leder topplista!' : best ? 'Runden er over' : 'Ny personlig rekord!';
      await this.renderGlobal('#r-list', 'run');
    });
    $('[data-a=run]').focus({ preventScroll: true });
  }

  show(name, returnTo) {
    if (name === 'start') this.root.querySelector('#g-count').textContent = `${GOALS.filter((g) => this.store.goalDone(g.id)).length} av ${GOALS.length}`;
    for (const [k, o] of Object.entries(this.overlays)) o.classList.toggle('on', k === name);
    if (returnTo !== undefined) this.returnTo = returnTo;
    this.open = name;
    document.body.classList.add('inmenu');
    const first = name === 'controls' || name === 'board' ? this.overlays[name].querySelector('.tab.on') : this.focusables()[0];
    first?.focus({ preventScroll: true });
  }
  hide() {
    for (const o of Object.values(this.overlays)) o.classList.remove('on');
    this.open = null;
    document.body.classList.remove('inmenu');
    document.activeElement?.blur?.();
  }
  // Ett steg tilbake: undermeny -> menyen den ble åpnet fra, pause -> spillet
  back() {
    if (this.pad.setup) { this.stopSetup(); return; }
    if (['settings', 'controls', 'goals', 'board'].includes(this.open)) this.show(this.returnTo ?? 'pause');
    else if (this.open === 'pause') this.hide();
    else if (this.open === 'result') { this.onHome(); this.show('start'); }
  }
  toggle() { if (this.open) this.back(); else this.show('pause'); }

  // Hvor stor del av skjermen menyen dekker (kameraet flytter motivet til den ledige delen)
  covered() {
    if (!this.open) return { x: 0, y: 0 };
    const r = this.overlays[this.open].firstElementChild.getBoundingClientRect();
    return r.width > innerWidth * 0.9 ? { x: 0, y: Math.min(0.7, r.height / innerHeight) } : { x: r.width / innerWidth, y: 0 };
  }

  showFirstHint() {
    if (COARSE.matches || this.padSeen) return;
    this.firstHint.classList.add('on');
    clearTimeout(this._ft);
    this._ft = setTimeout(() => this.firstHint.classList.remove('on'), 14000);
  }

  stopSetup() { if (this.pad?.setup) this.pad.setup = null; }
  // Viser hvilken kontroller som brukes og hva den sender akkurat nå, så feil er lette å finne
  padPanel() {
    const box = this.overlays.controls.querySelector('#c-pad');
    if (this.open !== 'controls' || box.hidden) { this.stopSetup(); return; }
    const $ = (id) => box.querySelector(id), put = (el, t) => { if (el.textContent !== t) el.textContent = t; }, p = this.pad;
    if (p.setup) {
      if (p.setup.poll()) { p.setup = null; this.toast('Kontrolleren er satt opp', 3000); return; }
      put($('#p-status'), p.setup.text); put($('#p-live'), `Steg ${p.setup.step + 1} av ${STEPS.length}`); put($('#p-setup'), 'Avbryt'); $('#p-reset').hidden = true;
      return;
    }
    put($('#p-setup'), 'Sett opp knappene');
    $('#p-reset').hidden = !p.connected || !isCustom(p.name);
    if (!p.connected) {
      put($('#p-status'), p.count ? 'Fant en ukjent enhet. Trykk en knapp på kontrolleren.' : 'Ingen kontroller funnet. Koble den til, og trykk en knapp på den.');
      put($('#p-live'), 'Hjelper det ikke: lukk Steam og andre kontrollerprogrammer, og bruk Chrome eller Edge.');
      return;
    }
    const n = p.now, on = [], arrows = (x, y) => (x < -0.4 ? '←' : x > 0.4 ? '→' : '') + (y < -0.4 ? '↑' : y > 0.4 ? '↓' : '');
    ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', '', '', '↑', '↓', '←', '→'].forEach((t, i) => { if (t && n.buttons[i] > 0.4) on.push(i > 11 ? `D-pad ${t}` : t); });
    const l = arrows(n.axes[0], n.axes[1]), r = arrows(n.axes[2], n.axes[3]);
    if (l) on.push(`venstre stikke ${l}`); if (r) on.push(`høyre stikke ${r}`);
    put($('#p-status'), `Bruker: ${p.name.split('(')[0].trim().slice(0, 40) || 'ukjent kontroller'}`);
    put($('#p-live'), on.length ? `Du trykker: ${on.join(', ')}` : 'Trykk på knappene for å teste dem. Stemmer det ikke, sett dem opp selv.');
  }

  focusables() { return this.open ? [...this.overlays[this.open].querySelectorAll('button,input')].filter((e) => e.offsetParent !== null) : []; }
  move(d) {
    const f = this.focusables(), i = f.indexOf(document.activeElement);
    const n = f[i < 0 ? 0 : (i + d + f.length) % f.length];
    n?.focus({ preventScroll: true });
    n?.scrollIntoView({ block: 'nearest' });
  }
  adjust(d) {
    const a = document.activeElement;
    if (a?.type === 'range') { d > 0 ? a.stepUp() : a.stepDown(); a.dispatchEvent(new Event('input', { bubbles: true })); }
    else if (a?.closest?.('.seg,.tabs')) this.move(d);
  }
  keyNav(e) {
    if (!this.open) return;
    if (e.target.type === 'text') { if (e.code === 'Enter') this.move(1); if (!e.code.startsWith('Arrow') || /Left|Right/.test(e.code)) return; }
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') this.move(e.code === 'ArrowDown' ? 1 : -1);
    else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') this.adjust(e.code === 'ArrowRight' ? 1 : -1);
    else return;
    e.preventDefault();
  }
  // Menynavigasjon med håndkontroll
  padNav(pad) {
    if (!this.open) return;
    if (pad.menuDown) this.move(1);
    if (pad.menuUp) this.move(-1);
    if (pad.menuRight) this.adjust(1);
    if (pad.menuLeft) this.adjust(-1);
    if (pad.menuOk) document.activeElement?.click?.();
    if (pad.menuBack) this.back();
  }

  showPadToast(name) {
    this.padSeen = true;
    this.firstHint.classList.remove('on');
    this.toast(`Håndkontroll tilkoblet: ${name.split('(')[0].trim().slice(0, 40)}`);
  }
  toast(text, ms = 2500) {
    this.padToast.textContent = text;
    this.padToast.style.display = 'block';
    clearTimeout(this._pt);
    this._pt = setTimeout(() => { this.padToast.style.display = 'none'; }, ms);
  }

  // --- HUD ---
  // Linja: trikset du nettopp landet er størst, de forrige står foran
  renderLine() {
    const sc = this.score, h = this.h, msg = sc.message;
    const items = sc.items.map((i) => ({ n: i.name, i })).slice(-4);
    if (items.length) {
      h.line.replaceChildren(...items.map(({ n }, k) => Object.assign(document.createElement(k === items.length - 1 ? 'b' : 'span'), { textContent: n, className: k === items.length - 1 ? 'hit' : '' })));
      this.firstHint.classList.remove('on');
    } else if (msg?.bad) h.line.replaceChildren(Object.assign(document.createElement('b'), { textContent: msg.text, className: 'hit' }));
    h.line.className = 'line' + (items.length || msg?.bad ? ' on' : '') + (msg?.bad && !items.length ? ' bad' : '');
    h.pts.className = 'pts' + (msg && !msg.bad && !items.length ? ' bank' : '');
    if (!items.length) {
      h.pts.textContent = !msg ? '' : msg.bad ? (msg.lost ? `Mistet ${fmt(msg.lost)} poeng` : '') : msg.text;
      this.msgAt = msg ? performance.now() : 0;
    }
  }

  updateHud(s) {
    const h = this.h;
    h.speed.textContent = Math.round(s.speed * 3.6);
    h.fakie.hidden = !s.fakie;
    const sc = this.score;
    if (sc.version !== this.seen) { this.seen = sc.version; this.renderLine(); }
    if (sc.items.length) {
      const m = sc.mult, last = sc.items.at(-1), b = h.line.lastElementChild;
      h.pts.textContent = m > 1 ? `${fmt(sc.points / m)} × ${m}` : fmt(sc.points);
      const label = last.kind === 'grind' || last.kind === 'manual' ? `${last.name} ${num(last.time, 1)} s` : last.name;
      if (b.textContent !== label) b.textContent = label;
    } else if (this.msgAt && performance.now() - this.msgAt > 2000) { this.msgAt = 0; h.line.classList.remove('on'); h.pts.textContent = ''; }
    const run = sc.mode === 'run';
    h.run.hidden = !run && !sc.total;
    if (!h.run.hidden) {
      h.total.textContent = fmt(sc.total);
      const t = Math.ceil(sc.time);
      h.time.textContent = !run ? 'poeng' : t ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : 'Fullfør linja!';
      h.run.classList.toggle('low', run && t <= 10);
    }
    h.rot.textContent = s.rotation ?? (s.air > 0.35 ? `${num(s.air, 1)} s i lufta` : '');
    // Balansemåler: posisjon 0..1, trygg sone [a,b]. Vises bare når den trengs.
    h.bal.classList.toggle('on', !!s.balance.active || s.balance.danger > 0.35);
    h.label.textContent = s.balance.label;
    h.dot.style.left = `${(s.balance.pos * 100).toFixed(1)}%`;
    h.dot.style.background = s.balance.danger > 0.75 ? 'var(--fall)' : 'var(--curb)';
    h.zone.style.left = `${s.balance.zone[0] * 100}%`;
    h.zone.style.width = `${(s.balance.zone[1] - s.balance.zone[0]) * 100}%`;
    h.dbg.style.display = s.debugText ? 'block' : 'none';
    if (s.debugText) h.dbg.textContent = s.debugText;
  }
}
