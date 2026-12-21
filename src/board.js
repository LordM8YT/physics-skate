// Fysisk skateboard: én rigid body (deck + trucks) + fire raycast-hjul.
// Hjulene har uavhengig bakkekontakt, fjæring, grep og sidegrep (Rapier vehicle controller).
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { BOARD as B, RIDER, MOVE as M, AIR, MANUAL as MN, GRIND as G, SPAWN, GROUPS, groups } from './config.js';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion();

const PHYS_G = -9.81;

export class Board {
  constructor(scene, world, grindables = []) {
    this.world = world;
    this.grindables = grindables;
    this.grind = null;      // { type, time, seg } mens du grinder

    // --- Rigid body ---
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(SPAWN.x, SPAWN.y, SPAWN.z)
      .setAngularDamping(B.angularDamping)
      .setCcdEnabled(true)
      .setCanSleep(false);
    this.body = world.createRigidBody(bodyDesc);

    // Deck-kollider (bærer mesteparten av massen)
    const deckVol = B.length * B.thickness * B.width;
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(B.length / 2, B.thickness / 2, B.width / 2)
        .setDensity((B.mass * 0.75) / deckVol)
        .setFriction(B.friction)
        .setCollisionGroups(groups(GROUPS.BOARD, ~GROUPS.RIDER)),
      this.body
    );
    // Truck-hangere: avrundede (kapsel langs akselen) så de glir over kanter og kan grinde på rail/ledge.
    // Sitter i akselhøyde, ~1 cm over hjulenes underkant.
    this.truckOffsets = [B.wheelbase, -B.wheelbase];
    const hangerR = 0.016, hangerHalf = B.trackHalf * 0.8;
    const axleY = -B.thickness / 2 - B.truckHeight + B.suspensionRest - B.suspensionRest; // hjulsenter ved hvilelengde
    const hangerVol = Math.PI * hangerR ** 2 * 2 * hangerHalf + (4 / 3) * Math.PI * hangerR ** 3;
    this.truckColliders = [];
    this.hangerR = hangerR;
    this.hangerY = axleY + 0.004;
    for (const x of this.truckOffsets) {
      const c = world.createCollider(
        RAPIER.ColliderDesc.capsule(hangerHalf, hangerR)
          .setTranslation(x, axleY + 0.004, 0)
          .setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }) // kapsel-akse Y -> Z
          .setDensity((B.mass * 0.125) / hangerVol)
          .setFriction(0.12) // metall – glir lett
          .setCollisionGroups(groups(GROUPS.BOARD, ~GROUPS.RIDER)),
        this.body
      );
      this.truckColliders.push(c);
    }
    const truckHalf = { x: 0.02, y: (B.truckHeight - 0.01) / 2, z: hangerHalf }; // bare til visning (baseplate + hanger)

    // Rytterens vekt som ekstra masse mens han står på brettet (se config.js)
    this.mounted = false;
    this.setMounted(true);

    // Tilstand for bevegelse
    this.lean = 0;          // -1..1, faktisk vektforskyvning (glattet)
    this.tilt = 0;          // rad, målt tilt mot underlaget (+ = venstre)
    this.pushTimer = 0;     // nedtelling til neste spark er lov
    this.pushLeft = 0;      // s igjen av pågående spark
    this.pushForce = 0;     // N i pågående spark
    this.manual = 0;        // 0 = nei, -1 = manual (bakhjul), +1 = nose manual (forhjul)
    this.manualTime = 0;
    this.lift = 0;          // grader brettet er vippet i manual-retningen

    // --- Hjul ---
    this.vehicle = world.createVehicleController(this.body);
    this.vehicle.indexUpAxis = 1;      // Y opp
    this.vehicle.setIndexForwardAxis = 0; // X fremover (Rapier-API: setter heter slik)
    this.wheelDefs = [];
    for (const x of this.truckOffsets) {
      for (const z of [B.trackHalf, -B.trackHalf]) {
        const p = { x, y: -B.thickness / 2 - B.truckHeight + B.suspensionRest, z };
        this.vehicle.addWheel(p, { x: 0, y: -1, z: 0 }, { x: 0, y: 0, z: 1 }, B.suspensionRest, B.wheelRadius);
        const i = this.wheelDefs.length;
        this.vehicle.setWheelSuspensionStiffness(i, B.suspensionStiffness);
        this.vehicle.setWheelSuspensionCompression(i, B.suspensionCompression);
        this.vehicle.setWheelSuspensionRelaxation(i, B.suspensionRelaxation);
        this.vehicle.setWheelMaxSuspensionTravel(i, B.suspensionTravel);
        this.vehicle.setWheelMaxSuspensionForce(i, B.maxSuspensionForce);
        this.vehicle.setWheelFrictionSlip(i, B.frictionSlip);
        this.vehicle.setWheelSideFrictionStiffness(i, B.sideFriction);
        this.wheelDefs.push({ p, front: x > 0 });
      }
    }

    // --- Visuals (enkle former) ---
    this.root = new THREE.Group();
    scene.add(this.root);
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(B.length, B.thickness, B.width),
      new THREE.MeshStandardMaterial({ color: 0x8b5a2b })
    );
    deck.castShadow = true;
    this.root.add(deck);
    const truckMat = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, metalness: 0.7, roughness: 0.3 });
    for (const x of this.truckOffsets) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(truckHalf.x * 2, truckHalf.y * 2, truckHalf.z * 2), truckMat);
      t.position.set(x, -B.thickness / 2 - truckHalf.y, 0);
      const h = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, truckHalf.z * 2, 4, 8), truckMat);
      h.rotation.x = Math.PI / 2;
      h.position.set(x, -B.thickness / 2 - B.truckHeight + 0.004, 0);
      this.root.add(h);
      t.castShadow = true;
      this.root.add(t);
    }
    const wheelGeo = new THREE.CylinderGeometry(B.wheelRadius, B.wheelRadius, 0.032, 14);
    wheelGeo.rotateX(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0xf0f0e0 });
    this.wheelMeshes = this.wheelDefs.map(() => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.castShadow = true;
      this.root.add(w);
      return w;
    });

  }

  // Rytteren står på brettet (massen hans er del av brettet) eller ikke
  setMounted(m) {
    if (m === this.mounted) return;
    this.mounted = m;
    if (m) this.body.setAdditionalMassProperties(
      RIDER.mass, { x: 0, y: B.thickness / 2 + RIDER.comHeight, z: 0 },
      RIDER.inertia, { x: 0, y: 0, z: 0, w: 1 }, true);
    else this.body.setAdditionalMassProperties(0, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }, true);
  }

  // Geometrisk sjekk: hvilke deler av brettet ligger på en grindbar kant?
  // Returnerer { seg, front, rear, deck, dir } for kanten med best kontakt, eller null.
  grindProbe() {
    if (!this.grindables.length) return null;
    const r = this.body.rotation(), t = this.body.translation();
    const q = new THREE.Quaternion(r.x, r.y, r.z, r.w);
    const C = new THREE.Vector3(t.x, t.y, t.z);
    const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const hangers = [B.wheelbase, -B.wheelbase].map((x) => new THREE.Vector3(x, this.hangerY, 0).applyQuaternion(q).add(C));
    const deckBottom = C.clone().addScaledVector(up, -B.thickness / 2);
    let best = null;
    for (const seg of this.grindables) {
      const ab = seg.b.clone().sub(seg.a), len = ab.length(), dir = ab.divideScalar(len);
      const near = (p, reach) => {
        const s = p.clone().sub(seg.a).dot(dir);
        if (s < -0.02 || s > len + 0.02) return null;
        const P = seg.a.clone().addScaledVector(dir, THREE.MathUtils.clamp(s, 0, len));
        const d = p.clone().sub(P);
        return d.length() < reach && d.y > -0.01 ? d : null;
      };
      const reach = seg.radius + this.hangerR + G.probeMargin;
      const hf = near(hangers[0], reach), hr = near(hangers[1], reach);
      const dk = near(deckBottom, seg.radius + G.probeMargin + 0.01);
      const across = Math.abs(fwd.dot(dir)) < G.boardslideMaxAlign;
      const score = (hf ? 1 : 0) + (hr ? 1 : 0) + (dk && !hf && !hr ? 1 : 0);
      if (score && (!best || score > best.score))
        best = { seg, dir, front: !!hf, rear: !!hr, deck: !!dk && !hf && !hr, across, dF: hf, dR: hr, hangers, score };
    }
    return best;
  }

  grindType(p) {
    if (p.deck) return p.across ? 'Boardslide' : 'Lipslide';
    if (p.front && p.rear) return '50-50';
    if (p.rear) return '5-0';
    if (p.front) return 'Nosegrind';
    return 'Grind';
  }

  // Grind-fysikk: sidesperre (hjulene), rett opp langs kanten, balanse med A/D
  grindPhysics(dt, p, input, fwd, angvel) {
    const body = this.body;
    const UPW = new THREE.Vector3(0, 1, 0);
    const L = new THREE.Vector3().crossVectors(p.dir, UPW).normalize(); // sideveis, vannrett
    const t = body.translation();
    const C = new THREE.Vector3(t.x, t.y, t.z);
    const lv = body.linvel();
    const vel = new THREE.Vector3(lv.x, lv.y, lv.z);
    // Balansen gjelder rotasjon rundt KANTENS retning (ikke brettets): riktig for både 50-50 og boardslide.
    // tilt + = brettet tipper mot -L (for et brett langs kanten: venstre kant ned).
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(_q);
    const side = new THREE.Vector3(0, 0, 1).applyQuaternion(_q);
    const tilt = -Math.asin(THREE.MathUtils.clamp(up.dot(L), -1, 1));
    // Spillerens lene: A tipper alltid mot venstre sett fra kameraet (som følger fartsretningen),
    // uansett hvordan brettet ligger (50-50 langs kanten eller boardslide på tvers)
    const leanSign = Math.sign(vel.dot(p.dir)) || 1;
    this.grindTilt = THREE.MathUtils.radToDeg(tilt);
    const locked = Math.abs(this.grindTilt) < G.maxTilt;

    // Sidesperre per hanger som ligger på (hjulene på hver side av kanten)
    if (locked) {
      [[p.front, p.dF, 0], [p.rear, p.dR, 1]].forEach(([on, d, k]) => {
        if (!on) return;
        // Ledge: hangeren sitter litt innenfor kanten (indre hjul på toppen). Rail: midt på.
        const target = p.seg.inward ? p.seg.inward.dot(L) * G.ledgeInset : 0;
        const off = d.dot(L) - target;
        if (Math.abs(off) > G.lockRange) return;
        const H = p.hangers[k];
        const vH = vel.clone().add(angvel.clone().cross(H.clone().sub(C)));
        const dv = -(G.lockK * off + G.lockD * vH.dot(L)) * dt;
        body.applyImpulseAtPoint(L.clone().multiplyScalar(dv * RIDER.mass * 0.5), H, true);
      });
      // Rett brettet opp langs kanten (rytteren styrer med kroppen; svakere med bare én truck på)
      if (p.front || p.rear) {
        const k = 1;
        const sgn = Math.sign(fwd.dot(p.dir)) || 1;
        const e = new THREE.Vector3().crossVectors(fwd, p.dir.clone().multiplyScalar(sgn)).dot(UPW);
        const dw = k * (G.yawK * e - G.yawD * angvel.y) * dt;
        body.setAngvel(angvel.clone().add(new THREE.Vector3(0, dw, 0)), true);
      }
    }
    // Balanse rundt kantens akse: spillerens vektforskyvning + litt hjelp mot vannrett + demping
    const tiltRate = -angvel.dot(p.dir);
    const tq = leanSign * this.lean * RIDER.mass * 9.81 * G.leanOffset
      + G.assistK * (0 - tilt) - G.dampK * tiltRate;
    body.applyTorqueImpulse(p.dir.clone().multiplyScalar(-tq * dt), true);
  }

  startManual(dir) {
    const r = this.body.rotation();
    const side = new THREE.Vector3(0, 0, 1).applyQuaternion(_q.set(r.x, r.y, r.z, r.w));
    const w = this.body.angvel();
    // manual (dir -1): nese opp = +Z-rotasjon. nose manual (dir +1): hale opp = -Z.
    this.body.setAngvel(new THREE.Vector3(w.x, w.y, w.z).addScaledVector(side, -dir * MN.kick), true);
    this.manual = dir;
    this.manualTime = 0;
    this.manualDrop = 0;
    this.manualResult = null;
  }
  endManual(result) {
    this.manualResult = { dir: this.manual, time: this.manualTime, result };
    this.manual = 0;
  }

  // input: { throttle: -1..1 (W = dytt, S = brems), steer: -1..1 (lene venstre/høyre) }
  update(dt, input) {
    const body = this.body, v = this.vehicle;
    const mass = body.mass();
    const r = body.rotation();
    _q.set(r.x, r.y, r.z, r.w);
    const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(_q);
    const lv = body.linvel();
    const vel = new THREE.Vector3(lv.x, lv.y, lv.z);
    const speed = vel.length();

    // Bakkekontakt og snitt-normal
    let n = 0, load = 0;
    const normal = new THREE.Vector3();
    for (let i = 0; i < 4; i++) {
      if (!v.wheelIsInContact(i)) continue;
      n++;
      const cn = v.wheelContactNormal(i);
      if (cn) normal.add(_v.set(cn.x, cn.y, cn.z));
      load += v.wheelSuspensionForce(i) ?? 0;
    }
    if (n) normal.normalize(); else normal.set(0, 1, 0);
    this.contacts = n;
    this.normal = normal.clone();

    const av = body.angvel();
    const angvel = new THREE.Vector3(av.x, av.y, av.z);
    const vHoriz = Math.hypot(lv.x, lv.z);
    // Rapier oppdaterer massen først i neste fysikksteg etter setMounted(). Rytterens krefter er
    // dimensjonert for 72 kg – brukt på brettet alene (2,2 kg) ville de spinne det rundt. Vent ett steg.
    const ridden = this.mounted && mass > RIDER.mass;
    // Grind: sjekk kontakt med grindbare kanter
    const probe = ridden ? this.grindProbe() : null;
    const onGrind = probe && (probe.front || probe.rear || probe.deck);
    if (ridden && onGrind) {
      const type = this.grindType(probe);
      if (!this.grind) { this.grind = { type, time: 0, lost: 0, per: {}, kind: probe.seg.kind }; this.manual = 0; }
      this.grind.time += dt; this.grind.lost = 0;
      if (vHoriz < 0.15 && this.grind.time > 0.3) this.grind.lost = G.endTime + 1; // står fast = ikke en grind
      // Navnet = typen du har grindet lengst (ikke den siste – i enden går ofte én truck av først)
      this.grind.per[type] = (this.grind.per[type] ?? 0) + dt;
      this.grind.type = Object.entries(this.grind.per).sort((a, b) => b[1] - a[1])[0][0];
    } else if (this.grind) {
      this.grind.lost += dt;
      if (this.grind.lost > G.endTime || !ridden) { this.grindResult = this.grind; this.grind = null; }
    }
    if (this.grind && this.grind.lost > G.endTime) { this.grindResult = this.grind; this.grind = null; }
    const grinding = !!(this.grind && onGrind);
    const pivoting = ridden && !grinding && n >= 2 && vHoriz < M.pivotSpeed;
    this.lean += ((ridden ? input.steer : 0) - this.lean) * (1 - Math.exp(-M.leanRate * dt));

    // --- Mål tilt mot underlaget (+ = venstre kant ned) ---
    const nLocal = normal.clone().applyQuaternion(_q.clone().invert());
    this.tilt = Math.atan2(nLocal.z, nLocal.y);
    const tiltRate = -angvel.dot(fwd);

    // --- Rytterens føtter: PD-regulator mot ønsket tilt ---
    if (grinding) this.grindPhysics(dt, probe, input, fwd, angvel);
    else if (ridden && n >= 2) {
      const target = pivoting ? 0 : this.lean * M.maxTilt;
      let tq = M.tiltFF * target + M.tiltKp * (target - this.tilt) - M.tiltKd * tiltRate;
      tq = THREE.MathUtils.clamp(tq, -M.maxRollTorque, M.maxRollTorque);
      this.rollTorque = tq;
      // positiv tilt = negativ rotasjon rundt brettets +X
      body.applyTorqueImpulse(_v.copy(fwd).multiplyScalar(-tq * dt), true);
    }

    // --- Trucks svinger ut fra faktisk tilt ---
    // Maks styring begrenses av hvor mye rytteren kan lene seg i fart (a = v² / R)
    const aMax = M.maxLateralG * 9.81;
    const steerLimit = Math.min(M.maxSteer, Math.atan((M.wheelbaseHalf * aMax) / Math.max(vHoriz * vHoriz, 1e-3)));
    const steer = THREE.MathUtils.clamp(this.tilt * M.truckGain, -steerLimit, steerLimit);
    this.steer = steer;
    for (let i = 0; i < 4; i++) {
      // Trucks svinger motsatt vei foran/bak, slik som ekte trucks
      v.setWheelSteering(i, (this.wheelDefs[i].front ? 1 : -1) * steer);
      v.setWheelEngineForce(i, 0);
      v.setWheelBrake(i, 0);
      // Kick-turn: rytteren avlaster nesen, så forhjulene mister sidegrepet
      const kick = pivoting && Math.abs(input.steer) > 0.1 && this.wheelDefs[i].front;
      // Under grind bærer hangeren; et hjul som streifer toppen av ledgen skal bare gli med
      v.setWheelSideFrictionStiffness(i, kick || grinding ? 0 : B.sideFriction);
    }

    // --- Kick-turn: nesten stillestående -> lene styrer rotasjonsfart rundt normalen ---
    if (pivoting) {
      // roter rundt baktrucken (der vekten står)
      const yawRate = angvel.dot(normal);
      const tq = THREE.MathUtils.clamp(M.pivotGain * (input.steer * M.pivotRate - yawRate), -M.maxPivotTorque, M.maxPivotTorque);
      body.applyTorqueImpulse(_v.copy(normal).multiplyScalar(tq * dt), true);
    }

    // --- Manual: vekten over én truck, spilleren balanserer med W/S ---
    if (ridden && this.manual) {
      this.manualTime += dt;
      const side = new THREE.Vector3(0, 0, 1).applyQuaternion(_q);
      const pitchUp = Math.asin(THREE.MathUtils.clamp(fwd.dot(normal), -1, 1)); // nese opp mot underlaget
      const lift = -this.manual * pitchUp;           // + = riktig vei
      this.lift = THREE.MathUtils.radToDeg(lift);
      const liftRate = -this.manual * angvel.dot(side);
      const Mg = RIDER.mass * 9.81;
      const u = input.throttle;                     // W = vekt frem (+1), S = vekt bak (-1)
      // Moment rundt brettets tverrakse (+Z = nese opp):
      //  * vekten flyttet over akselen opphever vektens moment rundt akselen
      //  * spillerens vektforskyvning
      //  * assist mot balansepunktet + demping (i manual-retningen)
      let tq = -this.manual * Mg * B.wheelbase * MN.balanceFactor
        - u * Mg * MN.shiftRange
        + -this.manual * (MN.assistK * (THREE.MathUtils.degToRad(MN.targetLift) - lift) - MN.dampK * liftRate);
      body.applyTorqueImpulse(_v.copy(side).multiplyScalar(tq * dt), true);
      // Slutt: alle hjul nede en stund (du slapp), eller for langt (fall – håndteres av rytteren)
      if (n >= 4) this.manualDrop += dt; else this.manualDrop = 0;
      if (this.manualDrop > MN.dropTime) this.endManual('ok');
      else if (n === 0) this.endManual('air');
    }

    // --- Fotdytt ---
    this.pushTimer -= dt;
    // Retning: brettets nese projisert ned i underlaget
    const heading = fwd.clone().addScaledVector(normal, -fwd.dot(normal)).normalize();
    const vAlong = vel.dot(heading);
    // Fakie: brettet ruller hale først. Hysterese så det ikke blafrer rundt null.
    if (n >= 2 && vAlong < -0.35) this.fakie = true;
    else if (n >= 2 && vAlong > 0.35) this.fakie = false;
    // Dytt i den retningen du ruller (fakie = mot halen)
    const pushDir = this.fakie ? heading.clone().negate() : heading;
    const vPush = vel.dot(pushDir);
    if (ridden && !this.manual && !grinding && input.throttle > 0 && n >= M.minWheelsToPush && this.pushTimer <= 0) {
      const dv = M.pushDV * Math.max(0, 1 - Math.max(0, vPush) / M.pushMaxSpeed);
      this.pushForce = (mass * dv) / M.pushDuration;
      this.pushLeft = M.pushDuration;
      this.pushTimer = M.pushInterval;
      this.pushCount = (this.pushCount ?? 0) + 1;
    }
    if (this.pushLeft > 0) {
      if (n >= 2) body.applyImpulse(_v.copy(pushDir).multiplyScalar(this.pushForce * dt), true);
      this.pushLeft -= dt;
    }

    // --- Motstand ---
    if (n >= 2 && Math.abs(vAlong) > 1e-3) {
      const sgn = Math.sign(vAlong);
      // Rullemotstand: Crr * normalkraft, i rulleretningen
      let fr = M.rollingResistance * load;
      // Fotbrems
      if (ridden && !this.manual && input.throttle < 0) fr += -input.throttle * M.brakeDecel * mass;
      // Ikke snu retning i ett steg
      const imp = Math.min(fr * dt, Math.abs(vAlong) * mass);
      body.applyImpulse(_v.copy(heading).multiplyScalar(-sgn * imp), true);
    }
    // Luftmotstand (alltid; brettet alene har nesten ingen)
    if (speed > 0.01) {
      const fd = 0.5 * M.airDensity * (ridden ? M.airDragCdA : 0.02) * speed * speed;
      body.applyImpulse(_v.copy(vel).multiplyScalar(-(fd * dt) / speed), true);
    }

    // --- Spinn i lufta mens rytteren står på brettet (armsving; arcade-hjelp) ---
    if (ridden && n === 0) {
      const wy = angvel.y;
      const tq = THREE.MathUtils.clamp(AIR.spinGain * (input.steer * AIR.spinRate - wy), -AIR.maxSpinTorque, AIR.maxSpinTorque);
      body.applyTorqueImpulse({ x: 0, y: tq * dt, z: 0 }, true);
    }

    // Hjulstrålene skal ikke treffe rytteren
    v.updateVehicle(dt, undefined, groups(GROUPS.BOARD, ~GROUPS.RIDER));
  }

  syncVisuals() {
    const t = this.body.translation(), r = this.body.rotation();
    this.root.position.set(t.x, t.y, t.z);
    this.root.quaternion.set(r.x, r.y, r.z, r.w);
    for (let i = 0; i < this.wheelDefs.length; i++) {
      const d = this.wheelDefs[i];
      const len = this.vehicle.wheelSuspensionLength(i) ?? B.suspensionRest;
      const w = this.wheelMeshes[i];
      w.position.set(d.p.x, d.p.y - len, d.p.z);
      w.rotation.set(0, this.vehicle.wheelSteering(i) ?? 0, -(this.vehicle.wheelRotation(i) ?? 0));
    }
  }

  // Stråler fra hver truck ned langs brettets normal: hvor mange hjul er (nesten) nede, og snitt-normal.
  // Brukes til å la rytteren stå på brettet i øyeblikket hjulene treffer.
  groundProximity(margin) {
    const r = this.body.rotation(), t = this.body.translation();
    const q = _q.set(r.x, r.y, r.z, r.w);
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(q);
    let count = 0;
    const normal = new THREE.Vector3();
    for (const d of this.wheelDefs) {
      const o = new THREE.Vector3(d.p.x, d.p.y, d.p.z).applyQuaternion(q).add(_v.set(t.x, t.y, t.z));
      const ray = new RAPIER.Ray(o, down);
      const hit = this.world.castRayAndGetNormal(ray, B.suspensionRest + B.wheelRadius + margin, true,
        undefined, groups(GROUPS.BOARD, ~GROUPS.RIDER), undefined, this.body);
      if (hit) { count++; normal.add(_v.set(hit.normal.x, hit.normal.y, hit.normal.z)); }
    }
    if (count) normal.normalize(); else normal.set(0, 1, 0);
    return { count, normal };
  }

  // Ligger selve brettet (deck/trucks) mot noe i parken? (ekte kontakt, ikke bare "nær")
  bodyTouchesWorld() {
    let hit = false;
    for (let k = 0; k < this.body.numColliders() && !hit; k++) {
      const c = this.body.collider(k);
      this.world.contactPairsWith(c, (o) => {
        if (!hit) this.world.contactPair(c, o, (m) => { if (m.numSolverContacts() > 0) hit = true; });
      });
    }
    return hit;
  }

  wheelsInContact() {
    let n = 0;
    for (let i = 0; i < this.wheelDefs.length; i++) if (this.vehicle.wheelIsInContact(i)) n++;
    return n;
  }

  speed() {
    const v = this.body.linvel();
    return Math.hypot(v.x, v.y, v.z);
  }

  // Brettets yaw (rad) rundt verdens-Y
  yaw() {
    const r = this.body.rotation();
    const f = new THREE.Vector3(1, 0, 0).applyQuaternion(_q.set(r.x, r.y, r.z, r.w));
    return Math.atan2(-f.z, f.x);
  }

  reset(pos = SPAWN, yaw = 0) {
    this.manual = 0;
    this.fakie = false;
    this.grind = null;
    this.body.setTranslation(pos, true);
    this.body.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }
}
