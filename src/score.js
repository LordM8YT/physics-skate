// Poeng, linjer, runder på tid og oppdrag. Leser bare av fysikken (målt rotasjon, lufttid, grind- og manualtid),
// og påvirker den aldri.
//
//  Linje: triks etter hverandre uten fall. Poeng = sum × antall ULIKE triks. Samme triks igjen gir mindre.
//  Linja er i havn når du har rullet LINE_GAP sekunder uten nytt triks. Faller du, mister du den.
export const LINE_GAP = 2.5;    // s
export const RUN_TIME = 120;    // s
const REPEAT = [1, 0.5, 0.25, 0.1];
const MAX_MULT = 10;

export function trickPoints(t) {
  const flips = Math.abs(t.flips), shoves = Math.abs(t.shoves), spins = Math.abs(t.spins);
  let p = 100 + 200 * flips + 125 * shoves + 200 * spins;
  if (flips && shoves) p += 100;
  if (flips > 1) p += 200 * (flips - 1);
  if (t.fakie) p *= 1.2;
  return p + Math.max(0, t.air - 0.5) * 400;     // høyde lønner seg
}

const at = (p, x0, x1, z0, z1) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1;
// Oppdrag. Alle er vist mulige av tests/score.py.
export const GOALS = [
  { id: 'kickflip', text: 'Land en kickflip', on: (e) => e.type === 'trick' && e.flips > 0 },
  { id: 'heelflip', text: 'Land en heelflip', on: (e) => e.type === 'trick' && e.flips < 0 },
  { id: 'manual', text: 'Hold en manual i 3 sekunder', on: (e) => e.type === 'hold' && e.kind === 'manual' && e.time >= 3 },
  { id: 'grind', text: 'Grind i 2 sekunder', on: (e) => e.type === 'hold' && e.kind === 'grind' && e.time >= 2 },
  { id: 'stairs', text: 'Hopp ned hele trappa', on: (e) => e.type === 'trick' && at(e.from, 0, 8, -26.5, -21.4) && e.from.y > 0.7 && e.to.y < 0.3 && e.to.z > -21.4 },
  { id: 'qp', text: 'Kom 1,5 meter opp på en stor quarter pipe', on: (e) => e.type === 'height' && e.y > 1.5 && Math.abs(e.x) > 26 && Math.abs(e.z) < 10 },
  { id: 'fakie', text: 'Land et triks fakie', on: (e) => e.type === 'trick' && e.fakie },
  { id: 'intogrind', text: 'Ta en kickflip eller heelflip i samme linje som en grind', on: (e, s) => e.type !== 'height' && s.has('flip') && s.has('grind') },
  { id: 'five', text: 'Fem ulike triks i én linje', on: (e, s) => e.type === 'bank' && e.mult >= 5 },
  { id: 'line5k', text: 'Få 5 000 poeng i én linje', on: (e) => e.type === 'bank' && e.points >= 5000 },
  { id: 'run20k', text: 'Få 20 000 poeng på én runde', on: (e) => e.type === 'run' && e.points >= 20000 },
];

export class Score {
  constructor(board, rider, store) {
    Object.assign(this, { board, rider, store });
    this.version = 0;            // øker når HUD-en må tegnes på nytt
    this.onGoal = this.onBank = this.onRunEnd = null;
    this.free();
  }
  free() { this.mode = 'free'; this.total = 0; this.time = 0; this.bestLine = 0; this.clear(); this.message = null; }
  startRun() { this.free(); this.mode = 'run'; this.time = RUN_TIME; }
  clear() { this.items = []; this.idle = 0; this.hold = null; this.wasAir = false; this.version++; }

  has(kind) { return this.items.some((i) => i.kind === kind); }
  get mult() { return Math.min(MAX_MULT, new Set(this.items.map((i) => i.name)).size); }
  get points() {
    const n = {};
    let sum = 0;
    for (const i of this.items) { const k = (n[i.name] = (n[i.name] ?? 0) + 1); sum += i.pts * REPEAT[Math.min(k, REPEAT.length) - 1]; }
    return Math.round(sum / 10) * 10 * Math.max(1, this.mult);
  }
  add(item) { this.items.push(item); this.idle = 0; this.message = null; this.version++; return item; }

  event(e) {
    for (const g of GOALS) if (!this.store.goalDone(g.id) && g.on(e, this)) { this.store.setGoal(g.id); this.onGoal?.(g); }
  }

  // Kalles etter rider.update i hvert fysikksteg
  step(dt) {
    const { board, rider } = this, p = board.body.translation();
    const pos = { x: p.x, y: p.y, z: p.z };
    if (rider.state === 'air' && !this.wasAir) this.from = pos;
    this.wasAir = rider.state === 'air';
    for (const e of rider.events.splice(0)) {
      if (e.type === 'bail') { this.lose(e.reason); continue; }
      const t = { ...e, from: this.from ?? pos, to: pos };
      this.add({ name: e.name, kind: e.flips ? 'flip' : 'trick', pts: trickPoints(e) });
      this.event(t);
    }
    // Grind og manual gir poeng så lenge de varer
    const g = board.grind, m = board.manual, kind = g ? 'grind' : m ? 'manual' : null;
    if (this.hold && this.hold.kind !== kind) { this.hold = null; this.version++; }
    if (kind) {
      const time = g ? g.time : board.manualTime;
      if (!this.hold && time > 0.25) this.hold = this.add({ kind, name: '', pts: 0, time: 0 });
      if (this.hold) {
        this.hold.name = g ? g.type : m < 0 ? 'Manual' : 'Nose manual';
        this.hold.time = time;
        this.hold.pts = g ? 100 + 220 * time : 50 + 130 * time;
        this.event({ type: 'hold', kind, time });
      }
    }
    if (pos.y > 1.2) this.event({ type: 'height', ...pos });
    const busy = kind || rider.state === 'air';
    if (this.items.length) {
      this.idle = busy ? 0 : this.idle + dt;
      if (this.idle > LINE_GAP) this.bank();
    }
    if (this.mode === 'run' && !this.over) {
      this.time = Math.max(0, this.time - dt);
      // Tiden er ute: en linje som er i gang får fullføres
      if (this.time === 0 && !this.items.length && rider.state !== 'air') this.finish();
    }
  }
  bank() {
    const points = this.points, mult = this.mult, names = this.items.map((i) => i.name);
    this.total += points;
    this.bestLine = Math.max(this.bestLine, points);
    this.event({ type: 'bank', points, mult });
    this.clear();
    this.message = { text: `+${fmt(points)}`, bad: false };
    this.onBank?.({ points, names });
  }
  lose(reason) {
    const points = this.items.length ? this.points : 0;
    this.clear();
    this.message = { text: reason.charAt(0).toUpperCase() + reason.slice(1), lost: points, bad: true };
  }
  finish() {
    const result = { points: this.total, bestLine: this.bestLine };
    this.event({ type: 'run', points: this.total });
    this.mode = 'free';
    this.onRunEnd?.(result);
  }
}

export const fmt = (n) => Math.round(n).toLocaleString('nb-NO');
