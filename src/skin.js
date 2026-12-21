// Den synlige figuren. Hvert bein følger én fysisk kroppsdel (se figure.js); det finnes ingen animasjoner her.
// Hvilestillingen er T-positur, med leddene fra tools/blender/rig_skater.py.
import * as THREE from 'three';

export const BONES = ['pelvis', 'torso', 'head', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'uArmL', 'fArmL', 'uArmR', 'fArmR'];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const REST = { pelvis: [V(0, 0.92, -0.01), V(0, 1.12, -0.01)], torso: [V(0, 0.92, -0.01), V(0, 1.44, -0.05)], head: [V(0, 1.47, -0.05), V(0, 1.64, -0.02)] };
for (const [S, q] of [['L', 1], ['R', -1]]) Object.assign(REST, {
  ['thigh' + S]: [V(q * 0.1, 0.9, -0.01), V(q * 0.145, 0.49, -0.02)], ['shin' + S]: [V(q * 0.145, 0.49, -0.02), V(q * 0.165, 0.09, -0.07)],
  ['foot' + S]: [V(q * 0.165, 0.09, -0.07), V(q * 0.165, 0.19, -0.07)],
  ['uArm' + S]: [V(q * 0.19, 1.4, -0.05), V(q * 0.45, 1.37, -0.07)], ['fArm' + S]: [V(q * 0.45, 1.37, -0.07), V(q * 0.68, 1.375, -0.05)],
});
const ANKLE = 0.04;          // ankelen i modellen sitter så mye over fotpunktet i fysikken
const _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4();

// Bein fra a mot b. front = retningen forsiden av kroppsdelen peker
function orient(bone, a, b, front, restLen) {
  _y.subVectors(b, a); const len = _y.length(); _y.divideScalar(len || 1);
  _x.crossVectors(_y, front).normalize(); _z.crossVectors(_x, _y);
  bone.position.copy(a);
  bone.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  bone.scale.set(1, restLen ? len / restLen : 1, 1);
}

export class Skin {
  constructor(scene) {
    this.scene = scene;
    this.bones = {}; this.restLen = {};
    this.root = new THREE.Group();
    const inverses = BONES.map((k) => {
      const b = new THREE.Bone(), [a, e] = REST[k];
      this.restLen[k] = a.distanceTo(e);
      orient(b, a, e, V(0, 0, 1), this.restLen[k]);
      b.updateMatrix(); this.bones[k] = b; this.root.add(b);
      return b.matrix.clone().invert();
    });
    this.skeleton = new THREE.Skeleton(Object.values(this.bones), inverses);
    this.look = 1;             // hodet: 1 = mot nesen, -1 = mot halen
    scene.add(this.root);
  }
  // geometry/material fra skater.glb
  attach(mesh) {
    const s = new THREE.SkinnedMesh(mesh.geometry, mesh.material);
    s.castShadow = s.receiveShadow = true; s.frustumCulled = false;
    this.scene.add(s);
    s.bind(this.skeleton, new THREE.Matrix4());
    this.mesh = s;
  }

  // W = kroppsdelene i verden, q = kroppens ramme (x langs brettet, y opp, z mot tærne)
  pose(W, q, travel) {
    const B = this.bones, L = this.restLen;
    const along = V(1, 0, 0).applyQuaternion(q), up = V(0, 1, 0).applyQuaternion(q), front = V(0, 0, 1).applyQuaternion(q);
    const set = (k, a, b, f, stretch = true) => orient(B[k], a, b, f, stretch ? L[k] : 0);
    const hip = W.pelvis[0].clone().add(W.pelvis[1]).multiplyScalar(0.5), chest = W.torso[1], spine = chest.clone().sub(hip).normalize();
    set('pelvis', hip, hip.clone().add(spine).add(up), front, false);
    set('torso', hip, chest, front);
    // Blikket følger fartsretningen, ikke brystet
    this.look += (travel - this.look) * 0.08;
    const face = front.clone().addScaledVector(along, 1.7 * this.look);
    const neck = chest.clone().addScaledVector(spine, 0.03);
    set('head', neck, neck.clone().addScaledVector(spine, 1).addScaledVector(up, 1.5), face, false);
    const knee = front.clone().addScaledVector(up, 0.7);
    for (const S of ['L', 'R']) {
      const ankle = W['shin' + S][1].clone().addScaledVector(up, ANKLE);
      set('thigh' + S, W['thigh' + S][0], W['thigh' + S][1], knee);
      set('shin' + S, W['shin' + S][0], ankle, knee);
      // Forfoten skrått fremover, bakfoten på tvers, slik man står på et brett
      const toe = front.clone().addScaledVector(along, (S === 'L' ? 1 : -1) * (this.look > 0 === (S === 'L') ? 0.38 : 0.05));
      set('foot' + S, ankle, ankle.clone().add(up), toe, false);
      set('uArm' + S, W['uArm' + S][0], W['uArm' + S][1], front);
      set('fArm' + S, W['fArm' + S][0], W['fArm' + S][1], front);
    }
  }

  // Ved fall: hvert bein henger fast i sin ragdoll-del slik det var i øyeblikket fallet startet
  grab(bodies) {
    this.held = BONES.map((k) => {
      const { body, q } = bodies[k.replace('foot', 'shin')], b = this.bones[k], t = body.translation(), inv = q.clone().invert();
      return { b, body, p: b.position.clone().sub(V(t.x, t.y, t.z)).applyQuaternion(inv), q: inv.multiply(b.quaternion) };
    });
  }
  follow() {
    for (const { b, body, p, q } of this.held) {
      const t = body.translation(), r = body.rotation(), rq = b.quaternion.set(r.x, r.y, r.z, r.w);
      b.position.copy(p).applyQuaternion(rq).add(V(t.x, t.y, t.z));
      rq.multiply(q);
    }
  }
}
