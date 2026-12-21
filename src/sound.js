// Ekte skateopptak (src/assets/sfx, CC0) styrt av fysikken: simuleringen bestemmer når, hvor høyt og hvor raskt.
//  rulling  <- fart og antall hjul i bakken       skjøter <- akslene krysser fugene i betongen (hver 5. m)
//  støt     <- hvor brått brettets fart endres    pop     <- halen slår i bakken når rytteren hopper
//  grind    <- fart langs rail/ledge              dytt/brems <- skoen mot betongen
import * as THREE from 'three';
import { BOARD } from './config.js';
import { bytes } from './bytes.js';

const FILES = import.meta.glob('./assets/sfx/*.mp3', { query: '?url', import: 'default', eager: true });
const LOOPS = ['roll', 'grind_rail', 'grind_ledge', 'shoe'];
const SLAB = 5;              // m mellom sagkuttene (samme som bakken i park.js)
const _q = new THREE.Quaternion(), _a = new THREE.Vector3();
const vary = (s) => 1 + (Math.random() - 0.5) * 2 * s;

// Gjør et opptak sømløst: slutten tones over i starten (og stillheten mp3 legger på endene kuttes)
function seamless(ctx, buf) {
  const x = buf.getChannelData(0), sr = buf.sampleRate, cut = Math.round(sr * 0.06), f = Math.round(sr * 0.25);
  const n = x.length - 2 * cut - f, out = ctx.createBuffer(1, n, sr), y = out.getChannelData(0);
  for (let i = 0; i < n; i++) y[i] = x[cut + i];
  for (let i = 0; i < f; i++) { const t = i / f; y[i] = x[cut + i] * Math.sqrt(t) + x[cut + n + i] * Math.sqrt(1 - t); }
  return out;
}

// Spilles i en vilkårlig (Offline)AudioContext, så testene kan regne ut lydene uten høyttaler
export class Voices {
  static async create(ctx) {
    const b = {};
    await Promise.all(Object.entries(FILES).map(async ([path, url]) => {
      const name = path.match(/([^/]+)\.mp3$/)[1];
      const buf = await ctx.decodeAudioData(await bytes(url));
      b[name] = LOOPS.includes(name) ? seamless(ctx, buf) : buf;
    }));
    return new Voices(ctx, b);
  }
  constructor(ctx, buffers) {
    this.ctx = ctx; this.buffers = buffers;
    this.master = new GainNode(ctx, { gain: 0 });
    const comp = new DynamicsCompressorNode(ctx, { threshold: -12, ratio: 5, attack: 0.003, release: 0.14 });
    this.master.connect(comp).connect(ctx.destination);
    for (const n of LOOPS) this[n] = this.loop(n);
  }
  loop(name) {
    const src = new AudioBufferSourceNode(this.ctx, { buffer: this.buffers[name], loop: true });
    const f = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: 9000 }), g = new GainNode(this.ctx, { gain: 0 });
    src.connect(f).connect(g).connect(this.master); src.start();
    return { gain: g.gain, rate: src.playbackRate, tone: f.frequency };
  }
  set(v, gain, rate = 1, tone = 9000) {
    const t = this.ctx.currentTime;
    v.gain.setTargetAtTime(gain, t, 0.03); v.rate.setTargetAtTime(rate, t, 0.08); v.tone.setTargetAtTime(tone, t, 0.08);
  }
  hit(name, gain, rate = 1, { tone = 16000, from = 0, dur = 0 } = {}) {
    const t = this.ctx.currentTime, src = new AudioBufferSourceNode(this.ctx, { buffer: this.buffers[name], playbackRate: rate });
    const f = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: tone }), g = new GainNode(this.ctx, { gain });
    if (dur) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.25); g.gain.linearRampToValueAtTime(0, t + dur); }
    src.connect(f).connect(g).connect(this.master);
    src.start(t, from); if (dur) src.stop(t + dur);
  }
  pop(k) { this.hit('pop', 0.9 * k, vary(0.07)); }
  // Myke støt er dempede; harde har hele klangen og brettet som smeller
  impact(k) { this.hit(Math.random() < 0.5 ? 'land1' : 'land2', 0.9 * k, vary(0.07), { tone: 2500 + 12000 * k }); if (k > 0.55) this.hit('clack', 0.55 * k, vary(0.06)); }
  seam(k) { this.hit('seam' + (1 + Math.floor(Math.random() * 3)), k, vary(0.06), { tone: 2500 + 6000 * k }); }
  clank(k) { this.hit('clank' + (1 + Math.floor(Math.random() * 3)), 0.8 * k, vary(0.05)); }
  thud(k) { this.hit('body', 0.95 * k, vary(0.08)); }
  scuff(k) { this.hit('shoe', 0.5 * k, 1.35 * vary(0.1), { from: Math.random() * 2, dur: 0.24, tone: 5200 }); }
}

export class Sound {
  constructor(board, rider) {
    Object.assign(this, { board, rider });
    this.volume = 0.7;
    this.voices = null;
    this.Voices = Voices;
    this.log = {};             // antall av hver lyd (for testene)
    this.lastHit = 0;
    this.time = 0;
    this.snapshot();
    // Nettlesere slipper først til lyd etter et trykk
    for (const ev of ['pointerup', 'keydown', 'touchend']) addEventListener(ev, () => this.unlock());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.ctx?.suspend(); else if (this.ctx) this.unlock();
    });
  }
  unlock() {
    if (this.volume <= 0) return;
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext({ latencyHint: 'interactive' });
        Voices.create(this.ctx).then((v) => { this.voices = v; }).catch((e) => console.warn('lyd ikke lastet:', e));
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch { /* ingen lyd tilgjengelig */ }
  }
  play(name, k) {
    if (k <= 0.02) return;
    this.log[name] = (this.log[name] ?? 0) + 1;
    if (this.voices?.ctx.state === 'running') this.voices[name](Math.min(1, k));
  }

  axles() {
    const t = this.board.body.translation(), r = this.board.body.rotation();
    _q.set(r.x, r.y, r.z, r.w);
    return [BOARD.wheelbase, -BOARD.wheelbase].map((x) => { _a.set(x, 0, 0).applyQuaternion(_q); return [Math.floor((t.x + _a.x) / SLAB), Math.floor((t.z + _a.z) / SLAB)]; });
  }
  snapshot() {
    const { board, rider } = this, v = board.body.linvel(), t = board.body.translation();
    this.prev = { state: rider.state, vx: v.x, vy: v.y, vz: v.z, x: t.x, y: t.y, z: t.z, grind: !!board.grind, push: board.pushCount ?? 0, axles: this.axles() };
  }

  // Kalles etter hvert fysikksteg: finner hendelsene
  step(dt, input) {
    const { board, rider } = this, p = this.prev;
    this.time += dt;
    this.braking = input.throttle < -0.1 && rider.state === 'riding' && !board.manual && !board.grind;
    this.snapshot();
    const c = this.prev;
    if (Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) > 0.5) { this.time = 0; this.lastHit = 0; return; }   // flyttet, ikke rullet
    const popped = p.state === 'riding' && c.state === 'air' && rider.trick;
    if (popped) this.play('pop', 0.5 + 0.12 * Math.abs(c.vy));
    if (c.state === 'bailed' && p.state !== 'bailed') this.play('thud', 0.9);
    if (c.grind && !p.grind) this.play('clank', 0.8);
    if (c.push > p.push) this.play('scuff', 1);
    // Støt: fartsendring utover tyngdekraften i ett steg
    const dv = Math.hypot(c.vx - p.vx, c.vy - p.vy + 9.81 * dt, c.vz - p.vz);
    if (!popped && dv > 0.7 && this.time - this.lastHit > 0.07 && this.time > 0.3) {
      this.lastHit = this.time;
      this.play('impact', 0.15 + dv * 0.18);
    }
    // Skjøter i bakken: først foraksel, så bakaksel ("dunk-dunk")
    if (c.y < 0.16 && board.wheelsInContact() > 0) {
      const k = this.seamLevel(board.speed());
      c.axles.forEach((a, i) => { if (a[0] !== p.axles[i][0] || a[1] !== p.axles[i][1]) this.play('seam', k); });
    }
  }

  // Følger rullelyden, så klikkene høres like tydelig i lav og høy fart
  seamLevel(v) { return Math.min(1.1, 0.11 * v ** 1.2); }
  rollMix(V, v, wheels) {
    const roll = Math.min(1, v / 7) * (wheels / 4);
    V.set(V.roll, Math.sqrt(roll) * roll * 0.9 + roll * 0.25, 0.72 + v * 0.065, 1800 + v * 1100);
  }

  // Kalles hvert bilde: de kontinuerlige lydene
  frame(paused) {
    const V = this.voices;
    if (!V) return;
    const { board } = this, v = board.speed(), n = board.wheelsInContact(), g = board.grind;
    V.master.gain.setTargetAtTime(paused ? 0 : this.volume, V.ctx.currentTime, 0.06);
    const rail = g?.kind === 'rail';
    this.rollMix(V, g ? 0 : v, n);
    V.set(V.grind_rail, rail ? 0.35 + Math.min(1, v / 6) * 0.6 : 0, 0.8 + v * 0.05);
    V.set(V.grind_ledge, g && !rail ? 0.4 + Math.min(1, v / 6) * 0.7 : 0, 0.8 + v * 0.05);
    V.set(V.shoe, this.braking && v > 0.4 ? 0.12 + Math.min(1, v / 6) * 0.3 : 0, 1.15, 4500);
  }
}
