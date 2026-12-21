// Felles toppliste i Supabase (supabase/migrations). Nøkkelen er offentlig med vilje: den gir bare tilgang til
// de fire funksjonene, aldri til tabellene. Uten nett fungerer alt som før, med lista på enheten.
const URL_ = 'https://agnbkghsacnytvnpkxhe.supabase.co/rest/v1/rpc/';
const KEY = 'sb_publishable_UUUTcaN7VqCSqUYfi7-FHg_6gwiCZBy';

// Automatiske tester skal aldri sende noe til den ekte lista
const ROBOT = navigator.webdriver && !window.__fakeServer;

async function rpc(name, args) {
  if (ROBOT) throw new Error('test');
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 6000);
  try {
    const r = await fetch(URL_ + name, { method: 'POST', signal: stop.signal, headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    return await r.json().catch(() => null);
  } finally { clearTimeout(timer); }
}

export class Online {
  constructor(store) { this.store = store; this.run = null; this.sentLine = 0; }
  // Serveren tar tiden på runden, så et resultat må ha en runde bak seg
  startRun() { this.run = rpc('start_run', { p_device: this.store.device }).catch(() => null); }
  top(kind) { return rpc('top_scores', { p_kind: kind, p_device: this.store.device }); }
  async submitRun(points, bestLine) {
    const run = await this.run; this.run = null;
    if (!run || !(points > 0)) return null;
    return rpc('submit_score', { p_kind: 'run', p_device: this.store.device, p_name: this.store.name, p_points: points, p_detail: `Beste linje ${bestLine}`, p_run: run }).catch(() => null);
  }
  // Bare egne rekorder sendes, ikke hver linje
  async submitLine(points, names) {
    if (points < 1000 || points <= Math.max(this.sentLine, this.store.data.sentLine ?? 0)) return;
    this.sentLine = points;
    const ok = await rpc('submit_score', { p_kind: 'line', p_device: this.store.device, p_name: this.store.name, p_points: points, p_detail: names.slice(0, 5).join(', ').slice(0, 90) }).catch(() => null);
    if (ok) { this.store.data.sentLine = points; this.store.save(); } else this.sentLine = 0;
  }
  rename() {
    clearTimeout(this.timer);
    return new Promise((done) => { this.timer = setTimeout(() => rpc('set_player_name', { p_device: this.store.device, p_name: this.store.name }).then(done, () => done(null)), 700); });
  }
}
