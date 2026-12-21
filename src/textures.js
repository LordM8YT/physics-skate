// Prosedyrelle teksturer (laget i koden – ingen bildefiler å laste ned).
import * as THREE from 'three';

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// Betong: lys flekkete overflate, valgfrie fuger (seams) og noen mørke flekker
export function concreteTexture({ base = [150, 150, 146], seam = 0, size = 256, seed = 1, stains = 6, soft = false } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = rng(seed);
  const img = g.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const n = (r() - 0.5) * (soft ? 14 : 22) + (r() < 0.02 ? (soft ? -12 : -25) : 0);
    img.data[i * 4] = base[0] + n; img.data[i * 4 + 1] = base[1] + n; img.data[i * 4 + 2] = base[2] + n * 0.95;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // Myke flekker (vær, olje, gummi)
  for (let i = 0; i < stains; i++) {
    const x = r() * size, y = r() * size, rad = 10 + r() * 40;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, `rgba(40,38,35,${(soft ? 0.03 : 0.08) + r() * (soft ? 0.04 : 0.1)})`);
    grd.addColorStop(1, 'rgba(40,38,35,0)');
    g.fillStyle = grd; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  if (seam) {
    g.strokeStyle = 'rgba(55,55,52,0.85)'; g.lineWidth = seam;
    g.beginPath(); g.moveTo(0, 0.5); g.lineTo(size, 0.5); g.moveTo(0.5, 0); g.lineTo(0.5, size); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Gress utenfor parken
export function grassTexture() {
  const size = 128, c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d'), r = rng(7);
  g.fillStyle = '#4f6b3a'; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = `rgba(${60 + r() * 50},${90 + r() * 60},${40 + r() * 30},0.6)`;
    g.fillRect(r() * size, r() * size, 1, 2 + r() * 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Enkel "graffiti"/tagg på vegger: fargeflater og egen tekst
export function wallArtTexture(text, colors, seed = 3) {
  const w = 512, h = 128, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d'), r = rng(seed);
  for (let i = 0; i < 9; i++) {
    g.fillStyle = colors[i % colors.length] + 'cc';
    g.beginPath();
    g.ellipse(r() * w, h * (0.3 + r() * 0.4), 30 + r() * 70, 18 + r() * 26, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.font = 'bold 64px Impact, "Arial Black", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 8; g.strokeStyle = '#111'; g.strokeText(text, w / 2, h / 2);
  g.fillStyle = '#fff'; g.fillText(text, w / 2, h / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Himmel: loddrett gradient (blir bakgrunn)
export function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 2; c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#3f6fb4');
  grd.addColorStop(0.45, '#8fb6dd');
  grd.addColorStop(0.62, '#f2c79a');
  grd.addColorStop(0.7, '#f6b27a');
  grd.addColorStop(1, '#d9a07a');
  g.fillStyle = grd; g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

// ---------- Visuell pakke 2 (referansebilder: varm ettermiddag, graffiti, svart stål) ----------

// Himmel med skyer (equirect: øvre halvdel er himmel)
export function skyCloudTexture() {
  const w = 1024, h = 512, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d'), r = rng(21);
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, '#2f6fc4'); grd.addColorStop(0.32, '#5d9be0'); grd.addColorStop(0.47, '#a9cdf0');
  grd.addColorStop(0.5, '#f3dcc0'); grd.addColorStop(0.53, '#d8c6ae'); grd.addColorStop(1, '#8a8274');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  // Skyer: myke klynger av ellipser
  for (let k = 0; k < 26; k++) {
    const cx = r() * w, cy = h * (0.12 + r() * 0.3), s = 0.5 + r();
    for (let i = 0; i < 9; i++) {
      const x = cx + (r() - 0.5) * 120 * s, y = cy + (r() - 0.5) * 18 * s, rx = (20 + r() * 50) * s, ry = rx * (0.35 + r() * 0.2);
      const gg = g.createRadialGradient(x, y, 0, x, y, rx);
      gg.addColorStop(0, `rgba(255,255,255,${0.55 + r() * 0.3})`); gg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gg; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

// Graffiti-veggmaleri: fargeflater, boble-bokstaver med kontur og høylys, drypp, tagger
export function muralTexture(text, seed = 1, w = 1024, h = 256) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d'), r = rng(seed);
  const pal = [['#ff4f8b', '#ffd23f', '#3ec1d3'], ['#7b2ff7', '#f107a3', '#ffb703'], ['#06d6a0', '#118ab2', '#ef476f'], ['#ff7b00', '#2ec4b6', '#e71d36']][seed % 4];
  // betongbunn
  g.fillStyle = '#8f8b84'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.06})`; g.fillRect(r() * w, r() * h, 2, 2); }
  // fargeflater bak teksten
  for (let i = 0; i < 7; i++) {
    g.fillStyle = pal[i % 3] + '99';
    g.beginPath(); g.ellipse(r() * w, h * (0.3 + r() * 0.5), 60 + r() * 160, 30 + r() * 60, r() * 3, 0, Math.PI * 2); g.fill();
  }
  // boble-bokstaver
  const size = Math.min(h * 0.62, (w * 0.9) / Math.max(4, text.length) * 1.7);
  g.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const cx = w / 2, cy = h * 0.52;
  g.save(); g.translate(cx, cy); g.rotate((r() - 0.5) * 0.12);
  g.lineJoin = 'round';
  g.lineWidth = size * 0.28; g.strokeStyle = '#111'; g.strokeText(text, 6, 8);
  g.lineWidth = size * 0.16; g.strokeStyle = '#fff'; g.strokeText(text, 0, 0);
  const tg = g.createLinearGradient(0, -size / 2, 0, size / 2);
  tg.addColorStop(0, pal[0]); tg.addColorStop(0.55, pal[1]); tg.addColorStop(1, pal[2]);
  g.fillStyle = tg; g.fillText(text, 0, 0);
  g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.7)'; g.strokeText(text, -3, -4);
  g.restore();
  // drypp
  for (let i = 0; i < 14; i++) {
    const x = w * 0.1 + r() * w * 0.8, y = cy + size * 0.3, L = 10 + r() * 40;
    g.fillStyle = pal[i % 3]; g.fillRect(x, y, 3, L); g.beginPath(); g.arc(x + 1.5, y + L, 3, 0, Math.PI * 2); g.fill();
  }
  // små tagger
  g.font = `700 ${h * 0.12}px "Comic Sans MS", cursive, sans-serif`;
  for (let i = 0; i < 5; i++) { g.fillStyle = ['#111', '#fff', pal[0]][i % 3]; g.fillText(['xo', 'skt', 'ph!', 'roll', '2027'][i], r() * w, h * (0.12 + r() * 0.12)); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Stort skilt: PHYSICS SKATE med enkel krone
export function signTexture() {
  const w = 1024, h = 448, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#16181c'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#3a3d44'; g.lineWidth = 16; g.strokeRect(8, 8, w - 16, h - 16);
  // krone
  g.strokeStyle = '#f4f1ea'; g.lineWidth = 10; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(420, 120); g.lineTo(440, 60); g.lineTo(480, 100); g.lineTo(512, 45); g.lineTo(544, 100); g.lineTo(584, 60); g.lineTo(604, 120); g.closePath(); g.stroke();
  g.fillStyle = '#f4f1ea'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 128px "Arial Black", Impact, sans-serif';
  g.fillText('PHYSICS', w / 2, 210);
  g.fillStyle = '#ff7a1a'; g.fillText('SKATE', w / 2, 335);
  g.fillStyle = '#9a958c'; g.font = '700 30px Arial, sans-serif'; g.fillText('NO ANIMATIONS · JUST PHYSICS', w / 2, 410);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Svart metallgjerde (loddrette spiler) – brukes med alphaTest
export function fenceTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 128);
  g.fillStyle = '#1b1d20';
  g.fillRect(0, 4, 64, 6); g.fillRect(0, 112, 64, 6);
  for (const x of [6, 26, 46]) g.fillRect(x, 0, 5, 128);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Bygningsfasade med vinduer
export function windowTexture(seed, base) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, 128, 256);
  for (let y = 8; y < 250; y += 14) for (let x = 6; x < 124; x += 12) {
    const lit = r() < 0.18;
    g.fillStyle = lit ? `rgba(255,220,160,${0.6 + r() * 0.3})` : `rgba(40,60,90,${0.45 + r() * 0.3})`;
    g.fillRect(x, y, 7, 9);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Brostein / fortau
export function paverTexture() {
  const s = 256, c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d'), r = rng(33);
  g.fillStyle = '#8c857a'; g.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 32) for (let x = (y / 32) % 2 ? -32 : 0; x < s; x += 64) {
    const v = 150 + r() * 40;
    g.fillStyle = `rgb(${v},${v * 0.93},${v * 0.85})`; g.fillRect(x + 2, y + 2, 60, 28);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
