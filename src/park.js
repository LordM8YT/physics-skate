// Skatepark. Hver form lager både en Three-mesh og en Rapier-kollider fra samme geometri.
// Plasseringene av quarter pipes, kicker, bank, ledge, rail og trapp er de samme som testene bruker.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { concreteTexture, grassTexture, muralTexture, signTexture, fenceTexture, windowTexture, paverTexture } from './textures.js';

const TEX_SCALE = 0.5; // én tekstur-flis per 2 m

const mats = {};
function makeMaterials() {
  if (mats.concrete) return mats;
  mats.concrete = new THREE.MeshStandardMaterial({ map: concreteTexture({ base: [168, 166, 160], seed: 2 }), roughness: 0.92 });
  mats.ramp = new THREE.MeshStandardMaterial({ map: concreteTexture({ base: [182, 180, 174], seed: 5, stains: 3 }), roughness: 0.85, side: THREE.DoubleSide });
  mats.ground = new THREE.MeshStandardMaterial({ map: concreteTexture({ base: [172, 168, 160], seam: 2, seed: 9, stains: 4, soft: true }), roughness: 0.9 });
  mats.wall = new THREE.MeshStandardMaterial({ map: concreteTexture({ base: [120, 118, 114], seed: 11 }), roughness: 0.95 });
  mats.coping = new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.3, metalness: 0.9 });
  mats.rail = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.35, metalness: 0.7 });
  mats.ledgeEdge = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.35, metalness: 0.8 });
  mats.wood = new THREE.MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.8 });
  mats.darkMetal = new THREE.MeshStandardMaterial({ color: 0x2d3136, roughness: 0.5, metalness: 0.7 });
  mats.plate = new THREE.MeshStandardMaterial({ color: 0x6c7176, roughness: 0.6, metalness: 0.55 });
  mats.lamp = new THREE.MeshStandardMaterial({ color: 0xfff2cc, emissive: 0xffd58a, emissiveIntensity: 1.4 });
  mats.grass = new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 1 });
  for (const k of ['concrete', 'ramp', 'wall', 'ground']) mats[k].vertexColors = true;
  mats.turf = new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 1, vertexColors: true });
  mats.turf.map = mats.turf.map.clone(); mats.turf.map.repeat.set(1, 1);
  // B: betongplater i ulike nyanser + stor-skala variasjon (støpt betong), i shaderen
  mats.ground.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWPos;
float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  float slab = h21(floor(vWPos.xz / 5.0));
  float macro = vnoise(vWPos.xz * 0.09) * 0.6 + vnoise(vWPos.xz * 0.31) * 0.4;
  vec3 tint = mix(vec3(0.86, 0.86, 0.86), vec3(1.1, 1.06, 1.0), slab);
  diffuseColor.rgb *= tint * (0.82 + 0.26 * macro);`);
  };
  mats.leaf = new THREE.MeshStandardMaterial({ color: 0x3e6b3a, roughness: 0.9, flatShading: true });
  mats.trunk = new THREE.MeshStandardMaterial({ color: 0x5b4330, roughness: 1 });
  mats.building = new THREE.MeshStandardMaterial({ color: 0x8d97a6, roughness: 0.9 });
  return mats;
}

// Verdens-UV (triplanar): tekstur i samme skala på alle flater, uansett form
function worldUV(geo, matrix, ao = true) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  // "Bakt" skygge: mørkere nær bakken (der elementer møter betongen), lysere oppover
  const col = new Float32Array(p.count * 3);
  const v = new THREE.Vector3(), nm = new THREE.Vector3();
  const nMat = new THREE.Matrix3().getNormalMatrix(matrix);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(matrix);
    nm.fromBufferAttribute(n, i).applyMatrix3(nMat);
    const ax = Math.abs(nm.x), ay = Math.abs(nm.y), az = Math.abs(nm.z);
    const [a, b] = ay >= ax && ay >= az ? [v.x, v.z] : ax >= az ? [v.z, v.y] : [v.x, v.y];
    uv[i * 2] = a * TEX_SCALE; uv[i * 2 + 1] = b * TEX_SCALE;
    const t = THREE.MathUtils.smoothstep(v.y, 0, 0.7);
    const c = ao ? 0.6 + 0.4 * t : 1;
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = c;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

export function buildPark(scene, world) {
  const M = makeMaterials();
  const park = { colliders: [], grindables: [], kit: [], props: [] };
  // Elementer som også finnes som ekte 3D-modeller (tools/blender). Kollisjonen bygges alltid her fra koden;
  // modellen erstatter bare utseendet når den er lastet (applyKit).
  const kit = (type, params, meshes) => { park.kit.push({ id: `${type}_${park.kit.length}`, type, params, meshes: meshes.filter(Boolean) }); };
  const slick = (c) => c.setFriction(0.08).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);

  function addMesh(geo, mat, pos, rotY = 0, uv = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos.x, pos.y, pos.z);
    m.rotation.y = rotY;
    m.updateMatrixWorld();
    if (uv) m.geometry = worldUV(geo, m.matrixWorld);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  function box(pos, size, mat = M.concrete, collide = true) {
    const m = addMesh(new THREE.BoxGeometry(size.x, size.y, size.z), mat, pos);
    if (collide) park.colliders.push(world.createCollider(
      RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2).setTranslation(pos.x, pos.y, pos.z).setFriction(0.8)));
    return m;
  }

  // Trimesh-kollider fra en mesh i verden. Delte hjørner + FIX_INTERNAL_EDGES hindrer
  // "spøkelseskollisjoner" der hjul/trucks hekter seg i kanter mellom trekanter.
  // Bunnflater i bakkehøyde tas ikke med – de kan bare gi falske kontakter.
  function trimeshFrom(geos) {
    const parts = geos.map(([geo, matrix]) => {
      const g = geo.clone().applyMatrix4(matrix);
      for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
      return g.index ? g.toNonIndexed() : g;
    });
    const total = parts.reduce((s, g) => s + g.attributes.position.count, 0);
    const all = new Float32Array(total * 3);
    let o = 0;
    for (const g of parts) { all.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(all, 3));
    const mg = mergeVertices(merged, 1e-4);
    const vp = mg.attributes.position.array, ix = mg.index.array;
    const keep = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < ix.length; i += 3) {
      a.fromArray(vp, ix[i] * 3); b.fromArray(vp, ix[i + 1] * 3); c.fromArray(vp, ix[i + 2] * 3);
      const n = b.clone().sub(a).cross(c.clone().sub(a));
      const bottom = n.y < -1e-9 && Math.abs(n.x) < 1e-9 && Math.abs(n.z) < 1e-9 && a.y < 0.01;
      if (!bottom && n.lengthSq() > 1e-14) keep.push(ix[i], ix[i + 1], ix[i + 2]);
    }
    const col = world.createCollider(
      RAPIER.ColliderDesc.trimesh(new Float32Array(vp), new Uint32Array(keep), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.8));
    park.colliders.push(col);
    return col;
  }

  // Ekstrudert 2D-profil (XY-plan). Bredde langs Z.
  function profile(points, width, pos, rotY, mat = M.ramp) {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 1 });
    geo.translate(0, 0, -width / 2);
    const m = addMesh(geo, mat, { x: pos.x, y: pos.y - 0.002, z: pos.z }, rotY);
    trimeshFrom([[geo, m.matrixWorld]]);
    m.userData.profile = { pts: points, width, pos: { x: pos.x, y: pos.y, z: pos.z }, rotY };
    return m;
  }
  const kitProfile = (m, extra = {}) => kit('profile', { ...m.userData.profile, ...extra }, [m]);

  // Metall-coping langs en rett kant (bare visuell; brettet kjenner rampen)
  function copingLine(a, b, r = 0.03) {
    const d = b.clone().sub(a), len = d.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), M.coping);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    m.castShadow = true;
    scene.add(m);
    return m;
  }

  // --- Bakke ---
  const groundSize = 70, half = groundSize / 2;
  const gGeo = new THREE.PlaneGeometry(groundSize, groundSize);
  gGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(gGeo, M.ground);
  M.ground.map.repeat.set(1, 1);
  ground.geometry = worldUV(gGeo, ground.matrixWorld, false);
  // Store støpte plater med sagkutt hver 5. meter
  const uv = ground.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / (5 * TEX_SCALE), uv.getY(i) / (5 * TEX_SCALE));
  ground.receiveShadow = true;
  scene.add(ground);
  park.colliders.push(world.createCollider(
    RAPIER.ColliderDesc.cuboid(half, 0.5, half).setTranslation(0, -0.5, 0).setFriction(0.8)));

  // Gress og skyline utenfor (bare visuelt)
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), M.grass);
  grass.rotation.x = -Math.PI / 2; grass.position.y = -0.02;
  M.grass.map.repeat.set(360, 360);
  grass.receiveShadow = true;
  scene.add(grass);

  // --- Mur + svart metallgjerde rundt parken, fortau utenfor ---
  const wallH = 1.0;
  for (const [x, z, sx, sz] of [[0, -half, groundSize, 0.4], [0, half, groundSize, 0.4], [-half, 0, 0.4, groundSize], [half, 0, 0.4, groundSize]]) {
    box({ x, y: wallH / 2, z }, { x: sx, y: wallH, z: sz }, M.wall);
  }
  {
    const ft = fenceTexture(); ft.repeat.set(groundSize / 0.6, 1);
    const fm = new THREE.MeshStandardMaterial({ map: ft, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6 });
    for (const [x, z, ry] of [[0, -half, 0], [0, half, 0], [-half, 0, Math.PI / 2], [half, 0, Math.PI / 2]]) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(groundSize, 1.5), fm);
      f.position.set(x, wallH + 0.75, z); f.rotation.y = ry; f.castShadow = true; scene.add(f);
    }
    // Fortau (brostein) rundt utsiden
    const pv = paverTexture(); pv.repeat.set(40, 40);
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(groundSize + 12, groundSize + 12), new THREE.MeshStandardMaterial({ map: pv, roughness: 0.95 }));
    walk.rotation.x = -Math.PI / 2; walk.position.y = -0.01; walk.receiveShadow = true; scene.add(walk);
  }
  // Veggmalerier (graffiti) på innsiden av murene
  const murals = [];
  const mural = (text, seed, w, h, pos, ry) => {
    const t = muralTexture(text, seed);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(pos.x, pos.y, pos.z); m.rotation.y = ry; m.receiveShadow = true;
    scene.add(m); murals.push(m);
  };
  const words = ['SKATE', 'FLOW', 'PHYSICS', 'GRIND', 'RIDE', 'OLLIE', 'POP', 'SEND', 'CARVE', 'LOCAL'];
  let wi = 0;
  for (const x of [-20, -8, 8, 20]) { mural(words[wi % 10], wi++, 9, 0.95, { x, y: 0.5, z: -half + 0.21 }, 0); mural(words[wi % 10], wi++, 9, 0.95, { x, y: 0.5, z: half - 0.21 }, Math.PI); }
  for (const z of [-20, 20]) { mural(words[wi % 10], wi++, 9, 0.95, { x: -half + 0.21, y: 0.5, z }, Math.PI / 2); mural(words[wi % 10], wi++, 9, 0.95, { x: half - 0.21, y: 0.5, z }, -Math.PI / 2); }

  // =====================================================================================
  // LAYOUT. Alt er dimensjonert for farten du får ved å dytte (~6,5 m/s ≈ 2,1 m høyde).
  //  Midten (z −8..7):  flow-linje mellom to quarter pipes (1,9 m) – frem og tilbake, også fakie.
  //  Nord (z < −8):     street – lang ledge, manual pad, funbox, trapp med rekkverk, bank langs muren.
  //  Sør  (z > 7):      transition – flat rail, kicker til boks, mini ramp, spine, bowl.
  // =====================================================================================
  M.paint = M.paint ?? new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.6 });
  M.paintBlue = M.paintBlue ?? new THREE.MeshStandardMaterial({ color: 0x2f7fd8, roughness: 0.6 });

  // Konkav overgang med radius R opp til høyde H (H ≤ R: stopper før loddrett), så platå (deck).
  const qp = (R, H, deck) => {
    const top = Math.acos(Math.max(-1, 1 - Math.min(H, R) / R)); // vinkel der høyden H nås
    const pts = [];
    const N = 22;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * top;
      pts.push([-R * Math.sin(a), R - R * Math.cos(a)]);
    }
    const lipX = -R * Math.sin(top);
    if (H > R) pts.push([-R, H]);
    const backX = (H > R ? -R : lipX) - deck;
    pts.push([backX, H], [backX, 0]);
    return { pts, lip: H > R ? R : -lipX };
  };
  // Quarter pipe som stiger mot +X (dir=1) eller −X (dir=−1) fra x0, bredde langs z
  function quarter(x0, z0, width, R, H, deck, dir) {
    const q = qp(R, H, deck);
    const pm = profile(q.pts, width, { x: x0, y: 0, z: z0 }, dir > 0 ? Math.PI : 0);
    const lx = x0 + dir * q.lip;
    const cm = copingLine(new THREE.Vector3(lx, H, z0 - width / 2), new THREE.Vector3(lx, H, z0 + width / 2));
    kit('quarter', { x0, z0, width, R, H, deck, dir, lipX: lx }, [pm, cm]);
    return { lipX: lx, H };
  }
  // Grindbar kant (ledge-kant) med malt/metall-list
  function ledgeEdge(a, b, inward, mat = M.ledgeEdge) {
    const d = b.clone().sub(a), len = d.length();
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.018, 0.018), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.rotation.y = -Math.atan2(d.z, d.x);
    scene.add(m);
    ledgeEdge.last = m;
    park.grindables.push({ kind: 'ledge', radius: 0, a: a.clone(), b: b.clone(), inward: inward.clone() });
  }
  // Boks (ledge/pad/funbox-topp) med grindbare langsider
  function grindBox(cx, cz, lenX, widZ, h, mat = M.concrete, edgeMat = M.ledgeEdge, edges = [true, true]) {
    const bm = addMesh(new THREE.BoxGeometry(lenX, h, widZ), mat, { x: cx, y: h / 2, z: cz });
    const em = [];
    park.colliders.push(world.createCollider(slick(
      RAPIER.ColliderDesc.cuboid(lenX / 2, h / 2, widZ / 2).setTranslation(cx, h / 2, cz))));
    [-1, 1].forEach((sgn, i) => {
      if (!edges[i]) return;
      const z = cz + sgn * widZ / 2;
      ledgeEdge(new THREE.Vector3(cx - lenX / 2, h, z), new THREE.Vector3(cx + lenX / 2, h, z), new THREE.Vector3(0, 0, -sgn), edgeMat);
      em.push(ledgeEdge.last);
    });
    const edge = edgeMat === M.paint ? 'paint' : edgeMat === M.paintBlue ? 'paintBlue' : 'steel';
    kit('box', { cx, cz, lenX, widZ, h, edges, edge, top: mat === M.ramp ? 'ramp' : 'concrete' }, [bm, ...em]);
  }

  // --- Midten: flow-linje mellom to quarter pipes ---
  // 2,0 m radius + 0,3 m vert (2,3 m): dyttefarten (~6,6 m/s ≈ 2,2 m) bærer deg opp i vert-delen og trygt ned igjen
  const qpE = quarter(26, 0, 20, 2.0, 2.3, 34.6 - 28, 1);
  const qpW = quarter(-26, 0, 20, 2.0, 2.3, 34.6 - 28, -1);

  // --- Nord: street ---
  // Lang ledge (14 m) med gul malt kant mot midten
  grindBox(0, -9, 14, 0.5, 0.36, M.concrete, M.paint);
  // Manual pad (lav, bred)
  grindBox(-19, -10.2, 6, 1.6, 0.16, M.concrete, M.paintBlue);
  // Funbox: rampe opp – flat topp med grindbare kanter – rampe ned
  {
    const h = 0.38, top = 5, wid = 2.4, cx = 16, cz = -12, rl = 1.8;
    grindBox(cx, cz, top, wid, h, M.ramp, M.ledgeEdge);
    // profile: rotY=π stiger mot +X fra pos.x, rotY=0 stiger mot −X fra pos.x
    kitProfile(profile([[0, 0], [-rl, h], [-rl, 0]], wid, { x: cx - top / 2 - rl, y: 0, z: cz }, Math.PI), { plate: true }); // opp fra vest
    kitProfile(profile([[0, 0], [-rl, h], [-rl, 0]], wid, { x: cx + top / 2 + rl, y: 0, z: cz }, 0), { plate: true });       // ned mot øst
  }
  // Trapp: plattform (0,8 m) som går ned mot midten (+z), rekkverk, rampe opp fra vest og nord
  const stairs = { x0: 0, x1: 8, zTop: -22, stepH: 0.16, stepD: 0.35, steps: 5 };
  {
    const { x0, x1, zTop, stepH, stepD, steps } = stairs;
    const topH = stepH * steps, w = x1 - x0, cx = (x0 + x1) / 2;
    const sm = [box({ x: cx, y: topH / 2, z: zTop - 2 }, { x: w, y: topH, z: 4 })];
    for (let i = 0; i < steps - 1; i++) {
      const h = topH - stepH * (i + 1);
      sm.push(box({ x: cx, y: h / 2, z: zTop + stepD * (i + 0.5) }, { x: w, y: h, z: stepD }));
    }
    kit('stairs', { ...stairs }, sm);
    // Opp på plattformen: bank fra vest (langs x) og fra nord
    kitProfile(profile([[0, 0], [-3, topH], [-3, 0]], 4, { x: x0 - 3, y: 0, z: zTop - 2 }, Math.PI), { plate: true });       // stiger mot +X
    kitProfile(profile([[0, 0], [-3, topH], [-3, 0]], w, { x: cx, y: 0, z: zTop - 7 }, Math.PI / 2), { plate: true });      // stiger mot +z
    // Rekkverk på østsiden, ned trappa
    const rx = x1 + 0.35;
    const a = new THREE.Vector3(rx, topH + 0.38, zTop - 0.4), b = new THREE.Vector3(rx, 0.42, zTop + stepD * steps + 0.35);
    const d = b.clone().sub(a), len = d.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, len, 10), M.rail);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    m.castShadow = true; scene.add(m);
    park.colliders.push(world.createCollider(slick(RAPIER.ColliderDesc.cylinder(len / 2, 0.022)
      .setTranslation(m.position.x, m.position.y, m.position.z).setRotation(m.quaternion))));
    const posts = [0.06, 0.94].map((t) => {
      const p = a.clone().lerp(b, t);
      return addMesh(new THREE.BoxGeometry(0.04, p.y, 0.04), M.darkMetal, { x: p.x, y: p.y / 2, z: p.z }, 0, false);
    });
    park.grindables.push({ kind: 'rail', radius: 0.022, a, b });
    kit('rail', { a: a.toArray(), b: b.toArray(), r: 0.022, posts: [0.06, 0.94], shape: 'round' }, [m, ...posts]);
  }
  // Bank langs nordmuren (carve)
  {
    const bm = profile([[0, 0], [-3.5, 1.4], [-4.0, 1.4], [-4.0, 0]], 16, { x: -20, y: 0, z: -30.6 }, -Math.PI / 2);
    const cm = copingLine(new THREE.Vector3(-28, 1.4, -34.1), new THREE.Vector3(-12, 1.4, -34.1), 0.02);
    kit('profile', { ...bm.userData.profile, plate: true, coping: [[-28, 1.4, -34.1], [-12, 1.4, -34.1], 0.02] }, [bm, cm]);
  }

  // --- Sør: transition ---
  // Flat rail (8 m)
  const rail = { a: new THREE.Vector3(-8, 0.32, 9), b: new THREE.Vector3(0, 0.32, 9) };
  {
    const len = rail.b.x - rail.a.x, cx = (rail.a.x + rail.b.x) / 2;
    const rm = addMesh(new THREE.CylinderGeometry(0.025, 0.025, len, 12), M.rail, { x: cx, y: 0.32, z: 9 }, 0, false);
    rm.rotation.z = Math.PI / 2;
    park.colliders.push(world.createCollider(slick(
      RAPIER.ColliderDesc.cylinder(len / 2, 0.025).setTranslation(cx, 0.32, 9)
        .setRotation({ x: 0, y: 0, z: Math.sin(Math.PI / 4), w: Math.cos(Math.PI / 4) }))));
    const posts = [-len / 2 + 0.4, 0, len / 2 - 0.4].map((dx) => addMesh(new THREE.BoxGeometry(0.05, 0.32, 0.05), M.rail, { x: cx + dx, y: 0.16, z: 9 }, 0, false));
    park.grindables.push({ kind: 'rail', radius: 0.025, a: rail.a, b: rail.b });
    kit('rail', { a: rail.a.toArray(), b: rail.b.toArray(), r: 0.025, posts: [0.4 / len, 0.5, 1 - 0.4 / len], shape: 'round' }, [rm, ...posts]);
  }
  // Kicker -> boks (hopp opp på boksen, eller grind kanten)
  // Buet kicker (radius 6 m, slutter på 24° i 0,52 m høyde) – ingen knekk i starten, så den kaster deg opp
  {
    const R = 6, end = THREE.MathUtils.degToRad(24), pts = [];
    for (let i = 0; i <= 12; i++) { const a = (i / 12) * end; pts.push([-R * Math.sin(a), R - R * Math.cos(a)]); }
    const L = R * Math.sin(end);
    pts.push([-L, 0]);
    kitProfile(profile(pts, 1.6, { x: 11.6 - L, y: 0, z: 8 }, Math.PI), { plate: true, lipPlate: true });   // leppe ved x = 11,6
  }
  grindBox(14.8, 8, 4, 1.6, 0.3, M.concrete, M.paint);   // boks 0,3 m, 1,2 m gap fra kickeren
  // Mini ramp: to vegger (1,4 m) mot hverandre, 6 m flatbunn, åpen i begge ender (kjør inn fra siden)
  quarter(12, 20, 8, 1.7, 1.4, 1.2, -1);
  quarter(18, 20, 8, 1.7, 1.4, 1.2, 1);
  // Roller: myk kul uten knekker (cosinus-form, 0,9 m høy, 6 m lang, maks 25° helning) – gir litt luft i fart
  {
    const H = 0.9, half = 3, pts = [];
    for (let i = 0; i <= 24; i++) { const x = half - (i / 24) * 2 * half; pts.push([x, H * (1 + Math.cos(Math.PI * x / half)) / 2]); }
    kitProfile(profile(pts, 6, { x: -12, y: 0, z: 19 }, 0), { plate: true });
  }
  // Bowl i sørvest, åpning mot øst
  buildBowl({ x: -25, z: 26 });

  // --- Fyll: pyramide (NV), flat bar + curb (NØ), wedge-bank i hjørnet (SØ) ---
  {
    // Pyramide: avkortet firkant – flat topp 3×3 m (0,6 m), banker på alle fire sider
    const cx = -20, cz = -21, top = 3, h = 0.6, bl = 2.4;
    const geo = new THREE.CylinderGeometry(top / Math.SQRT2, (top + 2 * bl) / Math.SQRT2, h, 4, 1);
    geo.rotateY(Math.PI / 4);
    geo.translate(0, h / 2, 0);
    const pm = addMesh(geo, M.ramp, { x: cx, y: -0.002, z: cz });
    trimeshFrom([[geo, pm.matrixWorld]]);
    kit('pyramid', { cx, cz, top, h, bl }, [pm]);
  }
  {
    // Flat bar (lav firkant-rail) og en lang malt curb
    const a = new THREE.Vector3(17, 0.3, -21), b = new THREE.Vector3(26, 0.3, -21);
    const bar = addMesh(new THREE.BoxGeometry(b.x - a.x, 0.05, 0.05), M.darkMetal, { x: (a.x + b.x) / 2, y: 0.3, z: -21 }, 0, false);
    park.colliders.push(world.createCollider(slick(RAPIER.ColliderDesc.cuboid((b.x - a.x) / 2, 0.025, 0.025).setTranslation(bar.position.x, 0.3, -21))));
    const posts = [a.x + 0.4, (a.x + b.x) / 2, b.x - 0.4].map((x) => addMesh(new THREE.BoxGeometry(0.05, 0.3, 0.05), M.darkMetal, { x, y: 0.15, z: -21 }, 0, false));
    park.grindables.push({ kind: 'rail', radius: 0.025, a, b });
    kit('rail', { a: a.toArray(), b: b.toArray(), r: 0.025, posts: [0.4 / 9, 0.5, 1 - 0.4 / 9], shape: 'square' }, [bar, ...posts]);
    grindBox(22, -27, 10, 0.35, 0.24, M.concrete, M.paintBlue);
  }
  // Wedge-bank i sørøst-hjørnet (1,6 m) – carve opp mot hjørnet
  kitProfile(profile([[0, 0], [-3.4, 1.6], [-4.4, 1.6], [-4.4, 0]], 9, { x: 26.5, y: 0, z: 26.5 }, 3 * Math.PI / 4), { plate: true });

  park.spots = {
    spawn: { x: 0, z: 0, yaw: 0 },
    lane: { x: -23, z: 0, yaw: 0 },              // 48 m rett frem uten hindringer (+X)
    qpApproach: { x: 18, z: 0, yaw: 0 },         // kjør +X inn i østre quarter pipe (starter x=26)
    qpLipX: qpE.lipX,
    wallRun: { x: 30, z: 26, yaw: 0 },           // rett i østmuren
    ledgeFace: { x: 2, z: -4, yaw: Math.PI / 2 },// rett i ledgen fra sør
    rail: { a: rail.a, b: rail.b },
    ledgeEdge: { a: new THREE.Vector3(-7, 0.36, -8.75), b: new THREE.Vector3(7, 0.36, -8.75) },
    bowl: { x: -25, z: 26 },
  };

  function buildBowl(c) {
    const rb = 2.6, R = 1.6, H = 1.5, deck = 0.8, N = 22;
    const top = Math.acos(1 - H / R);
    const pts = [];
    for (let i = 0; i <= N; i++) { const a = (i / N) * top; pts.push(new THREE.Vector2(rb + R * Math.sin(a), R - R * Math.cos(a))); }
    const lipR = rb + R * Math.sin(top);
    // Platå rundt, så en skrå gressvoll ned til bakken (bowlen ser innfelt ut; vollen kan kjøres som bank)
    pts.push(new THREE.Vector2(lipR + deck, H), new THREE.Vector2(lipR + deck + 3.2, 0));
    const bermPts = [pts[pts.length - 1], pts[pts.length - 2]];   // nedenfra og opp: normalene peker ut/opp
    const concretePts = pts.slice(0, pts.length - 1);
    // Åpning sentrert mot +X (LatheGeometry: x = sin(φ)·r, z = cos(φ)·r)
    const gap = 0.55, phiStart = Math.PI / 2 + gap, phiLen = 2 * Math.PI - 2 * gap;
    // Kidney-form: bunnen strekkes ulikt i ulike retninger (overgangen beholder sin form)
    const k = (phi) => 1 + 0.24 * Math.cos(2 * phi) + 0.12 * Math.sin(phi + 0.9);
    const warp = (g) => {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
        if (r < 1e-6) continue;
        const phi = Math.atan2(x, z), nr = r + rb * (k(phi) - 1);
        p.setXYZ(i, (x / r) * nr, p.getY(i), (z / r) * nr);
      }
      g.computeVertexNormals();
      return g;
    };
    const lathe = warp(new THREE.LatheGeometry(concretePts, 96, phiStart, phiLen));
    const m = addMesh(lathe, M.ramp, { x: c.x, y: -0.002, z: c.z }, 0);
    const berm = warp(new THREE.LatheGeometry(bermPts, 96, phiStart, phiLen));
    const bm = addMesh(berm, M.turf, { x: c.x, y: -0.002, z: c.z }, 0);
    { // gress-teksturen: ca. 1 flis per meter
      const uv = bm.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 2);
    }
    const caps = [phiStart, phiStart + phiLen].map((phi) => {
      const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map((p) => p.clone())));
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const r = p.getX(i), y = p.getY(i); p.setXYZ(i, Math.sin(phi) * r, y, Math.cos(phi) * r); }
      return addMesh(warp(g), M.ramp, { x: c.x, y: -0.002, z: c.z }, 0);
    });
    trimeshFrom([[lathe, m.matrixWorld], [berm, bm.matrixWorld], ...caps.map((cm) => [cm.geometry, new THREE.Matrix4().makeTranslation(c.x, -0.002, c.z)])]);
    const cp = [];
    for (let i = 0; i <= 96; i++) {
      const phi = phiStart + (i / 96) * phiLen, r = lipR + rb * (k(phi) - 1);
      cp.push(new THREE.Vector3(c.x + Math.sin(phi) * r, H, c.z + Math.cos(phi) * r));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cp), 192, 0.03, 8), M.coping);
    tube.castShadow = true; scene.add(tube);
    park.bowl = { center: c, rb, R, H };
  }

  // --- Graffiti på rampesider (dekk-sidene på quarter pipes og mini ramp) ---
  for (const sgn of [-1, 1]) for (const zs of [-1, 1]) mural(words[wi % 10], wi++, 6.4, 2.2, { x: sgn * 31.3, y: 1.13, z: zs * 10.02 }, zs > 0 ? 0 : Math.PI);
  mural('MINI', wi++, 7.6, 1.3, { x: 9.08, y: 0.68, z: 20 }, -Math.PI / 2);
  mural('RAMP', wi++, 7.6, 1.3, { x: 20.92, y: 0.68, z: 20 }, Math.PI / 2);

  // --- Plantekasser med trær (grindbare kanter) ---
  const planter = (cx, cz) => {
    grindBox(cx, cz, 3, 3, 0.45, M.concrete, M.ledgeEdge);
    const soil = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.02, 2.7), new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 1 }));
    soil.position.set(cx, 0.455, cz); scene.add(soil);
    park.innerTrees.push([cx, cz, 0.85]);
  };
  park.innerTrees = [];
  planter(-8, -16);
  planter(23.5, 16);

  // --- Stort skilt ---
  {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.5), new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.6 }));
    const g = new THREE.Group();
    sign.position.y = 4.6; g.add(sign);
    const back = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.7, 0.12), M.darkMetal); back.position.set(0, 4.6, -0.07); g.add(back);
    for (const dx of [-3, 3]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.9, 0.22), M.darkMetal); post.position.set(dx, 1.45, -0.1); g.add(post); }
    g.position.set(-31, 0, -15); g.rotation.y = Math.PI / 2 - 0.55;
    g.traverse((o) => { o.castShadow = true; }); scene.add(g);
  }

  // --- Skyggetak på østre platå + rekkverk bak platåene ---
  {
    const g = new THREE.Group(), H0 = 2.3;
    for (const [dx, dz] of [[-2, -2.6], [2, -2.6], [-2, 2.6], [2, 2.6]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.8, 8), M.darkMetal); p.position.set(dx, H0 + 1.4, dz); g.add(p);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.12, 6.6), new THREE.MeshStandardMaterial({ color: 0x3b3a36, roughness: 0.8 }));
    roof.position.set(0, H0 + 2.85, 0); roof.rotation.z = 0.08; g.add(roof);
    g.position.set(31.6, 0, 5.5); g.traverse((o) => { o.castShadow = true; }); scene.add(g);
    park.props.push({ name: 'pavilion', x: 31.4, y: H0, z: 5.5, ry: 0, stand: g });
    const railM = (x0, x1, z, y) => {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, x1 - x0, 8), M.rail); r.rotation.z = Math.PI / 2; r.position.set((x0 + x1) / 2, y + 1, z); scene.add(r);
      for (let x = x0; x <= x1 + 1e-6; x += (x1 - x0) / 4) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 6), M.rail); p.position.set(x, y + 0.5, z); scene.add(p); }
    };
    // mini ramp-platåene: rekkverk langs bakkanten
    for (const [x, z0, z1] of [[9.3, 16, 24], [20.7, 16, 24]]) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, z1 - z0, 8), M.rail); r.rotation.x = Math.PI / 2; r.position.set(x, 2.4, (z0 + z1) / 2); scene.add(r);
      for (let z = z0; z <= z1; z += 2) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 6), M.rail); p.position.set(x, 1.9, z); scene.add(p); }
    }
    railM(13.5, 22, -34.3, 0);
  }

  // --- Bremsespor og hjulmerker på betongen ---
  {
    const sk = new THREE.MeshBasicMaterial({ color: 0x1a1612, transparent: true, opacity: 0.12, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
    let sd = 5;
    const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.06 + rnd() * 0.05, 1 + rnd() * 3), sk);
      m.rotation.x = -Math.PI / 2; m.rotation.z = (rnd() - 0.5) * 0.8 + (rnd() < 0.6 ? Math.PI / 2 : 0);
      m.position.set((rnd() - 0.5) * 56, 0.003, (rnd() - 0.5) * 16);
      scene.add(m);
    }
  }

  // --- Møbler: enkle bokser som kolliderer, vist som ekte modeller når props.glb er lastet (applyProps) ---
  // size = hele modellen (x, y, z). Kollisjonen er delt i flere bokser der formen krever det.
  const furniture = {
    bench: [[1.52, 0.46, 0.5, 0, 0, 0.02], [1.4, 0.4, 0.08, 0, 0.46, -0.25]],
    picnic_table: [[0.78, 0.75, 1.84, 0, 0, 0], [1.4, 0.45, 1.84, 0, 0, 0]],
    trash_bin: [[0.5, 0.6, 0.5, 0, 0, 0]],
    planter: [[0.74, 0.46, 0.74, 0, 0, 0]],
    bike_rack: [[0.3, 0.8, 1.4, 0, 0, 0]],
  };
  const put = (name, x, z, ry = 0) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = ry; g.updateMatrixWorld();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0));
    for (const [sx, sy, sz, ox, oy, oz] of furniture[name]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), name === 'bench' || name === 'picnic_table' ? M.wood : M.darkMetal);
      m.position.set(ox, oy + sy / 2, oz); m.castShadow = true; g.add(m);
      const c = m.position.clone().applyMatrix4(g.matrixWorld);
      park.colliders.push(world.createCollider(RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setTranslation(c.x, c.y, c.z).setRotation(q).setFriction(0.6)));
    }
    scene.add(g);
    park.props.push({ name, x, y: 0, z, ry, stand: g });
  };
  // Tre sitteplasser langs kanten av parken, ryggen mot muren
  put('bench', -4, 32.4, Math.PI); put('trash_bin', -5.5, 32.5); put('planter', -2.4, 32.5); put('picnic_table', 3.5, 31.8, Math.PI / 2);
  put('bench', 22, -32.4); put('trash_bin', 23.5, -32.5); put('planter', 20.4, -32.5);
  put('bench', 32.4, -20, -Math.PI / 2); put('trash_bin', 32.5, -18.5); put('planter', 32.5, -21.6); put('picnic_table', 31.8, -26); put('bike_rack', 32, -14, Math.PI / 2);

  // --- Flomlys (bare visuelt) ---
  for (const [x, z] of [[-33.5, -33.5], [33.5, -33.5], [-33.5, 33.5], [33.5, 33.5], [0, 34.2], [0, -34.2]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 9, 8), M.darkMetal);
    pole.position.set(x, 4.5, z); pole.castShadow = true; scene.add(pole);
    park.props.push({ name: 'floodlight', slim: 0.62, x, y: 0, z, ry: Math.atan2(-x, -z), stand: pole });
  }
  // Busker i plantekassene og utenfor gjerdet
  for (const [cx, cz] of [[-8, -16], [23.5, 16]]) for (const [dx, dz, k] of [[-0.9, -0.85, 0.6], [0.95, -0.7, 0.45], [0.8, 0.95, 0.65], [-0.85, 0.9, 0.42]])
    park.props.push({ name: 'bush', x: cx + dx, y: 0.4, z: cz + dz, ry: dx * 9, scale: k });

  // --- Løvtrær (instanser) ---
  const trees = [...park.innerTrees];
  let ts = 11; const tr = () => ((ts = (ts * 48271) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const a = tr() * Math.PI * 2, r = 41 + tr() * 16;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 38.5 && Math.abs(z) < 38.5) continue;
    trees.push([x, z, 0.9 + tr() * 0.7]);
  }
  const crown = mergeGeometries([
    new THREE.IcosahedronGeometry(1.5, 1).translate(0, 0, 0),
    new THREE.IcosahedronGeometry(1.15, 1).translate(0.9, -0.3, 0.4),
    new THREE.IcosahedronGeometry(1.1, 1).translate(-0.8, -0.2, -0.5),
    new THREE.IcosahedronGeometry(1.0, 1).translate(0.1, 0.8, -0.3),
  ]);
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.22, 2.6, 6);
  const trunks = new THREE.InstancedMesh(trunkGeo, M.trunk, trees.length);
  const leaves = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }), trees.length);
  const mtx = new THREE.Matrix4(), col = new THREE.Color();
  trees.forEach(([x, z, s], i) => {
    trunks.setMatrixAt(i, mtx.compose(new THREE.Vector3(x, 1.3 * s + (i < park.innerTrees.length ? 0.45 : 0), z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)));
    leaves.setMatrixAt(i, mtx.compose(new THREE.Vector3(x, 3.4 * s + (i < park.innerTrees.length ? 0.45 : 0), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i * 1.7, 0)), new THREE.Vector3(s, s * 0.95, s)));
    leaves.setColorAt(i, col.setHSL(0.22 + tr() * 0.07, 0.42 + tr() * 0.2, 0.26 + tr() * 0.1));
  });
  trunks.castShadow = leaves.castShadow = true;
  scene.add(trunks, leaves);
  trees.forEach(([x, z, s], i) => {
    const inner = i < park.innerTrees.length;
    const name = inner || i % 3 ? 'oak_tree' : 'maple_tree';
    park.props.push({ name: inner ? name : name + '_far', x, y: inner ? 0.44 : -0.02, z, ry: i * 2.4, scale: s * (inner ? 0.62 : 0.72), stand: i ? null : [trunks, leaves] });
    if (!inner && i % 2) park.props.push({ name: 'bush', x: x + 2.2, y: -0.05, z: z + 1.4, ry: i, scale: 0.8 + (i % 5) * 0.14 });
  });

  // --- Skyline (fasader med vinduer) og fjell i det fjerne ---
  const bGeo = new THREE.BoxGeometry(1, 1, 1);
  [['#9aa6b8', 21], ['#b8b0a2', 22], ['#7f8ea3', 23]].forEach(([base, seed], k) => {
    const tex = windowTexture(seed, base); tex.repeat.set(3, 10);
    // Langt unna og blåtonet (luftperspektiv) – uten tåke så de synes
    const n = 10, blds = new THREE.InstancedMesh(bGeo, new THREE.MeshBasicMaterial({ map: tex, color: 0xb9c6d8, fog: false }), n);
    for (let i = 0; i < n; i++) {
      const a = 0.35 + ((i * 3 + k) / (n * 3)) * 0.9, r = 470 + ((i * 37 + k * 11) % 90);
      const h = 30 + ((i * 53 + k * 29) % 60) * (i % 4 === 0 ? 1.5 : 1), w = 14 + ((i * 17 + k * 5) % 14);
      blds.setMatrixAt(i, mtx.compose(new THREE.Vector3(Math.cos(a) * r, h / 2, -Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(w, h, w)));
    }
    scene.add(blds);
  });
  const mtn = new THREE.MeshBasicMaterial({ color: 0xa3afc0, fog: false });
  const mtn2 = new THREE.MeshBasicMaterial({ color: 0xb6c0cf, fog: false });
  for (let i = 0; i < 7; i++) {
    const far = i % 2 === 0;
    const m = new THREE.Mesh(new THREE.ConeGeometry(170 + (i % 3) * 50, 38 + (i % 4) * 14, 5), far ? mtn2 : mtn);
    const a = Math.PI * (0.85 + i * 0.1);
    const r = far ? 560 : 480;
    m.position.set(Math.cos(a) * r, 8, -Math.sin(a) * r);
    m.rotation.y = i;
    scene.add(m);
  }

  return park;
}

// ---------------------------------------------------------------------------------------
// Ekte 3D-modeller (laget i Blender av tools/blender/build_kit.py ut fra park.kit).
// Hver node i glb-filen heter det samme som et kit-element. Når den finnes, skjules
// den kodegenererte formen og modellen vises i stedet. Kollisjonen er uendret.
export function applyKit(scene, park, gltf) {
  const M = makeMaterials();
  const byName = {};
  gltf.scene.traverse((o) => { if (o.name) byName[o.name] = o; });
  const mats = {
    concrete: M.concrete, ramp: M.ramp, rampSide: M.concrete, coping: M.coping, steel: M.ledgeEdge,
    rail: M.rail, darkMetal: M.darkMetal, paint: M.paint, paintBlue: M.paintBlue, plate: M.plate,
  };
  let used = 0;
  for (const item of park.kit) {
    const node = byName[item.id];
    if (!node) continue;
    for (const m of item.meshes) m.visible = false;
    node.updateMatrixWorld(true);
    node.traverse((o) => {
      if (!o.isMesh) return;
      const name = (o.material?.name || 'concrete').replace(/\.\d+$/, '');
      const textured = ['concrete', 'ramp', 'rampSide'].includes(name);
      if (textured) {
        o.geometry = kitUV(o.geometry, o.matrixWorld);
        o.material = mats[name].clone();
        o.material.vertexColors = !!o.geometry.attributes.color;
      } else {
        o.material = mats[name] || M.darkMetal;
      }
      o.castShadow = o.receiveShadow = true;
    });
    scene.add(node);
    used++;
  }
  return used;
}

// Trær, møbler og lys fra props.glb (tools/blender/pack_props.py). Like modeller tegnes samlet (instanser),
// så hele parken koster ett tegnekall per modelltype. Boksene de erstatter, skjules.
export function applyProps(scene, park, gltf) {
  const byName = {};
  gltf.scene.traverse((o) => { if (o.isMesh) byName[o.name] = o; });
  const groups = Map.groupBy ? Map.groupBy(park.props, (p) => p.name) : park.props.reduce((m, p) => m.set(p.name, [...(m.get(p.name) ?? []), p]), new Map());
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  let used = 0;
  for (const [name, list] of groups) {
    const src = byName[name];
    if (!src) { console.warn('mangler modell:', name); continue; }
    const im = new THREE.InstancedMesh(src.geometry, src.material, list.length);
    const green = /tree|bush/.test(name);
    // Løv slipper lys gjennom: litt egenlys, ellers blir skyggesiden nesten svart
    if (green) Object.assign(src.material, { emissive: new THREE.Color(0xffffff), emissiveMap: src.material.map, emissiveIntensity: 0.3 });
    list.forEach((p, i) => {
      const k = p.scale ?? 1;
      im.setMatrixAt(i, mtx.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(Y, p.ry), new THREE.Vector3(k * (p.slim ?? 1), k, k * (p.slim ?? 1))));
      if (green) im.setColorAt(i, col.setScalar(1.05 + ((i * 37) % 10) * 0.03));   // litt ulik lyshet
      for (const s of [p.stand].flat()) if (s) s.visible = false;
    });
    im.castShadow = im.receiveShadow = true;
    im.computeBoundingSphere();
    im.name = 'prop_' + name;
    scene.add(im);
    used += list.length;
  }
  return used;
}

// Som worldUV, men beholder modellens (myke) normaler og den bakte skyggen (COLOR_0)
function kitUV(geo, matrix) {
  const g = geo;
  const p = g.attributes.position, n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  const v = new THREE.Vector3(), nm = new THREE.Vector3();
  const nMat = new THREE.Matrix3().getNormalMatrix(matrix);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(matrix);
    nm.fromBufferAttribute(n, i).applyMatrix3(nMat);
    const ax = Math.abs(nm.x), ay = Math.abs(nm.y), az = Math.abs(nm.z);
    const [a, b] = ay >= ax && ay >= az ? [v.x, v.z] : ax >= az ? [v.z, v.y] : [v.x, v.y];
    uv[i * 2] = a * TEX_SCALE; uv[i * 2 + 1] = b * TEX_SCALE;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const c = g.attributes.color;
  if (c && c.itemSize === 4) { // RGBA → RGB (three bruker de tre første)
    const rgb = new Float32Array(c.count * 3);
    for (let i = 0; i < c.count; i++) { rgb[i * 3] = c.getX(i); rgb[i * 3 + 1] = c.getY(i); rgb[i * 3 + 2] = c.getZ(i); }
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  }
  return g;
}
