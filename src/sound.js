// Lyd laget av fysikken. Ingen lydfiler: hver lyd er støy og toner formet av det som skjer i simuleringen.
//  rulling  <- fart og antall hjul i bakken       skjøter <- akslene krysser fugene i betongen (hver 5. m)
//  støt     <- hvor brått brettets fart endres    pop     <- halen slår i bakken når rytteren hopper
//  grind    <- fart langs rail/ledge              dytt/brems <- skoen mot betongen
import * as THREE from 'three';
import { BOARD } from './config.js';

const SLAB = 5;              // m mellom sagkuttene (samme som bakken i park.js)
const _q = new THREE.Quaternion(), _a = new THREE.Vector3();

// Lydene spilles i en vilkårlig (Offline)AudioContext, så testene kan regne dem ut uten høyttaler
export class Voices {
  constructor(ctx) {
    this.ctx = ctx;
    this.master = new GainNode(ctx, { gain: 0 });
    const comp = new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 6, attack: 0.002, release: 0.12 });
    this.master.connect(comp).connect(ctx.destination);
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let seed = 7;
    for (let i = 0; i < len; i++) { seed = (seed * 48271) % 2147483647; d[i] = (seed / 2147483647) * 2 - 1; }
    this.noise = buf;
    this.roll = this.loop([['lowpass', 900, 0.4], ['highpass', 90, 0.4]]);
    this.hiss = this.loop([['bandpass', 3200, 0.7]]);
    this.metal = this.loop([['bandpass', 2300, 5]]);
    this.stone = this.loop([['bandpass', 750, 1.2]]);
    this.shoe = this.loop([['bandpass', 1500, 0.8]]);
  }
  // Kontinuerlig støy gjennom filtre, med volum som styres hvert bilde
  loop(filters) {
    const src = new AudioBufferSourceNode(this.ctx, { buffer: this.noise, loop: true });
    const gain = new GainNode(this.ctx, { gain: 0 });
    let n = src;
    const f = filters.map(([type, frequency, Q]) => { const b = new BiquadFilterNode(this.ctx, { type, frequency, Q }); n.connect(b); n = b; return b; });
    n.connect(gain).connect(this.master);
    src.start();
    return { gain: gain.gain, freq: f[0].frequency, rate: src.playbackRate };
  }
  set(voice, gain, freq) {
    const t = this.ctx.currentTime;
    voice.gain.setTargetAtTime(gain, t, 0.03);
    if (freq) voice.freq.setTargetAtTime(freq, t, 0.05);
  }
  // Kort støystøt
  burst(gain, freq, Q, dur, type = 'bandpass', when = this.ctx.currentTime) {
    const src = new AudioBufferSourceNode(this.ctx, { buffer: this.noise });
    const f = new BiquadFilterNode(this.ctx, { type, frequency: freq, Q });
    const g = new GainNode(this.ctx, { gain: 0 });
    g.gain.setValueAtTime(gain, when); g.gain.exponentialRampToValueAtTime(0.0008, when + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(when, Math.random() * 1.5, dur + 0.02);
  }
  // Kort tone som faller i høyde: treverk eller kropp som slår i noe
  knock(gain, f0, f1, dur, type = 'triangle', when = this.ctx.currentTime) {
    const o = new OscillatorNode(this.ctx, { type, frequency: f0 }), g = new GainNode(this.ctx, { gain: 0 });
    o.frequency.setValueAtTime(f0, when); o.frequency.exponentialRampToValueAtTime(f1, when + dur);
    g.gain.setValueAtTime(gain, when); g.gain.exponentialRampToValueAtTime(0.0008, when + dur);
    o.connect(g).connect(this.master); o.start(when); o.stop(when + dur + 0.02);
  }
  pop(k) { this.burst(1.8 * k, 2100, 0.8, 0.05); this.knock(1.3 * k, 620, 240, 0.07); }
  impact(k) { this.knock(1.5 * k, 300, 95, 0.12); this.burst(1.5 * k, 1300, 0.6, 0.07); this.burst(0.5 * k, 4200, 3, 0.09); }
  seam(k) { this.burst(1.5 * k, 1000, 1.2, 0.025); this.knock(0.5 * k, 260, 150, 0.03); }
  clank(k) { for (const [f, g] of [[1870, 0.35], [2960, 0.22], [4410, 0.12]]) this.knock(g * k, f, f * 0.995, 0.22, 'sine'); this.burst(1.2 * k, 2600, 1, 0.04); }
  thud(k) { this.knock(1.5 * k, 130, 48, 0.2, 'sine'); this.burst(1.2 * k, 420, 0.7, 0.13, 'lowpass'); }
  scuff(k) { this.burst(0.9 * k, 1700, 0.7, 0.2); }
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
      if (document.hidden) this.voices?.ctx.suspend(); else this.unlock();
    });
  }
  unlock() {
    if (this.volume <= 0) return;
    try {
      this.voices ??= new Voices(new AudioContext({ latencyHint: 'interactive' }));
      if (this.voices.ctx.state !== 'running') this.voices.ctx.resume().catch(() => {});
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
      const k = Math.min(1, 0.15 + board.speed() * 0.12);
      c.axles.forEach((a, i) => { if (a[0] !== p.axles[i][0] || a[1] !== p.axles[i][1]) this.play('seam', k); });
    }
  }

  // Kalles hvert bilde: de kontinuerlige lydene
  frame(paused) {
    const V = this.voices;
    if (!V) return;
    const { board } = this, v = board.speed(), n = board.wheelsInContact(), g = board.grind;
    V.master.gain.setTargetAtTime(paused ? 0 : this.volume, V.ctx.currentTime, 0.06);
    const roll = g ? 0 : Math.min(1, v / 7) * (n / 4);
    V.set(V.roll, roll * 0.5, 350 + v * 170);
    V.set(V.hiss, roll * roll * 0.1);
    const rail = g?.kind === 'rail';
    V.set(V.metal, rail ? 0.25 + Math.min(1, v / 6) * 0.6 : 0, 1700 + v * 160);
    V.set(V.stone, g ? (rail ? 0.08 : 0.2 + Math.min(1, v / 6) * 0.35) : 0);
    V.set(V.shoe, this.braking && v > 0.4 ? 0.1 + Math.min(1, v / 6) * 0.25 : 0);
  }
}
