// Toppliste og oppdrag. Lagres i nettleseren på denne enheten.
// Alt går gjennom denne klassen, så en felles toppliste på nett kan kobles på her uten å endre resten av spillet.
const KEY = 'physics-skate-scores-v1';
const SIZE = 10;

export class Store {
  constructor() {
    this.data = { name: '', run: [], line: [], goals: {} };
    try { const raw = JSON.parse(localStorage.getItem(KEY)); if (raw && Array.isArray(raw.run) && Array.isArray(raw.line)) Object.assign(this.data, raw); } catch { /* start tom */ }
  }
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
