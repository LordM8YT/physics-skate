// Touch-styring. Pointer events => multitouch på iOS Safari og Android Chrome.
//  Venstre halvdel (nede): flytende stikke. Sideveis = lene/balanse på rail, opp = dytt, ned = brems/balanse i manual.
//  Høyre side (nede): sveip for triks. DYTT- og OLLIE-knapper.
//  Øverst: dra for å rotere kameraet, klyp for zoom.

export const TOUCH = {
  stickRadius: 60,   // px – hvor langt tommelen må dra for fullt utslag (skaleres med skjermen)
  deadZone: 0.12,
  sensitivity: 1.0,  // ganger med utslaget (kan justeres i innstillinger senere)
};

export function createTouchControls(flick) {
  const state = { lean: 0, throttle: 0, pushBtn: false, ollieBtn: false, active: false };
  const enabled = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');
  if (!enabled) return state;
  state.active = true;
  TOUCH.stickRadius = Math.round(Math.max(45, Math.min(80, Math.min(innerWidth, innerHeight) * 0.13)));

  const css = document.createElement('style');
  css.textContent = `
    .tc-zone{position:fixed;left:0;bottom:0;width:50%;height:62%;touch-action:none;z-index:5}
    .tc-cam{position:fixed;left:0;top:0;width:100%;height:38%;touch-action:none;z-index:4}
    @media (max-height:420px){.tc-push{width:80px!important;height:80px!important}.tc-ollie{bottom:calc(max(20px,env(safe-area-inset-bottom)) + 92px)!important}}
    .tc-flick{position:fixed;right:0;bottom:0;width:50%;height:62%;touch-action:none;z-index:5}
    .tc-fhint{position:fixed;right:calc(max(24px,env(safe-area-inset-right)) + 146px);bottom:max(20px,env(safe-area-inset-bottom));color:#fff;background:rgba(27,34,48,.72);padding:10px 14px;
      font:650 13px/1.35 "Archivo Variable",system-ui;pointer-events:none;z-index:6;display:grid;grid-template-columns:repeat(3,auto);gap:6px 14px;text-align:center}
    .tc-fhint b{grid-column:1/4;color:#f2c230}
    @media (orientation:portrait){.tc-fhint{right:16px;bottom:270px}}
    .tc-base,.tc-knob{position:fixed;border-radius:50%;pointer-events:none;z-index:6;display:none;transform:translate(-50%,-50%)}
    .tc-base{width:${TOUCH.stickRadius * 2}px;height:${TOUCH.stickRadius * 2}px;border:3px solid rgba(255,255,255,.75);background:rgba(27,34,48,.3)}
    .tc-knob{width:56px;height:56px;background:#f2c230}
    .tc-push{position:fixed;right:max(24px,env(safe-area-inset-right));bottom:max(28px,env(safe-area-inset-bottom));width:96px;height:96px;border-radius:50%;
      border:0;background:rgba(27,34,48,.72);color:#fff;font:800 17px "Archivo Variable",system-ui;z-index:6;touch-action:none;user-select:none;-webkit-user-select:none}
    .tc-ollie{bottom:calc(max(28px,env(safe-area-inset-bottom)) + 112px);right:calc(max(24px,env(safe-area-inset-right)) + 40px)}
    .tc-push.on{background:#f2c230;color:#1b2230}
    .tc-hint{position:fixed;left:max(16px,env(safe-area-inset-left));bottom:max(20px,env(safe-area-inset-bottom));color:#fff;background:rgba(27,34,48,.72);padding:10px 14px;font:650 13px/1.5 "Archivo Variable",system-ui;pointer-events:none;z-index:6}
    .tc-push,.tc-hint,.tc-fhint{-webkit-touch-callout:none}
    #help{display:none}`;
  document.head.appendChild(css);

  const zone = Object.assign(document.createElement('div'), { className: 'tc-zone' });
  const base = Object.assign(document.createElement('div'), { className: 'tc-base' });
  const knob = Object.assign(document.createElement('div'), { className: 'tc-knob' });
  const push = Object.assign(document.createElement('button'), { className: 'tc-push', textContent: 'Dytt' });
  const hint = Object.assign(document.createElement('div'), { className: 'tc-hint', innerHTML: '<b style="color:#f2c230">Dra her for å styre</b><br>Sidelengs: sving<br>Opp: dytt<br>Ned: brems' });
  const ollie = Object.assign(document.createElement('button'), { className: 'tc-push tc-ollie', textContent: 'Ollie' });
  // Høyre side: sveip for triks (hold = huk, sveip = pop + triks)
  const fzone = Object.assign(document.createElement('div'), { className: 'tc-flick' });
  const fhint = Object.assign(document.createElement('div'), { className: 'tc-fhint',
    innerHTML: '<b>Sveip her for triks</b><span>↖<br>Kickflip</span><span>↑<br>Ollie</span><span>↗<br>Heelflip</span><span>↙<br>Nose manual</span><span>↓<br>Manual</span><span>← →<br>Shove-it</span>' });
  if (flick) flick.attach(fzone);
  const cam = Object.assign(document.createElement('div'), { className: 'tc-cam' });
  state.cameraZone = cam;
  document.body.append(cam, zone, fzone, base, knob, push, ollie, hint, fhint);
  fzone.addEventListener('pointerdown', () => { fhint.style.display = 'none'; });

  let stickId = null, ox = 0, oy = 0;
  const shape = (v) => {
    const a = Math.abs(v);
    if (a < TOUCH.deadZone) return 0;
    return Math.sign(v) * Math.min(1, ((a - TOUCH.deadZone) / (1 - TOUCH.deadZone)) * TOUCH.sensitivity);
  };
  zone.addEventListener('pointerdown', (e) => {
    if (stickId !== null) return;
    stickId = e.pointerId; ox = e.clientX; oy = e.clientY;
    try { zone.setPointerCapture(e.pointerId); } catch {}
    for (const el of [base, knob]) { el.style.display = 'block'; el.style.left = ox + 'px'; el.style.top = oy + 'px'; }
    hint.style.display = 'none';
    e.preventDefault();
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickId) return;
    let dx = e.clientX - ox, dy = e.clientY - oy;
    const d = Math.hypot(dx, dy), R = TOUCH.stickRadius;
    if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.left = ox + dx + 'px'; knob.style.top = oy + dy + 'px';
    state.lean = -shape(dx / R);      // venstre = positiv lene
    state.throttle = -shape(dy / R);  // opp = dytt, ned = brems
  });
  const end = (e) => {
    if (e.pointerId !== stickId) return;
    stickId = null; state.lean = 0; state.throttle = 0;
    base.style.display = knob.style.display = 'none';
  };
  zone.addEventListener('pointerup', end);
  zone.addEventListener('pointercancel', end);

  const setPush = (on) => (e) => { state.pushBtn = on; push.classList.toggle('on', on); e.preventDefault(); };
  push.addEventListener('pointerdown', (e) => { try { push.setPointerCapture(e.pointerId); } catch {} setPush(true)(e); });
  push.addEventListener('pointerup', setPush(false));
  push.addEventListener('pointercancel', setPush(false));
  push.addEventListener('contextmenu', (e) => e.preventDefault());
  // OLLIE: hold = huk deg, slipp = pop
  const setOllie = (on) => (e) => { state.ollieBtn = on; ollie.classList.toggle('on', on); e.preventDefault(); };
  ollie.addEventListener('pointerdown', (e) => { try { ollie.setPointerCapture(e.pointerId); } catch {} setOllie(true)(e); });
  ollie.addEventListener('pointerup', setOllie(false));
  ollie.addEventListener('pointercancel', setOllie(false));
  ollie.addEventListener('contextmenu', (e) => e.preventDefault());

  return state;
}
