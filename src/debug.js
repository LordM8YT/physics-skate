// Fysikk-debug (F1 / innstillinger): kollisjonsformer, tyngdepunkt, rigid body-posisjoner,
// hjulkontakter, fartsvektorer, rotasjonsfart, ledd og rytterens balanse.
import * as THREE from 'three';

const noDepth = (color) => new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9 });

export class Debug {
  constructor(scene, world, board, rider) {
    Object.assign(this, { scene, world, board, rider });
    this.enabled = false;
    this.group = new THREE.Group();
    this.group.renderOrder = 999;
    scene.add(this.group);

    // Kollisjonsformer (Rapiers egen debug-tegning: kollidere + ledd)
    this.lines = new THREE.LineSegments(new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.6 }));
    this.group.add(this.lines);
    // Hjulkontakter
    this.contacts = [0, 1, 2, 3].map(() => this.add(new THREE.Mesh(new THREE.SphereGeometry(0.025), noDepth(0xff00ff))));
    // Tyngdepunkt (brett+rytter / rytterkropp)
    this.com = this.add(new THREE.Mesh(new THREE.SphereGeometry(0.045), noDepth(0xffff00)));
    this.riderCom = this.add(new THREE.Mesh(new THREE.SphereGeometry(0.045), noDepth(0xffaa00)));
    // Fart og rotasjonsfart
    this.vel = this.add(new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, 0x00ff66, 0.12, 0.06));
    this.angVel = this.add(new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1, 0xff3355, 0.12, 0.06));
    this.riderVel = this.add(new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, 0x33ddff, 0.12, 0.06));
    // Balanse: rytterens kroppsretning (pendelen)
    this.balance = this.add(new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 0.95, 0xffffff, 0.1, 0.05));
    // Rigid body-posisjoner: små akse-kryss (pool)
    this.axes = [];
    // Ledd i ragdollen
    this.joints = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xff8800, depthTest: false }));
    this.add(this.joints);
    for (const o of this.group.children) o.renderOrder = 999;
  }

  add(o) { this.group.add(o); o.traverse?.((c) => { if (c.material) { c.material.depthTest = false; c.renderOrder = 999; } }); return o; }

  arrow(a, origin, v, scale, min = 0.02) {
    const len = v.length() * scale;
    a.visible = len > min;
    if (!a.visible) return;
    a.position.copy(origin);
    a.setDirection(v.clone().normalize());
    a.setLength(len, Math.min(0.15, len * 0.3), Math.min(0.08, len * 0.15));
  }

  update() {
    this.group.visible = this.enabled;
    if (!this.enabled) return;
    const { world, board, rider } = this;
    const { vertices, colors } = world.debugRender();
    this.lines.geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    this.lines.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));

    for (let i = 0; i < 4; i++) {
      const on = board.vehicle.wheelIsInContact(i);
      this.contacts[i].visible = on;
      if (on) { const p = board.vehicle.wheelContactPoint(i); this.contacts[i].position.set(p.x, p.y, p.z); }
    }
    const b = board.body;
    const com = new THREE.Vector3().copy(b.worldCom());
    this.com.position.copy(com);
    this.arrow(this.vel, com, new THREE.Vector3().copy(b.linvel()), 0.25);
    this.arrow(this.angVel, com, new THREE.Vector3().copy(b.angvel()), 0.15);

    const rb = rider.body ?? rider.figure.ragdoll?.bodies.torso.body;
    this.riderCom.visible = this.riderVel.visible = !!rb;
    if (rb) {
      const rc = new THREE.Vector3().copy(rb.worldCom());
      this.riderCom.position.copy(rc);
      this.arrow(this.riderVel, rc, new THREE.Vector3().copy(rb.linvel()), 0.25);
    }
    // Balanse-pendelen (bare mens du står på brettet)
    this.balance.visible = rider.state === 'riding';
    if (this.balance.visible) {
      const q = new THREE.Quaternion().copy(b.rotation());
      const th = rider.balance.th;
      const dir = new THREE.Vector3(Math.sin(th.x), 1, Math.sin(th.y)).normalize().applyQuaternion(q);
      this.balance.position.copy(rider.deckPoint());
      this.balance.setDirection(dir);
    }

    // Akse-kryss på hver rigid body som beveger seg
    let k = 0;
    world.forEachRigidBody((body) => {
      if (!body.isDynamic()) return;
      if (!this.axes[k]) { this.axes[k] = this.add(new THREE.AxesHelper(0.18)); }
      const ax = this.axes[k++];
      ax.visible = true;
      ax.position.copy(body.translation());
      ax.quaternion.copy(body.rotation());
    });
    for (; k < this.axes.length; k++) this.axes[k].visible = false;

    // Ragdoll-ledd: linje mellom kroppsdelene som er koblet
    const rd = rider.figure.ragdoll;
    this.joints.visible = !!rd;
    if (rd) {
      const pts = [];
      for (const j of rd.joints) {
        const p1 = j.body1().translation(), p2 = j.body2().translation();
        pts.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
      }
      this.joints.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    }
  }
}
