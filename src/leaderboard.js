// Toppliste og oppdrag. Lagres i nettleseren på denne enheten.
// Den felles topplista på nett ligger i online.js; denne brukes i tillegg, og alene når man er uten nett.
const KEY = 'physics-skate-scores-v1';
const SIZE = 10;

const uuid = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));

export class Store {
  constructor() {
    this.data = { name: '', run: [], line: [], goals: {} };
    try { const raw = JSON.parse(localStorage.getItem(KEY)); if (raw && Array.isArray(raw.run) && Array.isArray(raw.line)) Object.assign(this.data, raw); } catch { /* start tom */ }
    // Tilfeldig nøkkel som sier hvilke rader på den felles lista som er dine. Ingen konto, ingen persondata
    if (!this.data.device) { this.data.device = uuid(); this.save(); }
  }
  get device() { return this.data.device; }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* huskes da bare til siden lukkes */ } }
  get name() { return this.data.name || 'Skater'; }
  list(kind) { return this.data[kind]; }

  // Legg inn et resultat. Gir raden (kan få nytt navn etterpå) og plasseringen, eller null hvis det ikke kom på lista
  add(kind, points, detail = '') {
    if (!(points > 0)) return null;
    const row = { name: this.name, points, detail, at: Date.now() }, l = this.data[kind];
    l.push(row); l.sort((a, b) => b.points - a.points || a.at - b.at); l.length = Math.min(l.length, SIZE);
    this.save();
    const i = l.indexOf(row);
    return i < 0 ? null : { row, place: i + 1 };
  }
  rename(row, name) {
    this.data.name = name.trim().slice(0, 14);
    if (row) row.name = this.name;
    this.save();
  }
  goalDone(id) { return !!this.data.goals[id]; }
  setGoal(id) { this.data.goals[id] = Date.now(); this.save(); }
}
