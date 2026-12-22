// Håndkontroll (Gamepad API). padmap.js velger riktig enhet og oversetter den til standardoppsettet.
//
//  Venstre stikke   ← → lene / sving / balanse på rail     ↑ dytt  ↓ brems / balanse i manual
//  RT / LT          dytt / brems (analogt)
//  Høyre stikke     flikk-triks (Skate-stil): rask bevegelse fra midten = triks i den retningen
//                   trekk ned og hold = huk, flikk så opp = ollie med fullt huk
//  A                hold = huk, slipp = ollie
//  X / Y / B        kickflip / heelflip / pop shove-it (snarveier)
//  LB / RB          manual / nose manual
//  D-pad            kamera: ← → roter, ↑ ↓ zoom
//  Start            meny      Select/Back   reset
import { SETTINGS } from './settings.js';
import { Picker, read } from './padmap.js';

const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

export function createGamepad(flick) {
  const st = {
    connected: false, name: '',
    steer: 0, throttle: 0, ollie: false,
    camYaw: 0, camZoom: 0,
    onStart: null, onBack: null, onConnect: null,
  };
  const prev = new Array(17).fill(false);
  const picker = new Picker();
  let key = null, stickDir = '', stickAt = 0;
  // Høyre stikke
  let centeredAt = performance.now(), wasCentered = true, downHold = false, downAt = 0, lastFire = 0;

  const dz = (v) => {
    const d = SETTINGS.padDeadzone;
    return Math.abs(v) < d ? 0 : Math.sign(v) * (Math.abs(v) - d) / (1 - d);
  };


  st.poll = () => {
    st.menuUp = st.menuDown = st.menuLeft = st.menuRight = st.menuOk = st.menuBack = false;
    const raw = st.setup ? null : picker.pick();
    st.count = picker.count ?? 0;
    if (!raw) { st.connected = false; key = null; st.steer = st.throttle = st.camYaw = st.camZoom = 0; st.ollie = false; prev.fill(false); return; }
    // Ny eller annen kontroller i bruk
    if (key !== `${raw.index}|${raw.id}`) { key = `${raw.index}|${raw.id}`; st.connected = true; st.name = raw.id; st.standard = raw.mapping === 'standard'; prev.fill(false); st.onConnect?.(raw.id); }
    const gp = read(raw);
    st.now = gp;
    const b = (i) => gp.buttons[i] > 0.5;
    const val = (i) => gp.buttons[i];
    const pressed = (i) => b(i) && !prev[i];

    // Venstre stikke + avtrekkere
    const lx = dz(gp.axes[0] ?? 0), ly = dz(gp.axes[1] ?? 0);
    st.steer = -lx;                                  // venstre = positiv lene
    st.throttle = Math.max(-1, Math.min(1, -ly + val(BTN.RT) - val(BTN.LT)));

    // Høyre stikke: flikk
    //  * fra midten til kanten på < 0,2 s           => flikk i den retningen (styrke etter hvor raskt)
    //  * rolig ned og hold                          => huk (som å holde A)
    //  * fra huk nede, raskt opp (eller skrått opp) => pop med fullt huk
    const rx = gp.axes[2] ?? 0, ry = gp.axes[3] ?? 0;
    const mag = Math.hypot(rx, ry), now = performance.now();
    if (mag < 0.25) { centeredAt = now; wasCentered = true; downHold = false; }
    else if (mag > 0.85 && now - lastFire > 250) {
      const dt = (now - centeredAt) / 1000;
      if (wasCentered && dt < 0.2) {
        flick.emit(rx / mag, -ry / mag, Math.min(1, Math.max(0.3, (0.2 - dt) / 0.16 + 0.3)));
        lastFire = now; wasCentered = false;
      } else if (wasCentered && ry > 0.7) {
        downHold = true; downAt = now; wasCentered = false;
      } else if (downHold && ry < -0.7 && now - downAt < 2000) {
        flick.emit(rx / mag, -ry / mag, 1);
        lastFire = now; downHold = false;
      } else wasCentered = false;
    }

    st.ollie = b(BTN.A) || downHold;
    if (pressed(BTN.X)) flick.emit(-0.6, 0.8, 0.75);
    if (pressed(BTN.Y)) flick.emit(0.6, 0.8, 0.75);
    if (pressed(BTN.B)) flick.emit(-1, 0, 0.8);
    if (pressed(BTN.LB)) flick.emit(0, -1, 0.5);
    if (pressed(BTN.RB)) flick.emit(-0.6, -0.8, 0.5);
    if (pressed(BTN.START)) st.onStart?.();
    if (pressed(BTN.BACK)) st.onBack?.();
    st.camYaw = (b(BTN.LEFT) ? 1 : 0) - (b(BTN.RIGHT) ? 1 : 0);
    st.camZoom = (b(BTN.DOWN) ? 1 : 0) - (b(BTN.UP) ? 1 : 0);
    // Menynavigasjon
    st.menuLeft = pressed(BTN.LEFT); st.menuRight = pressed(BTN.RIGHT);
    st.menuUp = pressed(BTN.UP); st.menuDown = pressed(BTN.DOWN); st.menuOk = pressed(BTN.A); st.menuBack = pressed(BTN.B);
    // Venstre stikke i menyene: ett steg per utslag, gjentar seg når den holdes
    const dir = Math.abs(ly) > 0.5 ? (ly < 0 ? 'menuUp' : 'menuDown') : Math.abs(lx) > 0.5 ? (lx < 0 ? 'menuLeft' : 'menuRight') : '';
    if (dir !== stickDir) { stickDir = dir; stickAt = now + 380; if (dir) st[dir] = true; }
    else if (dir && now > stickAt) { stickAt = now + 130; st[dir] = true; }
    for (let i = 0; i < prev.length; i++) prev[i] = b(i);
  };
  return st;
}
