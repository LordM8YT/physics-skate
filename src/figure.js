// Leddet figur (fase 4a).
// Mens du står på brettet og er i lufta, bestemmes posituren av fysikk-tilstanden (huk, lene, manual-vinkel,
// grind-balanse, lufttid) – ingen ferdige animasjoner. Ved fall blir figuren en ragdoll: 11 rigide kropper
// med ledd som faller fritt i Rapier.
//
// Rytterens lokale ramme: x = langs brettet (nese), y = opp, z = mot tærne (rytteren står sidelengs).
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { Skin } from './skin.js';
import { GROUPS, groups } from './config.js';

// Kroppsmål (m) og masse (kg) – totalt ~72 kg, ~1,75 m
export const BODY = {
  thigh: 0.45, shin: 0.46, footY: 0.05,
  stance: 0.24,           // føttene ±stance langs brettet
  hipHalf: 0.1,           // hofteledd ±hipHalf langs x
  torso: 0.52, neck: 0.08, headR: 0.11,
  shoulderHalf: 0.19, upperArm: 0.29, foreArm: 0.27,
  parts: {
    pelvis:   { r: 0.12, m: 11 },
    torso:    { r: 0.14, m: 28 },
    head:     { r: 0.11, m: 5 },
    thighL:   { r: 0.075, m: 7.5 }, thighR: { r: 0.075, m: 7.5 },
    shinL:    { r: 0.055, m: 4 },   shinR:  { r: 0.055, m: 4 },
    uArmL:    { r: 0.045, m: 2 },   uArmR:  { r: 0.045, m: 2 },
    fArmL:    { r: 0.04, m: 1.5 },  fArmR:  { r: 0.04, m: 1.5 },
  },
};

const UP = new THREE.Vector3(0, 1, 0);

// 2-ledds IK: kne/albue i planet som inneholder `bend`-retningen
function twoBone(a, c, l1, l2, bend) {
  const ac = c.clone().sub(a);
  let d = ac.length();
  d = Math.min(d, l1 + l2 - 1e-4);
  const dir = ac.clone().normalize();
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const side = bend.clone().addScaledVector(dir, -bend.dot(dir)).normalize();
  return a.clone().addScaledVector(dir, x).addScaledVector(side, h);
}

// Positur (lokal ramme) ut fra parametere:
//  crouch 0..1, lean -1..1 (mot tær +), pitch (rad, + = overkropp bakover), arms 0..1 (ut til sidene),
//  tuck 0..1 (knær opp i lufta), armSwing -1..1 (balanse sideveis)
export function pose(p) {
  const S = BODY;
  const c = p.crouch ?? 0, tuck = p.tuck ?? 0;
  const footL = new THREE.Vector3(S.stance, S.footY + tuck * 0.12, 0);
  const footR = new THREE.Vector3(-S.stance, S.footY + tuck * 0.12, 0);
  const legLen = S.thigh + S.shin;
  const hipH = S.footY + legLen * (0.93 - 0.3 * c - 0.12 * tuck);
  const shiftZ = (p.lean ?? 0) * 0.12;
  const pelvis = new THREE.Vector3(-(p.pitch ?? 0) * 0.15, hipH, shiftZ);
  const hipL = pelvis.clone().add(new THREE.Vector3(S.hipHalf, 0, 0));
  const hipR = pelvis.clone().add(new THREE.Vector3(-S.hipHalf, 0, 0));
  const kneeBend = new THREE.Vector3(0, 0, 1);       // knærne peker mot tærne
  const kneeL = twoBone(hipL, footL, S.thigh, S.shin, kneeBend.clone().add(new THREE.Vector3(0.3, 0, 0)));
  const kneeR = twoBone(hipR, footR, S.thigh, S.shin, kneeBend.clone().add(new THREE.Vector3(-0.3, 0, 0)));
  // Overkropp: litt foroverbøyd ved huk, lener med vekten, bakover i manual
  const torsoDir = new THREE.Vector3(0, 1, 0)
    .applyAxisAngle(new THREE.Vector3(1, 0, 0), -(0.25 * c + 0.35 * (p.lean ?? 0)) )   // mot tærne
    .applyAxisAngle(new THREE.Vector3(0, 0, 1), (p.pitch ?? 0) * 0.8 + (p.armSwing ?? 0) * 0.1);
  const chestTop = pelvis.clone().addScaledVector(torsoDir, S.torso);
  const head = chestTop.clone().addScaledVector(torsoDir, S.neck + S.headR);
  const shX = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), (p.pitch ?? 0) * 0.8);
  const shL = chestTop.clone().addScaledVector(torsoDir, -0.06).addScaledVector(shX, S.shoulderHalf);
  const shR = chestTop.clone().addScaledVector(torsoDir, -0.06).addScaledVector(shX, -S.shoulderHalf);
  // Armer: henger ned, løftes ut til sidene (langs brettet) for balanse
  const out = THREE.MathUtils.clamp(p.arms ?? 0, 0, 1);
  const sw = p.armSwing ?? 0;
  const armDir = (sgn) => new THREE.Vector3(0, -1, 0.15)
    .applyAxisAngle(new THREE.Vector3(0, 0, 1), sgn * (0.25 + 1.05 * out) + sw * 0.6).normalize();
  const elL = shL.clone().addScaledVector(armDir(1), S.upperArm);
  const elR = shR.clone().addScaledVector(armDir(-1), S.upperArm);
  const handL = elL.clone().addScaledVector(armDir(1).add(new THREE.Vector3(0, 0, 0.5)).normalize(), S.foreArm);
  const handR = elR.clone().addScaledVector(armDir(-1).add(new THREE.Vector3(0, 0, 0.5)).normalize(), S.foreArm);
  return {
    pelvis: [hipR, hipL], torso: [pelvis, chestTop], head: [head, head],
    thighL: [hipL, kneeL], shinL: [kneeL, footL], thighR: [hipR, kneeR], shinR: [kneeR, footR],
    uArmL: [shL, elL], fArmL: [elL, handL], uArmR: [shR, elR], fArmR: [elR, handR],
  };
}

// Ledd mellom delene: [del1, del2, punkt-nøkkel (hvilket endepunkt), type]
const JOINTS = [
  ['pelvis', 'torso', (P) => P.torso[0], 'ball'],
  ['torso', 'head', (P) => P.torso[1], 'ball'],
  ['pelvis', 'thighL', (P) => P.thighL[0], 'ball'], ['thighL', 'shinL', (P) => P.thighL[1], 'knee'],
  ['pelvis', 'thighR', (P) => P.thighR[0], 'ball'], ['thighR', 'shinR', (P) => P.thighR[1], 'knee'],
  ['torso', 'uArmL', (P) => P.uArmL[0], 'ball'], ['uArmL', 'fArmL', (P) => P.uArmL[1], 'knee'],
  ['torso', 'uArmR', (P) => P.uArmR[0], 'ball'], ['uArmR', 'fArmR', (P) => P.uArmR[1], 'knee'],
];

export class Figure {
  constructor(scene, world) {
    this.world = world;
    this.ragdoll = null;
    const skin = new THREE.MeshStandardMaterial({ color: 0xe0b48c, roughness: 0.8 });
    const shirt = new THREE.MeshStandardMaterial({ color: 0x2f6fb0, roughness: 0.9 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.9 });
    const mat = { pelvis: pants, torso: shirt, head: skin, thighL: pants, thighR: pants, shinL: pants, shinR: pants,
      uArmL: shirt, uArmR: shirt, fArmL: skin, fArmR: skin };
    this.meshes = {};
    // Lengdene er konstante (IK bevarer dem), så kapslene lages med riktig lengde én gang
    const P0 = pose({});
    for (const [k, d] of Object.entries(BODY.parts)) {
      const len = P0[k][0].distanceTo(P0[k][1]);
      const geo = k === 'head' ? new THREE.SphereGeometry(d.r, 16, 12) : new THREE.CapsuleGeometry(d.r, len, 4, 10);
      const m = new THREE.Mesh(geo, mat[k]);
      m.castShadow = true;
      scene.add(m);
      this.meshes[k] = m;
    }
    this.skin = new Skin(scene);
    this.travel = 1;       // fartsretning langs brettet: 1 = nesen først, -1 = halen først (fakie)
    this.lastWorld = null; // siste positur i verdenskoordinater (brukes når ragdollen lages)
  }

  // Bytt kapslene mot den ferdige figuren når modellen er lastet
  useModel(mesh) {
    this.skin.attach(mesh);
    for (const m of Object.values(this.meshes)) m.visible = false;
  }

  // Plasser figuren: positur (lokal) * ramme (posisjon + rotasjon i verden)
  place(P, origin, quat) {
    const W = {};
    for (const [k, [a, b]] of Object.entries(P)) {
      W[k] = [a.clone().applyQuaternion(quat).add(origin), b.clone().applyQuaternion(quat).add(origin)];
    }
    this.lastWorld = W;
    for (const [k, [a, b]] of Object.entries(W)) this.setSegment(this.meshes[k], a, b, k === 'head');
    this.skin.pose(W, quat, this.travel);
  }

  setSegment(mesh, a, b, isBall) {
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    if (isBall) return;
    mesh.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
  }

  // --- Ragdoll ---
  // Lager rigide kropper fra siste positur. vel(p) gir startfart for et punkt i verden.
  makeRagdoll(vel) {
    this.removeRagdoll();
    const W = this.lastWorld;
    const bodies = {};
    for (const [k, [a, b]] of Object.entries(W)) {
      const d = BODY.parts[k];
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const dir = b.clone().sub(a);
      const len = Math.max(0.02, dir.length());
      const q = k === 'head' ? new THREE.Quaternion() : new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize());
      const v = vel(mid);
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(mid.x, mid.y, mid.z).setRotation(q)
        .setLinvel(v.x, v.y, v.z).setAngularDamping(1.5).setLinearDamping(0.05).setCcdEnabled(true));
      const shape = k === 'head' ? RAPIER.ColliderDesc.ball(d.r) : RAPIER.ColliderDesc.capsule(len / 2, d.r);
      const vol = k === 'head' ? (4 / 3) * Math.PI * d.r ** 3 : Math.PI * d.r ** 2 * len + (4 / 3) * Math.PI * d.r ** 3;
      // Kroppsdelene kolliderer med parken, men ikke med brettet eller hverandre (ledd holder dem sammen)
      this.world.createCollider(shape.setDensity(d.m / vol).setFriction(0.9).setRestitution(0.05)
        .setCollisionGroups(groups(GROUPS.RIDER, ~(GROUPS.BOARD | GROUPS.RIDER))), body);
      bodies[k] = { body, len, q };
    }
    const joints = [];
    for (const [k1, k2, at, type] of JOINTS) {
      const p = at(W);
      const local = (k) => {
        const t = bodies[k].body.translation();
        return p.clone().sub(new THREE.Vector3(t.x, t.y, t.z)).applyQuaternion(bodies[k].q.clone().invert());
      };
      let data;
      if (type === 'knee') {
        // Kne/albue: hengsel rundt akse vinkelrett på lemmet (lokal x)
        data = RAPIER.JointData.revolute(local(k1), local(k2), { x: 1, y: 0, z: 0 });
      } else data = RAPIER.JointData.spherical(local(k1), local(k2));
      const j = this.world.createImpulseJoint(data, bodies[k1].body, bodies[k2].body, true);
      if (type === 'knee' && j.setLimits) j.setLimits(-2.4, 0.05);
      joints.push(j);
    }
    this.skin.grab(bodies);
    this.ragdoll = { bodies, joints };
    return bodies;
  }

  // Myke grenser: uten dem kan ragdollen brette seg helt sammen i hofta og nakken.
  // [del1, del2, minste og største vinkel mellom delenes lengderetninger]
  limitRagdoll(dt) {
    const B = this.ragdoll.bodies, dir = (k) => { const r = B[k].body.rotation(); return new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w)); };
    for (const [k1, k2, lo, hi] of [['torso', 'thighL', 1.2, 3.2], ['torso', 'thighR', 1.2, 3.2], ['thighL', 'thighR', 0, 1.3]]) {
      const a = dir(k1), b = dir(k2), ang = a.angleTo(b), over = ang < lo ? ang - lo : ang > hi ? ang - hi : 0;
      if (!over) continue;
      const axis = a.cross(b); if (axis.lengthSq() < 1e-6) continue; axis.normalize();
      const w1 = B[k1].body.angvel(), w2 = B[k2].body.angvel(), rate = (w2.x - w1.x) * axis.x + (w2.y - w1.y) * axis.y + (w2.z - w1.z) * axis.z;
      const j = axis.multiplyScalar(THREE.MathUtils.clamp(-over * 160 - rate * 5, -90, 90) * dt);
      B[k2].body.applyTorqueImpulse(j, true); B[k1].body.applyTorqueImpulse(j.clone().negate(), true);
    }
    // Hodet er en kule uten lengderetning: hold det over nakken i stedet
    const t = B.torso.body, h = B.head.body, up = dir('torso'), n = new THREE.Vector3().subVectors(h.translation(), t.translation()).normalize(), ang = up.angleTo(n);
    if (ang > 0.35) { const f = up.addScaledVector(n, -up.dot(n)).normalize().multiplyScalar(Math.min(250, 600 * (ang - 0.35)) * dt); h.applyImpulse(f, true); t.applyImpulse(f.clone().negate(), true); }
  }

  removeRagdoll() {
    if (!this.ragdoll) return;
    for (const j of this.ragdoll.joints) this.world.removeImpulseJoint(j, true);
    for (const { body } of Object.values(this.ragdoll.bodies)) this.world.removeRigidBody(body);
    this.ragdoll = null;
  }

  // Ragdoll -> meshes
  syncRagdoll() {
    for (const [k, { body, len }] of Object.entries(this.ragdoll.bodies)) {
      const m = this.meshes[k];
      const t = body.translation(), r = body.rotation();
      m.position.set(t.x, t.y, t.z);
      m.quaternion.set(r.x, r.y, r.z, r.w);
    }
    this.skin.follow();
  }

  // Tyngdepunkt for ragdollen (til kamera osv.)
  ragdollCenter() {
    const t = this.ragdoll.bodies.torso.body.translation();
    return new THREE.Vector3(t.x, t.y, t.z);
  }
}
