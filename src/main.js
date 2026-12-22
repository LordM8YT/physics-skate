import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import * as CONFIG from './config.js';
import { buildPark, applyKit, applyProps } from './park.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import kitUrl from './assets/park-kit.glb?url';
import skaterUrl from './assets/skater.glb?url';
import propsUrl from './assets/props.glb?url';
import { Board } from './board.js';
import { Rider } from './rider.js';
import { createTouchControls, TOUCH } from './touch.js';
import { createFlick, FLICK } from './flick.js';
import { createGamepad } from './gamepad.js';
import { bytes } from './bytes.js';
import { Score } from './score.js';
import { Store } from './leaderboard.js';
import { Online } from './online.js';
import { Sound } from './sound.js';
import { Smoother } from './smooth.js';
import { CameraRig } from './camera.js';
import { Debug } from './debug.js';
import { UI } from './ui.js';
import { SETTINGS, loadSettings } from './settings.js';
import { skyCloudTexture } from './textures.js';

const { PHYSICS, MANUAL, GRIND } = CONFIG;
const params = new URLSearchParams(location.search);
const testMode = params.has('paused');
loadSettings();
if (params.has('debug')) SETTINGS.debug = true;

await RAPIER.init();

// --- Renderer / scene ---
const isTouch = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ antialias: !isTouch || devicePixelRatio < 2, preserveDrawingBuffer: testMode, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = skyCloudTexture();
// Svakt miljølys: gir metall (coping, rails, vinkeljern) noe å speile, ellers ser det svart ut
const metalEnv = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.fog = new THREE.Fog(0xd9cdb8, 70, 260);
const camera = new THREE.PerspectiveCamera(SETTINGS.fov, innerWidth / innerHeight, 0.05, 900);

// Lys: lav sol (gyllen time) + himmel/bakke-lys
scene.add(new THREE.HemisphereLight(0xbfd6ff, 0x7a6650, 1.05));
const sun = new THREE.DirectionalLight(0xffd6a0, 2.9);
sun.position.set(-26, 22, -14);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 90 });
scene.add(sun, sun.target);

// Kvalitet: pikseltetthet og skygger (auto: lavere på mobil)
function applyQuality() {
  let q = SETTINGS.quality;
  if (q === 'auto') q = isTouch ? (devicePixelRatio > 2.5 ? 'low' : 'medium') : 'high';
  const pr = { low: 1, medium: Math.min(devicePixelRatio, 1.5), high: Math.min(devicePixelRatio, 2) }[q];
  renderer.setPixelRatio(pr);
  renderer.shadowMap.enabled = q !== 'low';
  sun.castShadow = q !== 'low';
  const size = q === 'high' ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  scene.fog.far = q === 'low' ? 160 : 260;
  scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  renderer.setSize(innerWidth, innerHeight);
  return q;
}

// --- Fysikk ---
const world = new RAPIER.World({ x: 0, y: PHYSICS.gravity, z: 0 });
world.timestep = 1 / PHYSICS.stepHz;
const park = buildPark(scene, world);
// Ekte 3D-modeller (Blender) lastes i bakgrunnen og erstatter de kodegenererte formene.
// Spillet kan startes før de er lastet; kollisjonen er den samme uansett.
park.kitLoaded = import('three/examples/jsm/loaders/GLTFLoader.js')
  .then(({ GLTFLoader }) => {
    const l = new GLTFLoader();
    // Teksturer via <img> i stedet for fetch(blob:), som noen nettsider blokkerer
    l.register((parser) => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'img_textures' }; });
    // Hver for seg: feiler den ene, vises den andre likevel
    const load = (url, use) => bytes(url).then((b) => l.parseAsync(b, '')).then(use).catch((e) => console.warn('modeller ikke lastet:', e));
    return Promise.all([
      load(kitUrl, (g) => { park.kitCount = applyKit(scene, park, g); }),
      load(skaterUrl, (g) => { rider.figure.useModel(g.scene.getObjectByProperty('isMesh', true)); }),
      load(propsUrl, (g) => { park.propCount = applyProps(scene, park, g); }),
    ]);
  })
  .finally(() => scene.traverse((o) => {
    // Bare metall får refleksjoner (ellers ser coping/rails svarte ut uten å vaske ut betongen)
    const m = o.material;
    if (m && m.metalness > 0.4 && !m.envMap) { m.envMap = metalEnv; m.envMapIntensity = m.metalness > 0.8 ? 0.8 : 0.3; m.needsUpdate = true; }
  }))
  .catch((e) => console.warn('park-kit ikke lastet:', e));
const board = new Board(scene, world, park.grindables);
const rider = new Rider(scene, world, board);
const debug = new Debug(scene, world, board, rider);
const sound = new Sound(board, rider);
const smoother = new Smoother([board.root, ...Object.values(rider.figure.meshes), ...rider.figure.skin.skeleton.bones], () => { board.syncVisuals(); rider.syncVisuals(); });
const rig = new CameraRig(camera, world, renderer.domElement);

// --- Input: tastatur + mus-flikk + touch + håndkontroll slås sammen ---
const keys = new Set();
const flick = createFlick();
flick.attach(renderer.domElement, (e) => e.pointerType === 'mouse' && e.button <= 0);
const touch = testMode && !params.has('touch') ? { lean: 0, throttle: 0, pushBtn: false, ollieBtn: false } : createTouchControls(flick);
if (touch.cameraZone) rig.attachTouchZone(touch.cameraZone);
const pad = createGamepad(flick);

const BASE = { manualAssist: MANUAL.assistK, grindAssist: GRIND.assistK, flickSpeed: FLICK.fullSpeed, flickDist: FLICK.minDist };
function applySettings() {
  TOUCH.sensitivity = SETTINGS.touchSensitivity;
  FLICK.fullSpeed = BASE.flickSpeed / SETTINGS.flickSensitivity;
  FLICK.minDist = BASE.flickDist / Math.sqrt(SETTINGS.flickSensitivity);
  MANUAL.assistK = BASE.manualAssist * SETTINGS.assist;
  GRIND.assistK = BASE.grindAssist * SETTINGS.assist;
  debug.enabled = SETTINGS.debug;
  sound.volume = SETTINGS.volume;
  applyQuality();
}

const store = new Store();
const online = new Online(store);
const score = new Score(board, rider, store);
const restart = () => { rider.reset(); score.clear(); rig.snap(); };
const play = (run) => { restart(); if (run) { score.startRun(); online.startRun(); } else score.free(); rig.yawOff = 0.35; rig.idle = 99; };
const ui = new UI({ pad, score, store, online, onPlay: play, onHome: () => { restart(); score.free(); }, onRestart: restart, onSettings: applySettings });
score.onGoal = (g) => ui.goalToast(g);
score.onBank = ({ points, names }) => { if (points >= 500) store.add('line', points, names.slice(0, 6).join(', ')); online.submitLine(points, names); };
score.onRunEnd = (r) => ui.showResult(r, store.add('run', r.points, `Beste linje ${r.bestLine.toLocaleString('nb-NO')}`), online.submitRun(r.points, r.bestLine));
pad.onStart = () => { if (ui.open === 'start') document.activeElement?.click?.(); else ui.toggle(); };
pad.onBack = restart;
pad.onConnect = (name) => ui.showPadToast(name);

addEventListener('keydown', (e) => {
  if (e.code === 'Escape') { ui.toggle(); return; }
  if (ui.open) return;
  keys.add(e.code);
  if (e.code === 'KeyR') restart();
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  // Tastatur-snarveier for triks (sender et ferdig flikk)
  const kb = { KeyQ: [-0.6, 0.8, 0.7], KeyE: [0.6, 0.8, 0.7], KeyZ: [-1, 0, 0.3], KeyX: [-1, 0, 0.8], KeyF: [0, -1, 0.5], KeyG: [-0.6, -0.8, 0.5] }[e.code];
  if (kb && !e.repeat) flick.emit(kb[0], kb[1], kb[2]);
  if (e.code === 'F1') { e.preventDefault(); SETTINGS.debug = !SETTINGS.debug; applySettings(); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
// iOS: hindre klyp-zoom og dobbelttrykk-zoom på siden
for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, (e) => e.preventDefault());

const clamp1 = (v) => Math.max(-1, Math.min(1, v));
function readInput() {
  const kbThrottle = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const kbSteer = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
  return {
    throttle: clamp1(kbThrottle + touch.throttle + (touch.pushBtn ? 1 : 0) + pad.throttle),
    steer: clamp1(kbSteer + touch.lean + pad.steer),
    ollie: keys.has('Space') || touch.ollieBtn || flick.held || pad.ollie,
    flick: flick.take(),
  };
}

// --- HUD-data ---
const deg = THREE.MathUtils.radToDeg;
function hudState(fps, physMs) {
  const s = { speed: board.speed(), air: rider.state === 'air' ? rider.airTime : 0, fakie: rider.state === 'riding' && board.fakie,
};
  if (rider.state === 'air' && rider.trick && rider.trick.kind !== 'ollie') {
    s.rotation = [['Flip', rider.rollAcc], ['Shove', rider.yawAcc]].filter(([, a]) => Math.abs(a) > 0.35).map(([n, a]) => `${n} ${Math.abs(deg(a)).toFixed(0)}°`).join('   ');
  } else if (rider.state === 'air' && Math.abs(rider.spinAcc ?? 0) > 0.3) s.rotation = `Spinn ${Math.abs(deg(rider.spinAcc)).toFixed(0)}°`;
  if (board.manual) {
    const max = MANUAL.maxLift, t = MANUAL.targetLift;
    s.balance = { active: true, label: `${board.manual < 0 ? 'Manual' : 'Nose manual'} ${board.manualTime.toFixed(1).replace('.', ',')} s`,
      pos: THREE.MathUtils.clamp(board.lift / max, 0, 1), zone: [(t - 4) / max, (t + 4) / max], danger: board.lift / max };
  } else if (board.grind) {
    const max = GRIND.maxTilt, tl = board.grindTilt ?? 0;
    s.balance = { active: true, label: `${board.grind.type} ${board.grind.time.toFixed(1).replace('.', ',')} s`,
      pos: THREE.MathUtils.clamp(0.5 - tl / (2 * max), 0, 1), zone: [0.42, 0.58], danger: Math.abs(tl) / max };
  } else if (rider.state === 'riding') {
    const b = rider.balance, dev = b.dev ?? 0;
    s.balance = { label: 'Balanse', pos: THREE.MathUtils.clamp(0.5 + b.th.y / 1.2, 0, 1), zone: [0.4, 0.6], danger: dev / THREE.MathUtils.degToRad(45) };
  } else s.balance = { label: rider.state === 'air' ? 'I lufta' : 'Falt', pos: 0.5, zone: [0.4, 0.6], danger: 0 };

  if (SETTINGS.debug || SETTINGS.showFps) {
    let t = `FPS ${fps.toFixed(0)}  fysikk ${physMs.toFixed(2)} ms/bilde`;
    if (SETTINGS.debug) {
      let bodies = 0; world.forEachRigidBody(() => bodies++);
      t += `\nrigid bodies ${bodies}  tilstand ${rider.state}\nhjul ${board.wheelsInContact()}/4  lene ${(board.lean * 100).toFixed(0)}%  tilt ${deg(board.tilt).toFixed(1)}°` +
        `\nbalanse-avvik ${deg(rider.balance.dev ?? 0).toFixed(0)}°  kropp (${deg(rider.balance.th.x).toFixed(0)}°, ${deg(rider.balance.th.y).toFixed(0)}°)` +
        `\nmasse ${board.body.mass().toFixed(1)} kg  fart ${board.speed().toFixed(2)} m/s`;
    }
    s.debugText = t;
  }
  return s;
}

// --- Fast fysikksteg ---
const STEP = 1 / PHYSICS.stepHz;
function stepPhysics(input = readInput()) {
  rider.update(STEP, input);
  score.step(STEP);
  board.update(STEP, input);
  world.step();
  sound.step(STEP, input);
}

let acc = 0, last = performance.now(), fps = 60, physMs = 0;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  pad.poll();
  ui.padNav(pad);
  ui.padPanel();
  if (!ui.open) {
    acc += dt;
    let n = 0;
    const t0 = performance.now();
    while (acc >= STEP && n < PHYSICS.maxStepsPerFrame) {
      if (acc < 2 * STEP || n === PHYSICS.maxStepsPerFrame - 1) smoother.remember();   // tilstanden før siste steg
      stepPhysics(); acc -= STEP; n++;
    }
    physMs += (performance.now() - t0 - physMs) * 0.1;
    if (n === PHYSICS.maxStepsPerFrame) acc = 0;
  } else { acc = 0; flick.take(); }
  sound.frame(!!ui.open);
  render(dt, ui.open ? 1 : acc / STEP);
  requestAnimationFrame(frame);
}
// Når en meny er åpen flyttes bildet så rytteren står i den ledige delen av skjermen
const shift = { x: 0, y: 0 };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
function menuView(dt) {
  if (ui.open === 'start' && !calm.matches) rig.rotate(0.1 * dt, 0);
  const c = ui.covered(), k = calm.matches ? 1 : 1 - Math.exp(-9 * dt);
  shift.x += (c.x - shift.x) * k; shift.y += (c.y - shift.y) * k;
  if (shift.x + shift.y > 0.002) camera.setViewOffset(innerWidth, innerHeight, -innerWidth * shift.x / 2, innerHeight * shift.y / 2, innerWidth, innerHeight);
  else if (camera.view?.enabled) camera.clearViewOffset();
}
function render(dt = 1 / 60, alpha = 1) {
  menuView(dt);
  smoother.apply(alpha);
  rig.update(dt, board.body, pad, board.root.position);
  // Skyggene følger brettet (mindre skyggekart = skarpere skygger der du er)
  const t = board.root.position;
  sun.target.position.set(t.x, 0, t.z);
  sun.position.set(t.x - 26, 22, t.z - 14);
  debug.update();
  ui.updateHud(hudState(fps, physMs));
  renderer.render(scene, camera);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

applySettings();

// Testkrok: lar automatiske tester steppe simuleringen deterministisk
window.__game = {
  world, board, rider, keys, debug, config: CONFIG, settings: SETTINGS, ui, pad, rig, applySettings, renderer, park, sound, score, store, online, play, smoother, frame,
  spot(name, y = 0.2) { const s = park.spots[name]; return { x: s.x, y, z: s.z }; },
  step(n, input) {
    for (let i = 0; i < n; i++) stepPhysics({ throttle: 0, steer: 0, ollie: false, ...(input ?? readInput()) });
  },
  render(frames = 1) { for (let i = 0; i < frames; i++) render(1 / 60); },
};

document.getElementById('loading')?.remove();
if (testMode) { ui.hide(); render(); }
else {
  for (let i = 0; i < 90; i++) stepPhysics({ throttle: 0, steer: 0, ollie: false, flick: null });   // la rytteren finne balansen bak menyen
  ui.show('start');
  requestAnimationFrame(frame);
}
