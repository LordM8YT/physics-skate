// Flikk-input: gjør mus-drag / touch-sveip (og senere høyre stikke på håndkontroll)
// om til ett signal: { x, y, power }  (x = høyre, y = opp, enhetsvektor; power 0..1)
//
// Trykk ned = huk deg (samme som Space). Dra raskt = flikk => pop + triks.
// Slipp uten å dra = vanlig ollie.

export const FLICK = {
  minDist: 38,        // px – så langt må du dra før det regnes som flikk
  fullSpeed: 1600,    // px/s – flikk-fart som gir power 1
  sampleMs: 90,       // fart måles over de siste ms
};

export function createFlick() {
  const st = { held: false, pending: null, lastVec: null };
  let start = null, samples = [], fired = false, activeId = null;

  function down(e) {
    if (activeId !== null) return;
    activeId = e.pointerId;
    start = { x: e.clientX, y: e.clientY };
    samples = [{ x: e.clientX, y: e.clientY, t: performance.now() }];
    fired = false;
    st.held = true;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    e.preventDefault();
  }
  function move(e) {
    if (e.pointerId !== activeId || fired) return;
    const now = performance.now();
    samples.push({ x: e.clientX, y: e.clientY, t: now });
    while (samples.length > 2 && now - samples[0].t > FLICK.sampleMs) samples.shift();
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    const d = Math.hypot(dx, dy);
    if (d < FLICK.minDist) return;
    const s0 = samples[0], dt = Math.max(1, now - s0.t) / 1000;
    const speed = Math.hypot(e.clientX - s0.x, e.clientY - s0.y) / dt;
    emit(dx / d, -dy / d, Math.min(1, speed / FLICK.fullSpeed));
    fired = true;
    st.held = false; // huket er brukt opp av flikket
  }
  function up(e) {
    if (e.pointerId !== activeId) return;
    activeId = null;
    st.held = false; // slipp uten flikk => vanlig ollie (via held -> slapp)
  }
  function emit(x, y, power) {
    st.pending = { x, y, power };
    st.lastVec = st.pending;
  }

  // Koble til et element. filter: (e) => bool, f.eks. bare mus.
  st.attach = (el, filter = () => true) => {
    el.addEventListener('pointerdown', (e) => filter(e) && down(e));
    el.addEventListener('pointermove', (e) => filter(e) && move(e));
    el.addEventListener('pointerup', (e) => filter(e) && up(e));
    el.addEventListener('pointercancel', (e) => filter(e) && up(e));
  };
  // Hent og tøm ventende flikk (brukes én gang)
  st.take = () => { const p = st.pending; st.pending = null; return p; };
  // For tastatur/håndkontroll: send et ferdig flikk
  st.emit = emit;
  return st;
}
