// Tredjepersonskamera: følger brettet, kan roteres (mus høyreknapp / touch-dra øverst / D-pad)
// og zoomes (hjul / klyp / D-pad). Unngår å gå gjennom parken med en stråletest.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { SETTINGS } from './settings.js';
import { GROUPS, groups } from './config.js';

export class CameraRig {
  constructor(camera, world, dom) {
    this.camera = camera;
    this.world = world;
    this.yawOff = 0.35;        // rad rundt brettet (litt på skrå som standard)
    this.pitchOff = 0;         // ekstra høyde
    this.zoom = 1;             // ganger avstand
    this.idle = 99;            // s siden spilleren roterte
    this.pos = new THREE.Vector3(-4, 2, 4);
    this.target = new THREE.Vector3();
    this.fwd = new THREE.Vector3(1, 0, 0);
    this.attachMouse(dom);
  }

  rotate(dYaw, dPitch) {
    this.yawOff += dYaw;
    this.pitchOff = THREE.MathUtils.clamp(this.pitchOff + dPitch, -0.5, 1.6);
    this.idle = 0;
  }
  zoomBy(f) { this.zoom = THREE.MathUtils.clamp(this.zoom * f, 0.55, 2.2); }

  attachMouse(dom) {
    let drag = null;
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    dom.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && (e.button === 2 || e.button === 1)) { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; e.preventDefault(); }
    });
    addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      this.rotate(-(e.clientX - drag.x) * 0.006, (e.clientY - drag.y) * 0.004);
      drag.x = e.clientX; drag.y = e.clientY;
    });
    addEventListener('pointerup', (e) => { if (drag && e.pointerId === drag.id) drag = null; });
    dom.addEventListener('wheel', (e) => { this.zoomBy(Math.exp(e.deltaY * 0.001)); e.preventDefault(); }, { passive: false });
  }

  // Touch: én finger drar = roter, to fingre klyper = zoom (på et eget felt øverst på skjermen)
  attachTouchZone(el) {
    const pts = new Map();
    let pinch = 0;
    el.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { el.setPointerCapture(e.pointerId); } catch {} e.preventDefault(); });
    el.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      if (pts.size === 1) this.rotate(-(e.clientX - p.x) * 0.008, (e.clientY - p.y) * 0.005);
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) this.zoomBy(pinch / d);
        pinch = d;
      }
    });
    const end = (e) => { pts.delete(e.pointerId); pinch = 0; };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  snap() { this.pos.set(1e9, 0, 0); }

  // at: brettets glattede posisjon (mellom to fysikksteg), slik at kameraet og brettet beveger seg likt
  update(dt, boardBody, pad, at) {
    if (pad?.camYaw) this.rotate(pad.camYaw * 2.2 * dt, 0);
    if (pad?.camZoom) this.zoomBy(Math.exp(pad.camZoom * 1.2 * dt));
    this.idle += dt;
    if (SETTINGS.camAutoCenter && this.idle > 2) {
      // Glir tilbake bak deg
      const k = 1 - Math.exp(-1.2 * dt);
      this.yawOff += (0.35 - this.yawOff) * k;
      this.pitchOff += (0 - this.pitchOff) * k;
    }
    const t = at ?? boardBody.translation(), v = boardBody.linvel(), r = boardBody.rotation();
    const bfwd = new THREE.Vector3(1, 0, 0).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w));
    bfwd.y = 0;
    // Retning: fartsretningen når du ruller, ellers brettets retning
    const want = Math.hypot(v.x, v.z) > 0.6 ? new THREE.Vector3(v.x, 0, v.z).normalize() : bfwd.normalize();
    if (want.lengthSq() > 0.5) this.fwd.lerp(want, 1 - Math.exp(-3 * dt)).normalize();

    const dist = SETTINGS.camDistance * this.zoom;
    const height = SETTINGS.camHeight * (0.6 + 0.4 * this.zoom) + this.pitchOff * dist * 0.6;
    const dir = this.fwd.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yawOff);
    const focus = new THREE.Vector3(t.x, t.y + 0.55, t.z);
    let desired = focus.clone().addScaledVector(dir, -dist).add(new THREE.Vector3(0, height, 0));

    // Kollisjon: ikke gå gjennom vegger/ramper
    const toCam = desired.clone().sub(focus);
    const len = toCam.length();
    const ray = new RAPIER.Ray(focus, toCam.clone().divideScalar(len));
    const hit = this.world.castRay(ray, len, true, undefined, groups(0x0001, ~(GROUPS.BOARD | GROUPS.RIDER)));
    if (hit) desired = focus.clone().addScaledVector(toCam, Math.max(0.25, hit.timeOfImpact - 0.2) / len);

    if (this.pos.distanceTo(desired) > 12) { this.pos.copy(desired); this.target.copy(focus); }
    this.pos.lerp(desired, 1 - Math.exp(-6 * dt));
    this.target.lerp(focus, 1 - Math.exp(-12 * dt));
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.target);
    if (this.camera.fov !== SETTINGS.fov) { this.camera.fov = SETTINGS.fov; this.camera.updateProjectionMatrix(); }
  }
}
