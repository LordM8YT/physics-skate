// Håndkontroll (Gamepad API, "standard" mapping: Xbox/PlayStation/Switch Pro i nettleseren).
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

const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

export function createGamepad(flick) {
  const st = {
    connected: false, name: '',
    steer: 0, throttle: 0, ollie: false,
    camYaw: 0, camZoom: 0,
    onStart: null, onBack: null, onConnect: null,
  };
  const prev = new Array(17).fill(false);
  // Høyre stikke
  let centeredAt = performance.now(), wasCentered = true, downHold = false, downAt = 0, lastFire = 0;

  const dz = (v) => {
    const d = SETTINGS.padDeadzone;
    return Math.abs(v) < d ? 0 : Math.sign(v) * (Math.abs(v) - d) / (1 - d);
  };

  addEventListener('gamepadconnected', (e) => { st.connected = true; st.name = e.gamepad.id; st.onConnect?.(e.gamepad.id); });
  addEventListener('gamepaddisconnected', () => { st.connected = false; });

  st.poll = () => {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = [...pads].find((p) => p && p.connected);
    if (!gp) { st.connected = false; st.steer = st.throttle = 0; st.ollie = false; return; }
    if (!st.connected) { st.connected = true; st.name = gp.id; st.onConnect?.(gp.id); }
    const b = (i) => !!gp.buttons[i]?.pressed;
    const val = (i) => gp.buttons[i]?.value ?? 0;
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
    for (let i = 0; i < prev.length; i++) prev[i] = b(i);
  };
  return st;
}
