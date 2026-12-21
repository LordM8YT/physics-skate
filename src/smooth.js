// Glatter bildet mellom to fysikksteg. Fysikken går fast på 120 Hz; på en 144 Hz-skjerm ville hvert
// sjette bilde ellers stått stille. Bare utseendet påvirkes, aldri simuleringen.
import * as THREE from 'three';

const SNAP = 0.6;   // m – større hopp enn dette er en flytting (start på nytt), ikke bevegelse

export class Smoother {
  constructor(objects, sync) {
    this.sync = sync;
    this.items = objects.map((o) => ({ o, p: new THREE.Vector3(), q: new THREE.Quaternion() }));
    this.has = false;
  }
  // Husk hvordan alt så ut rett før siste fysikksteg
  remember() {
    this.sync();
    for (const i of this.items) { i.p.copy(i.o.position); i.q.copy(i.o.quaternion); }
    this.has = true;
  }
  // alpha 0 = forrige steg, 1 = siste steg
  apply(alpha) {
    this.sync();
    if (!this.has || alpha >= 1) return;
    for (const { o, p, q } of this.items) {
      if (p.distanceToSquared(o.position) > SNAP * SNAP) continue;
      o.position.lerpVectors(p, o.position, alpha);
      o.quaternion.slerpQuaternions(q, o.quaternion.clone(), alpha);
    }
  }
}
