// Rytterens balanse (fase 4b): kroppen er en invertert pendel med fot-punkt på brettet.
// Den kjenner effektiv tyngde i brettets ramme: g_eff = g - a_brett. Akselererer brettet frem,
// tipper kroppen bakover; bremser det brått, tipper kroppen frem. Triller du fritt i en rampe
// er g_eff vinkelrett på brettet, og ingenting tipper.
//
// En PD-regulator med BEGRENSET styrke (muskler) holder kroppen oppe og lener seg inn i
// akselerasjonen den forventer. Store forstyrrelser (vegg, dårlig landing) overvelder den => fall.
import * as THREE from 'three';

export const BALANCE = {
  L: 0.95,            // m – fra føttene til kroppens tyngdepunkt
  Kp: 45,             // 1/s²
  Kd: 9,              // 1/s
  maxCtrl: 16,        // rad/s² – så hardt muskler kan rette opp (mer forstyrrelse enn dette = du mister den)
  anticipate: 0.2,    // s – hvor fort rytteren tilpasser seg en jevn akselerasjon (sving, brems)
  maxAnticipate: 0.8, // rad – maks den lener seg inn i forventet akselerasjon (~45°)
  fallAngle: 45,      // grader avvik fra likevekt (retningen effektiv tyngde peker) – forbi dette er det over
  disturbFilter: 0.02,// s – glatter støy fra fjæringen
  minLoad: 4,         // m/s² – under dette (nesten vektløs) kan du ikke miste balansen
};

const G = new THREE.Vector3(0, -9.81, 0);

export class Balance {
  constructor() { this.reset(); }

  reset(wx = 0, wz = 0) {
    this.th = new THREE.Vector2(0, 0);   // x = langs brettet (+ mot nesen), y = sideveis (+ mot +z)
    this.w = new THREE.Vector2(wx, wz);
    this.prevV = null;
    this.e = null;      // effektiv tyngde i brettets ramme (x langs, n normal, z side), lett glattet
    this.eSlow = null;  // samme, sakte glattet (det rytteren forventer)
  }

  // dt, brettets fart (verden), brettets akser (verden), ekstra ønsket lene (rad) fra spilleren
  update(dt, v, fwd, up, side, intent = { x: 0, z: 0 }) {
    if (!this.prevV) {
      // Første måling etter landing/reset: rytteren forventer ren tyngde (ikke landingsstøtet)
      this.prevV = v.clone();
      const g0 = new THREE.Vector3(G.dot(fwd), -G.dot(up), G.dot(side));
      this.e = g0.clone(); this.eSlow = g0.clone();
      return false;
    }
    const aRaw = v.clone().sub(this.prevV).divideScalar(dt);
    this.prevV.copy(v);
    // Effektiv tyngde g - a, uttrykt i brettets (roterende) ramme. Glattes i DENNE rammen,
    // ellers peker en forsinket verdi feil vei når brettet roterer raskt (quarter pipe).
    const eff = G.clone().sub(aRaw);
    const now = new THREE.Vector3(eff.dot(fwd), -eff.dot(up), eff.dot(side));
    this.e.lerp(now, 1 - Math.exp(-dt / BALANCE.disturbFilter));
    this.eSlow.lerp(now, 1 - Math.exp(-dt / BALANCE.anticipate));
    const ex = this.e.x, en = this.e.y, ez = this.e.z;
    const exS = this.eSlow.x, enS = this.eSlow.y, ezS = this.eSlow.z;

    const B = BALANCE, L = B.L;
    const lim = (a) => THREE.MathUtils.clamp(a, -B.maxAnticipate, B.maxAnticipate);
    // Mål: len inn i forventet akselerasjon (tan θ = -e_t / e_n) + spillerens ønske
    const tx = lim(Math.atan2(-exS, Math.max(1, enS))) + intent.x;
    const tz = lim(Math.atan2(-ezS, Math.max(1, enS))) + intent.z;
    const axis = (th, w, et, target) => {
      const grav = (et * Math.cos(th) + en * Math.sin(th)) / L;
      const u = THREE.MathUtils.clamp(B.Kp * (target - th) - B.Kd * w, -B.maxCtrl, B.maxCtrl);
      return grav + u;
    };
    const ax = axis(this.th.x, this.w.x, ex, tx);
    const az = axis(this.th.y, this.w.y, ez, tz);
    this.w.x += ax * dt; this.w.y += az * dt;
    this.th.x += this.w.x * dt; this.th.y += this.w.y * dt;
    // Fall = kroppen er for langt fra likevekt (retningen effektiv tyngde peker akkurat nå)
    // Nesten vektløs (stall på vert, over coping): føttene presses knapt mot brettet, likevekten er udefinert.
    if (enS < B.minLoad) { this.dev = 0; return false; }
    const eqx = lim(Math.atan2(-exS, enS)), eqz = lim(Math.atan2(-ezS, enS));
    this.dev = Math.max(Math.abs(this.th.x - eqx), Math.abs(this.th.y - eqz));
    return this.dev > THREE.MathUtils.degToRad(B.fallAngle);
  }
}
