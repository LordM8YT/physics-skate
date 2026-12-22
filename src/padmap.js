// Oversetter enhver håndkontroll til standardoppsettet: 4 akser og 17 knapper.
// En kilde er { b: knapp }, { a: akse, rest, to } (hvile -> fullt utslag) eller { hat: akse, dir } (D-pad som én akse).
const KEY = 'physics-skate-pads-v1';
const B = (b) => ({ b }), A = (a, to = 1, rest = 0) => ({ a, to, rest }), H = (hat, dir) => ({ hat, dir });

const STANDARD = { axes: [A(0), A(1), A(2), A(3)], buttons: Array.from({ length: 17 }, (_, i) => B(i)) };
// PlayStation og de fleste eldre kontrollere uten standardoppsett (DirectInput)
const DINPUT = { axes: [A(0), A(1), A(2), A(5)], buttons: [B(1), B(2), B(0), B(3), B(4), B(5), B(6), B(7), B(8), B(9), B(10), B(11), H(9, 0), H(9, 4), H(9, 6), H(9, 2)] };
// Xbox-kontrollere uten standardoppsett: avtrekkerne er akser som hviler på -1
const XBOX_RAW = { axes: [A(0), A(1), A(3), A(4)], buttons: [B(0), B(1), B(2), B(3), B(4), B(5), A(2, 1, -1), A(5, 1, -1), B(6), B(7), B(9), B(10), A(7, -1), A(7), A(6, -1), A(6)] };

let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* ingen lagrede oppsett */ }

export function saveMap(id, map) { saved[id] = map; try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* gjelder til siden lukkes */ } }
export function forgetMap(id) { delete saved[id]; try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* – */ } }
export const isCustom = (id) => !!saved[id];
export function mapFor(gp) {
  if (saved[gp.id]) return saved[gp.id];
  if (gp.mapping === 'standard') return STANDARD;
  return /045e|xbox|x-box|xinput/i.test(gp.id) && gp.axes.length >= 6 ? XBOX_RAW : DINPUT;
}

function value(gp, s) {
  if (!s) return 0;
  if (s.b !== undefined) { const b = gp.buttons[s.b]; return b ? Math.max(b.value, b.pressed ? 1 : 0) : 0; }
  const v = gp.axes[s.hat ?? s.a];
  if (v === undefined || v === 0 && (s.hat !== undefined || s.rest)) return 0;   // 0 før første bevegelse betyr «ukjent», ikke halvveis inne
  if (s.hat !== undefined) { if (v > 1.05) return 0; const d = Math.abs(Math.round((v + 1) * 3.5) - s.dir); return Math.min(d, 8 - d) <= 1 ? 1 : 0; }
  return (v - s.rest) / (s.to - s.rest);
}
export function read(gp) {
  const m = mapFor(gp);
  return { axes: m.axes.map((s) => Math.max(-1, Math.min(1, value(gp, s)))), buttons: Array.from({ length: 17 }, (_, i) => Math.max(0, Math.min(1, value(gp, m.buttons[i])))) };
}

// Velger kontrolleren som faktisk brukes. Windows kan melde inn tastatur, headset og virtuelle enheter som gamepad,
// så den første i lista er ikke nødvendigvis den spilleren holder i.
export class Picker {
  constructor() { this.seen = new Map(); this.current = null; }
  touched(gp) {
    const k = `${gp.index}|${gp.id}`;
    let s = this.seen.get(k);
    if (!s) this.seen.set(k, s = { axes: [...gp.axes], down: gp.buttons.map(() => false) });
    const down = gp.buttons.map((b) => b.pressed || b.value > 0.5);
    const hit = down.some((d, i) => d && !s.down[i]) || gp.axes.some((v, i) => Math.abs(v - s.axes[i]) > 0.6 && Math.abs(v) <= 1.05 && s.axes[i] !== 0) || gp.axes.slice(0, 2).some((v, i) => Math.abs(v) > 0.7 && Math.abs(s.axes[i]) < 0.3);
    s.down = down; if (hit) s.axes = [...gp.axes]; else gp.axes.forEach((v, i) => { if (Math.abs(v) < 0.2) s.axes[i] = v; });
    return hit;
  }
  pick() {
    const pads = [...(navigator.getGamepads?.() ?? [])].filter((p) => p && p.connected);
    const hit = pads.filter((p) => this.touched(p));
    const now = pads.find((p) => this.current && p.index === this.current.index && p.id === this.current.id);
    const next = now && (hit.includes(now) || !hit.length) ? now : hit[0] ?? now ?? pads.find((p) => p.mapping === 'standard') ?? null;
    this.current = next && { index: next.index, id: next.id };
    this.count = pads.length;
    return next;
  }
}

// Oppsett steg for steg, for kontrollere vi ikke kjenner
export const STEPS = [
  ['axes', 0, 'Skyv venstre stikke til høyre'], ['axes', 1, 'Skyv venstre stikke ned'],
  ['axes', 2, 'Skyv høyre stikke til høyre'], ['axes', 3, 'Skyv høyre stikke ned'],
  ['buttons', 0, 'Trykk nederste knapp (A eller ✕)'], ['buttons', 1, 'Trykk høyre knapp (B eller ○)'],
  ['buttons', 2, 'Trykk venstre knapp (X eller □)'], ['buttons', 3, 'Trykk øverste knapp (Y eller △)'],
  ['buttons', 4, 'Trykk venstre skulderknapp (LB eller L1)'], ['buttons', 5, 'Trykk høyre skulderknapp (RB eller R1)'],
  ['buttons', 6, 'Klem inn venstre avtrekker (LT eller L2)'], ['buttons', 7, 'Klem inn høyre avtrekker (RT eller R2)'],
  ['buttons', 9, 'Trykk menyknappen (Start eller Options)'], ['buttons', 8, 'Trykk den andre midtknappen (Back eller Share)'],
];
export class Setup {
  constructor() { this.step = 0; this.map = { axes: [], buttons: [] }; this.base = null; this.gp = null; this.calm = 0; }
  get text() { return STEPS[this.step][2]; }
  // Kalles hvert bilde. Gir true når alt er satt opp
  poll() {
    const pads = [...(navigator.getGamepads?.() ?? [])].filter((p) => p && p.connected);
    const gp = this.gp ? pads.find((p) => p.index === this.gp.index && p.id === this.gp.id) : null;
    for (const p of gp ? [gp] : pads) {
      const base = (this.bases ??= new Map()).get(p.index) ?? this.bases.set(p.index, [...p.axes]).get(p.index);
      const btn = p.buttons.findIndex((b) => b.pressed || b.value > 0.6);
      const ax = p.axes.findIndex((v, i) => Math.abs(v - base[i]) > 0.6 && Math.abs(v) <= 1.05);
      if (this.wait) { if (btn < 0 && ax < 0) { if (++this.calm > 8) this.wait = false; } else this.calm = 0; continue; }
      const [kind, slot] = STEPS[this.step];
      const src = kind === 'axes' ? ax >= 0 && { a: ax, to: Math.sign(p.axes[ax] - base[ax]), rest: Math.abs(base[ax]) < 0.3 ? 0 : base[ax] }
        : btn >= 0 ? { b: btn } : ax >= 0 && { a: ax, to: Math.sign(p.axes[ax] - base[ax]), rest: Math.abs(base[ax]) < 0.3 ? 0 : Math.sign(base[ax]) };
      if (!src || this.used(src)) continue;
      this.gp = { index: p.index, id: p.id };
      this.map[kind][slot] = src; this.step++; this.wait = true; this.calm = 0;
      if (this.step === STEPS.length) { saveMap(p.id, this.map); return true; }
    }
    return false;
  }
  used(s) { return [...this.map.axes, ...this.map.buttons].some((o) => o && (s.b !== undefined ? o.b === s.b : o.a === s.a && o.to === s.to)); }
}
