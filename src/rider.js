// Rytteren. Tre tilstander:
//  riding – står på brettet; massen hans er lagt inn i brettets rigid body (stabilt og billig)
//  air    – etter pop: egen rigid body (kapsel). Føttene holder brettet med en fjær; fang = slå sammen
//  bailed – falt: kapselen ruller fritt (alle rotasjoner på), brettet går sin vei
// Overgangene bevarer bevegelsesmengde (impuls), så ingen fart oppstår eller forsvinner.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { Figure, pose } from './figure.js';
import { Balance, BALANCE } from './balance.js';
import { AIR as A, RIDER, BOARD as B, TRICK as T, MANUAL as MN, GROUPS, groups } from './config.js';

const UP = new THREE.Vector3(0, 1, 0);
const v3 = (o) => new THREE.Vector3(o.x, o.y, o.z);
const q4 = (o) => new THREE.Quaternion(o.x, o.y, o.z, o.w);
// Kapselens treghetsmoment rundt lengdeaksen (½ m r²)
const RIDER_YAW_INERTIA = 0.5 * RIDER.mass * A.radius ** 2;
const yawQuat = (yaw) => new THREE.Quaternion().setFromAxisAngle(UP, yaw);

export class Rider {
  constructor(scene, world, board) {
    this.world = world;
    this.board = board;
    this.state = 'riding';
    this.body = null;
    this.collider = null;
    this.crouch = 0;          // s holdt nede
    this.ollieHeld = false;
    this.airTime = 0;
    this.lastAir = 0;         // sist målte lufttid
    this.status = '';         // tekst til HUD
    this.statusTime = 0;
    this.bailTimer = 0;
    this.tipTimer = 0;
    this.stats = { pops: 0, lands: 0, bails: 0 };
    this.events = [];         // landede triks og fall, leses av score.js

    this.figure = new Figure(scene, world);
    this.balance = new Balance();
  }

  setStatus(text) { this.status = text; this.statusTime = 1.5; }

  // Punktet på decket der føttene står (verden)
  deckPoint() {
    const b = this.board.body;
    return v3(b.translation()).add(UP.clone().applyQuaternion(q4(b.rotation())).multiplyScalar(A.deckTop));
  }

  // --- Lag rytterkroppen (fra brettets tilstand) ---
  spawnBody(linvel, enableTumble) {
    const b = this.board.body;
    const bq = q4(b.rotation());
    const up = UP.clone().applyQuaternion(bq);
    // Står han på et skrått brett, starter han likevel loddrett over føttene
    const pos = this.deckPoint().addScaledVector(up, 0.01).addScaledVector(UP, A.footToCom);
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pos.x, pos.y, pos.z)
        .setRotation(yawQuat(this.board.yaw()))
        .setLinvel(linvel.x, linvel.y, linvel.z)
        .setCcdEnabled(true)
        .setCanSleep(false)
    );
    const vol = Math.PI * A.radius ** 2 * (2 * A.halfHeight) + (4 / 3) * Math.PI * A.radius ** 3;
    this.collider = this.world.createCollider(
      RAPIER.ColliderDesc.capsule(A.halfHeight, A.radius)
        .setDensity(RIDER.mass / vol)
        .setFriction(0.8)
        .setCollisionGroups(groups(GROUPS.RIDER, ~GROUPS.BOARD)),
      body
    );
    // I lufta: bare yaw (spinn). Ved fall: alt løst.
    body.setEnabledRotations(enableTumble, true, enableTumble, true);
    // Rytteren har samme svingfart som brettet han sto på
    body.setAngvel({ x: 0, y: this.board.body.angvel().y, z: 0 }, true);
    this.body = body;
  }

  removeBody() {
    if (!this.body) return;
    this.world.removeRigidBody(this.body);
    this.body = null;
    this.collider = null;
  }

  // Flikk -> triks. Returnerer null hvis flikket ikke betyr noe (f.eks. nedover).
  static classify(f) {
    const ang = THREE.MathUtils.radToDeg(Math.atan2(f.x, f.y)); // 0 = opp, + = høyre
    const a = Math.abs(ang), side = ang < 0 ? -1 : 1;
    if (a <= T.ollieCone) return { kind: 'ollie', power: f.power };
    if (a <= T.flipCone) return { kind: 'flip', dir: side < 0 ? 1 : -1, power: f.power }; // venstre = kickflip
    if (a <= T.shoveCone) return { kind: 'shove', dir: -side, power: f.power, pop: f.power >= T.shovePowerSplit };
    if (a >= MN.cone) return { kind: 'manual', dir: -1 };
    if (a >= MN.noseCone) return { kind: 'manual', dir: 1 };
    return null;
  }

  // --- Pop: halen slår i bakken (brettet opp + nese opp), rytteren hopper. Triks gir brettet spinn. ---
  pop(trick = { kind: 'ollie', power: 0 }) {
    const b = this.board.body;
    let s = A.minPop + (1 - A.minPop) * Math.min(1, this.crouch / A.crouchMax);
    if (trick.kind !== 'ollie' || trick.power) s = Math.max(s, 0.6 + 0.4 * trick.power); // hardt flikk = høyt pop
    if (trick.kind === 'shove' && !trick.pop) s = T.shovePopLow;
    const v = v3(b.linvel());
    const bq = q4(b.rotation());
    const up = UP.clone().applyQuaternion(bq);
    const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(bq);
    const side = new THREE.Vector3(0, 0, 1).applyQuaternion(bq); // rotasjon rundt +Z = nese opp
    const lerp = (r, p) => r[0] + (r[1] - r[0]) * p;

    if (this.board.grind) { this.board.grindResult = this.board.grind; this.board.grind = null; }
    this.spawnBody(v.clone().addScaledVector(UP, A.riderJump * s), false);
    this.board.setMounted(false);

    let boardPop = A.boardPop * s, pitch = A.popPitch * s;
    const w = v3(b.angvel());
    this.feetOff = false;
    if (trick.kind === 'flip' || trick.kind === 'shove') {
      // Brettet skal holde seg ved føttene mens det roterer
      boardPop = A.riderJump * s * T.flipBoardPop;
      pitch *= T.flipPitchScale;
      this.feetOff = true; // føttene slipper brettet til det har rotert rundt
    }
    if (trick.kind === 'flip') w.addScaledVector(fwd, trick.dir * lerp(T.flipRate, trick.power));
    if (trick.kind === 'shove') w.addScaledVector(up, trick.dir * lerp(T.shoveRate, trick.power));
    w.addScaledVector(side, pitch);
    b.setLinvel(v.clone().addScaledVector(up, boardPop), true);
    b.setAngvel(w, true);

    this.trick = trick;
    this.popFakie = !!this.board.fakie;   // poppet mens brettet rullet hale først
    this.rollAcc = 0; this.yawAcc = 0; this.spinAcc = 0;
    this.state = 'air';
    this.airTime = 0;
    this.stats.pops++;
    this.popStrength = s;
  }

  // Brettet er symmetrisk: rytterens orientering eller 180° rundt, det som er nærmest brettet
  boardTarget() {
    const rQ = q4(this.body.rotation()), bq = q4(this.board.body.rotation());
    const t0 = rQ.clone(), t1 = rQ.clone().multiply(yawQuat(Math.PI));
    return Math.abs(t0.dot(bq)) >= Math.abs(t1.dot(bq)) ? t0 : t1;
  }
  // Rotasjonsfeil (akse * vinkel) fra brettet til mål
  boardError() {
    const err = this.boardTarget().multiply(q4(this.board.body.rotation()).invert());
    if (err.w < 0) { err.x *= -1; err.y *= -1; err.z *= -1; err.w *= -1; }
    const ang = 2 * Math.acos(Math.min(1, err.w));
    return ang > 1e-4 ? new THREE.Vector3(err.x, err.y, err.z).normalize().multiplyScalar(ang) : new THREE.Vector3();
  }

  // Navn ut fra MÅLT rotasjon (ikke ut fra knappen som ble trykket)
  trickName() {
    const flips = Math.round(this.rollAcc / (2 * Math.PI));
    const shoves = Math.round(this.yawAcc / Math.PI);
    const spins = Math.round(this.spinAcc / Math.PI);
    const n = Math.abs(flips), sh = Math.abs(shoves);
    const mult = (k) => (k === 2 ? 'Double ' : k === 3 ? 'Triple ' : k > 3 ? `${k}x ` : '');
    const flipBase = flips > 0 ? 'kickflip' : 'heelflip';
    let name;
    if (n && sh === 1) name = 'Varial ' + flipBase;
    else if (n && sh === 2) name = '360 flip';
    else if (n) name = mult(n) + flipBase;
    else if (sh) name = (sh === 2 ? '360 ' : '') + (this.popStrength > 0.55 ? 'pop shove-it' : 'shove-it');
    else name = 'ollie';
    const deg = Math.abs(spins) * 180;
    if (this.popFakie) {
      // Fakie: 180 ut av fakie = half-cab, 360 = full-cab
      if (deg === 180) name = name === 'ollie' ? 'half-cab' : `half-cab ${name}`;
      else if (deg === 360) name = name === 'ollie' ? 'full-cab' : `full-cab ${name}`;
      else name = (deg ? `${deg} ` : '') + `fakie ${name}`;
    } else if (deg) name = `${deg} ${name}`;
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  // --- Fang brettet: slå sammen kroppene med bevaring av bevegelsesmengde ---
  mount() {
    const b = this.board.body;
    const mb = B.mass, mr = RIDER.mass, M = mb + mr;
    const vb = v3(b.linvel()), vr = v3(this.body.linvel());
    // Bevaring av bevegelsesmengde, men farten INN mot underlaget tas opp av beina (energien går i knærne).
    const v = vb.clone().multiplyScalar(mb).addScaledVector(vr, mr).divideScalar(M);
    const n = this.ground?.count ? this.ground.normal : UP;
    const into = v.dot(n);
    if (into < 0) v.addScaledVector(n, -into * A.legAbsorb);
    // Spinn: føttene som lander stopper det meste av rotasjonen (friksjon mot grip-tapen)
    const wb = v3(b.angvel()), wr = v3(this.body.angvel());
    const w = new THREE.Vector3(wb.x * 0.1, wr.y * 0.3 + wb.y * 0.05, wb.z * 0.1);
    // Balansen arver fartsforskjellen kropp/brett: lander du med kroppen foran brettet, tipper du frem
    {
      const bq = q4(b.rotation());
      const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(bq), side = new THREE.Vector3(0, 0, 1).applyQuaternion(bq);
      const dv = vr.clone().sub(v3(b.linvel()));
      this.balance.reset(dv.dot(fwd) / BALANCE.L, dv.dot(side) / BALANCE.L);
    }
    this.removeBody();
    this.board.setMounted(true);
    b.setLinvel(v, true);
    b.setAngvel(w, true);
    this.state = 'riding';
    this.lastAir = this.airTime;
    this.lastTrick = this.trickName();
    this.events.push({ type: 'trick', name: this.lastTrick, air: this.airTime, fakie: this.popFakie,
      flips: Math.round(this.rollAcc / (2 * Math.PI)), shoves: Math.round(this.yawAcc / Math.PI), spins: Math.round(this.spinAcc / Math.PI) });
    this.stats.lands++;
    this.tipTimer = 0;
  }

  // --- Fall: figuren blir en ragdoll med samme fart som kroppen hadde ---
  bail(reason) {
    const b = this.board.body;
    this.poseNow();
    let vel;
    if (this.body) {
      const c = v3(this.body.translation()), v = v3(this.body.linvel()), w = v3(this.body.angvel());
      vel = (p) => v.clone().add(w.clone().cross(p.clone().sub(c)));
    } else {
      const c = v3(b.translation()), v = v3(b.linvel()), w = v3(b.angvel());
      vel = (p) => v.clone().add(w.clone().cross(p.clone().sub(c)));
    }
    this.removeBody();
    if (this.board.mounted) this.board.setMounted(false);
    const parts = this.figure.makeRagdoll(vel);
    // Snubling: overkroppen tipper i fartsretningen
    const v = v3(b.linvel()); v.y = 0;
    const axis = new THREE.Vector3().crossVectors(UP, v.lengthSq() > 0.01 ? v.normalize() : new THREE.Vector3(1, 0, 0));
    parts.torso.body.applyTorqueImpulse(axis.multiplyScalar(6), true);
    this.state = 'bailed';
    this.bailTimer = A.respawnTime;
    this.stats.bails++;
    this.setStatus('FALL: ' + reason);
    this.events.push({ type: 'bail', reason });
  }

  // Stå opp igjen der brettet er
  respawn() {
    this.balance.reset();
    this.removeBody();
    this.figure.removeRagdoll();
    const b = this.board.body, t = b.translation();
    this.board.reset({ x: t.x, y: Math.max(t.y, 0) + 0.25, z: t.z }, this.board.yaw());
    this.board.setMounted(true);
    this.state = 'riding';
    this.crouch = 0;
  }

  reset() {
    this.balance.reset();
    this.removeBody();
    this.figure.removeRagdoll();
    this.board.reset();
    this.board.setMounted(true);
    this.state = 'riding';
    this.crouch = 0;
    this.status = '';
  }

  riderTouchesWorld() {
    let hit = false;
    this.world.contactPairsWith(this.collider, (other) => {
      if (hit) return;
      this.world.contactPair(this.collider, other, (m) => { if (m.numContacts() > 0) hit = true; });
    });
    return hit;
  }

  // Kalles hvert fysikksteg, FØR board.update/world.step
  update(dt, input) {
    this.statusTime -= dt;
    const board = this.board, b = board.body;

    // Falt ut av verden
    if (b.translation().y < -3) { this.reset(); return; }

    if (this.state === 'riding') {
      // Huk + pop (slipp knappen)
      const n = board.wheelsInContact();
      // Grind-resultat fra brettet
      if (board.grindResult) {
        const gr = board.grindResult; board.grindResult = null;
        if (gr.time > 0.15) this.setStatus(`${gr.type}  ${gr.time.toFixed(1)} s`);
      }
      // Manual-resultat fra brettet
      if (board.manualResult) {
        const m = board.manualResult; board.manualResult = null;
        if (m.time > 0.4) this.setStatus(`${m.dir < 0 ? 'Manual' : 'Nose manual'}  ${m.time.toFixed(1)} s`);
      }
      // Gikk for langt i manual = fall bakover / over nesen
      if (board.manual && board.lift > MN.maxLift) {
        const why = board.manual < 0 ? 'gikk bakover' : 'gikk over nesen';
        board.endManual('fall'); this.bail(why); return;
      }

      // I manual står bare 2 hjul nede – det er nok til å poppe (manual -> triks)
      const popWheels = board.grind ? 0 : board.manual ? 2 : A.minWheelsToPop;
      if (input.flick && n >= Math.min(2, popWheels)) {
        const t = Rider.classify(input.flick);
        if (t && t.kind === 'manual') {
          if (!board.manual && n >= 3 && board.speed() > MN.minSpeed) board.startManual(t.dir);
        } else if (t && n >= popWheels) {
          if (board.manual) board.endManual('pop');
          this.pop(t); this.ollieHeld = false; return;
        }
      }
      if (input.ollie) this.crouch += dt;
      else if (this.ollieHeld && n >= popWheels) { if (board.manual) board.endManual('pop'); this.pop(); this.ollieHeld = false; return; }
      else this.crouch = 0;
      this.ollieHeld = !!input.ollie;

      // Velt: brettet tippet for langt i forhold til UNDERLAGET (ikke loddrett – quarter pipen er bratt!).
      // Uten hjulkontakt (f.eks. i lufta over coping) teller det bare hvis selve brettet ligger mot noe.
      const up = UP.clone().applyQuaternion(q4(b.rotation()));
      const lim = Math.cos(THREE.MathUtils.degToRad(A.bailTiltDeg));
      const tipped = n >= 2 ? up.dot(board.normal) < lim : (up.y < lim && board.bodyTouchesWorld());
      if (tipped) this.tipTimer += dt; else this.tipTimer = 0;
      if (this.tipTimer > A.bailTime) { this.bail('veltet'); return; }

      // Kroppens balanse på brettet (invertert pendel). Spilleren lener seg (A/D), manual = vekt bak/frem.
      {
        const bq = q4(b.rotation());
        const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(bq), side = new THREE.Vector3(0, 0, 1).applyQuaternion(bq);
        // Under grind styrer A/D balansen over kanten (grindPhysics) – kroppen holder seg oppreist
        const intent = { x: board.manual * 0.3, z: board.grind ? 0 : -board.lean * 0.2 };
        if (n === 0 && !board.grind) {
          // Brettet er i lufta (f.eks. over coping): føttene har ingenting å presse mot – balansen fryses.
          // Nedslaget tas av beina (fjæringen), ikke som et rykk i balansen.
          this.balance.prevV = null;
        } else if (this.balance.update(dt, v3(b.linvel()), fwd, up, side, intent)) this.bail('mistet balansen');
      }
      return;
    }

    if (this.state === 'bailed') {
      this.bailTimer -= dt;
      this.figure.limitRagdoll(dt);
      if (this.bailTimer <= 0) this.respawn();
      return;
    }

    // ---- air ----
    this.airTime += dt;
    this.ollieHeld = false;
    const r = this.body;
    const rPos = v3(r.translation()), rVel = v3(r.linvel()), rQ = q4(r.rotation());
    const feet = rPos.clone().addScaledVector(UP, -A.footToCom);
    const deck = this.deckPoint();
    const bVel = v3(b.linvel()), bW = v3(b.angvel());
    const toFeet = feet.clone().sub(deck);
    const dist = toFeet.length();

    // Mål brettets rotasjon i forhold til rytteren (for fang og triksnavn)
    {
      const bq = q4(b.rotation());
      const wRel = bW.clone().sub(v3(r.angvel()));
      this.rollAcc += wRel.dot(new THREE.Vector3(1, 0, 0).applyQuaternion(bq)) * dt;
      this.yawAcc += wRel.dot(UP.clone().applyQuaternion(bq)) * dt;
      this.spinAcc += v3(r.angvel()).y * dt;
    }

    // Føttene er av brettet under flip/shove. De fanger det når det har gått (nesten) en hel runde
    // og grip-tapen igjen vender opp mot dem.
    if (this.feetOff) {
      const win = THREE.MathUtils.degToRad(T.catchWindow);
      const near = (acc, period) => {
        const k = Math.round(Math.abs(acc) / period);
        return Math.abs(Math.abs(acc) - k * period) < win;
      };
      const bq = q4(b.rotation());
      const bUpNow = UP.clone().applyQuaternion(bq);
      const fwdB = new THREE.Vector3(1, 0, 0).applyQuaternion(bq).setY(0).normalize();
      const fwdR = new THREE.Vector3(1, 0, 0).applyQuaternion(rQ);
      const rolledEnough = this.trick.kind !== 'flip' || Math.abs(this.rollAcc) > Math.PI;
      const yawedEnough = this.trick.kind !== 'shove' || Math.abs(this.yawAcc) > Math.PI / 2;
      if (rolledEnough && yawedEnough && near(this.rollAcc, 2 * Math.PI) && near(this.yawAcc, Math.PI)
          && bUpNow.y > Math.cos(THREE.MathUtils.degToRad(A.guideGripAngle))
          && Math.abs(fwdB.dot(fwdR)) > Math.cos(THREE.MathUtils.degToRad(T.catchYaw))
          && dist < A.guideRange) {
        // Føttene slår ned på brettet: det meste av brettets egen rotasjon stoppes,
        // og brettet presses flatt mot føttene i løpet av catchFlatten sekunder
        const wr = v3(r.angvel());
        const wNew = wr.clone().add(bW.clone().sub(wr).multiplyScalar(T.catchSlap))
          .addScaledVector(this.boardError(), 1 / T.catchFlatten);
        b.setAngvel(wNew, true);
        bW.copy(v3(b.angvel()));
        this.feetOff = false;
      }
    }

    // Spinn (armsving)
    const wy = v3(r.angvel()).y;
    const tq = THREE.MathUtils.clamp(A.spinGain * (input.steer * A.spinRate - wy), -A.maxSpinTorque, A.maxSpinTorque);
    r.applyTorqueImpulse({ x: 0, y: tq * dt, z: 0 }, true);
    // Kroppen tar brettet med seg i rotasjonen (samme vinkelakselerasjon rundt loddaksen)
    if (this.feetOff) {
      const dwy = (tq * dt) / RIDER_YAW_INERTIA;
      b.setAngvel(bW.clone().add(new THREE.Vector3(0, dwy, 0)), true);
      bW.copy(v3(b.angvel()));
    }

    // Føttene styrer brettet (bare når de når det OG grip-tapen vender mot dem)
    const bUp0 = UP.clone().applyQuaternion(q4(b.rotation()));
    const gripOK = bUp0.dot(UP.clone().applyQuaternion(rQ)) > Math.cos(THREE.MathUtils.degToRad(A.guideGripAngle));
    this.guiding = !this.feetOff && dist < A.guideRange && gripOK;
    if (this.guiding) {
      const ramp = Math.min(1, this.airTime / A.guideDelay);
      // Posisjon: dra decket mot føttene. Hastighet ved punktet = v + w × r
      const rArm = deck.clone().sub(v3(b.translation()));
      const vDeck = bVel.clone().add(bW.clone().cross(rArm));
      const dv = toFeet.clone().multiplyScalar(A.guidePosK).addScaledVector(rVel.clone().sub(vDeck), A.guidePosD).multiplyScalar(dt);
      const imp = dv.multiplyScalar(B.mass);
      b.applyImpulseAtPoint(imp, deck, true);
      r.applyImpulse(imp.clone().negate(), true); // motkraft på rytteren

      // Orientering: rett ut brettet mot rytterens yaw (forfoten). Starter etter guideDelay.
      if (ramp >= 1) {
        // Brettet er symmetrisk: sikt mot rytterens retning eller 180° motsatt, det som er nærmest
        const e = this.boardError();
        const ang = e.length();
        const axis = ang > 1e-4 ? e.clone().divideScalar(ang) : new THREE.Vector3();
        const wRel = bW.clone().sub(v3(r.angvel()));
        const acc = axis.multiplyScalar(A.guideRotK * ang).addScaledVector(wRel, -A.guideRotD);
        if (acc.length() > A.guideMaxAngAcc) acc.setLength(A.guideMaxAngAcc);
        const dw = acc.multiplyScalar(dt);
        b.setAngvel(bW.add(dw), true);
      }
    }

    // Fang: føttene på decket, brettet rett vei, på vei ned (eller brettet treffer bakken)
    const bUp = UP.clone().applyQuaternion(q4(b.rotation()));
    const riderUp = UP.clone().applyQuaternion(rQ);
    const fwdB2 = new THREE.Vector3(1, 0, 0).applyQuaternion(q4(b.rotation())).setY(0).normalize();
    const fwdR2 = new THREE.Vector3(1, 0, 0).applyQuaternion(rQ);
    const aligned = bUp.dot(riderUp) > Math.cos(THREE.MathUtils.degToRad(A.catchAngle))
      && Math.abs(fwdB2.dot(fwdR2)) > Math.cos(THREE.MathUtils.degToRad(T.catchYaw));
    // Rytteren står på brettet i det hjulene treffer (sjekker ett steg frem i tid)
    const closing = Math.max(0, -bVel.dot(bUp));
    this.ground = board.groundProximity(closing * dt * 1.5 + 0.005);
    const descending = this.ground.count >= 2 && rVel.y < 0.5;
    // (mens brettet fortsatt roterer, venter vi – fang kan skje helt til rytteren treffer bakken)
    // Lander på rail/ledge: hangerne (eller decket) ligger på kanten
    const gp = board.grindProbe();
    if (!this.feetOff && this.airTime > 0.12 && gp && rVel.y < 0.5 && dist < A.catchDist * 1.6
        && bUp.dot(riderUp) > Math.cos(THREE.MathUtils.degToRad(A.catchAngle))) {
      this.ground = { count: 2, normal: UP.clone() };
      this.mount();
      this.setStatus(`${board.grindType(gp)}!`);
      return;
    }
    if (!this.feetOff && this.airTime > 0.12 && descending && dist < A.catchDist) {
      const slip = Math.hypot(rVel.x - bVel.x, rVel.z - bVel.z);
      const levelOK = bUp.y > Math.cos(THREE.MathUtils.degToRad(A.landMaxAngle));
      // Brettet må peke langs fartsretningen (nese eller hale først), ellers kastes du av
      const vh = new THREE.Vector3(bVel.x, 0, bVel.z);
      const crabOK = vh.length() < A.landCrabMinSpeed
        || Math.abs(fwdB2.dot(vh.normalize())) > Math.cos(THREE.MathUtils.degToRad(A.landMaxCrab));
      if (aligned && levelOK && slip < A.landMaxSlip && crabOK) {
        this.mount();
        this.setStatus(`${this.lastTrick}!  ${this.lastAir.toFixed(2)} s`);
      } else {
        this.bail(this.feetOff ? 'fanget ikke brettet' : !aligned || !levelOK ? 'brettet lå feil' : !crabOK ? 'landet på tvers' : 'skled av');
      }
      return;
    }
    // Rytteren treffer noe (bakken, ramp, vegg) uten brett under seg
    if (this.riderTouchesWorld()) { this.bail(this.feetOff ? 'fanget ikke brettet' : 'bommet på brettet'); return; }
    if (dist > 1.5 || this.airTime > 4) this.bail('mistet brettet');
  }

  // Positur ut fra fysikk-tilstanden (ingen ferdige animasjoner)
  poseNow() {
    const board = this.board, b = board.body;
    const bq = q4(b.rotation());
    this.figure.travel = (this.state === 'air' ? this.popFakie : board.fakie) ? -1 : 1;
    if (this.state === 'riding') {
      const lift = THREE.MathUtils.degToRad(board.manual ? board.lift : 0);
      const P = pose({
        crouch: Math.min(1, this.crouch / A.crouchMax) * 0.8 + (board.grind ? 0.25 : 0),
        lean: THREE.MathUtils.clamp(this.balance.th.y / 0.3, -1.3, 1.3),   // kroppens faktiske sidelene
        pitch: (board.manual ? -board.manual * lift * 1.4 : 0) - this.balance.th.x * 1.2, // + = mot halen
        arms: board.manual || board.grind ? 0.75 : 0.12 + 0.3 * Math.abs(board.lean),
        armSwing: board.grind ? -(board.grindTilt ?? 0) / 25 : 0,
      });
      this.figure.place(P, this.deckPoint(), bq);
    } else if (this.state === 'air' && this.body) {
      const r = this.body;
      const k = Math.min(1, this.airTime / 0.45);
      const P = pose({ crouch: 0.25, tuck: Math.sin(Math.PI * k) * 0.9, arms: 0.55, armSwing: 0 });
      const feet = v3(r.translation()).addScaledVector(UP, -A.footToCom);
      this.figure.place(P, feet, q4(r.rotation()));
    }
  }

  syncVisuals() {
    if (this.state === 'bailed' && this.figure.ragdoll) this.figure.syncRagdoll();
    else this.poseNow();
  }
}
