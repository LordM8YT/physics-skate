"""Ulike kontrollere: feil enhet først i lista, uten standardoppsett, helt ukjent (oppsett steg for steg), og menyer med stikke."""
import sys
from playwright.sync_api import sync_playwright
url = sys.argv[1]; errors = []
INIT = """window.mk = (index, id, mapping, na, nb, rest = {}) => ({ id, index, connected: true, mapping, axes: Array.from({length: na}, (_, i) => rest[i] ?? 0), buttons: Array.from({length: nb}, () => ({pressed: false, value: 0})) });
window.PADS = []; navigator.getGamepads = () => PADS; window.dn = (p, i, on = true) => { p.buttons[i] = { pressed: on, value: on ? 1 : 0 }; };"""
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page(viewport={"width": 1100, "height": 640}); pg.add_init_script(INIT); pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(url + "?paused"); pg.wait_for_function("window.__game"); J = pg.evaluate
    def check(n, ok, i=""):
        print("ok  " if ok else "FEIL", n, i); 
        if not ok: errors.append(n)
    S = "() => { const g = window.__game, pad = g.pad; "
    r = J(S + "PADS = [mk(0, 'Gaming Keyboard (Vendor: 1b1c)', '', 6, 20), mk(1, 'Xbox 360 Controller (STANDARD GAMEPAD)', 'standard', 4, 17)]; pad.poll(); const a = pad.name; dn(PADS[1], 0); pad.poll(); return [a, pad.name, pad.ollie]; }")
    check("tastatur først i lista: riktig kontroller velges", "Xbox" in r[0] and "Xbox" in r[1] and r[2], r)
    r = J(S + "PADS = [mk(0, 'Virtual Pad (STANDARD GAMEPAD)', 'standard', 4, 17), mk(1, 'DualSense (STANDARD GAMEPAD)', 'standard', 4, 17)]; pad.poll(); const a = pad.name; PADS[1].axes[1] = -1; pad.poll(); return [a, pad.name, pad.throttle]; }")
    check("virtuell enhet først: bytter til den som brukes", "DualSense" in r[1] and r[2] > 0.9, r)
    r = J(S + "PADS = [mk(0, 'Wireless Controller (Vendor: 054c Product: 09cc)', '', 10, 14, {9: 3.28, 3: -1, 4: -1})]; const P = PADS[0]; pad.poll(); const o = [pad.connected]; dn(P, 1); pad.poll(); o.push(pad.connected, pad.ollie); dn(P, 1, false); P.axes[5] = 0.9; pad.poll(); o.push(pad.now.axes[3]); P.axes[5] = 0; P.axes[9] = 1 / 7 * 1 ; pad.poll(); o.push(pad.menuDown); P.axes[9] = 3.28; pad.poll(); o.push(pad.steer, pad.throttle); return o; }")
    check("PlayStation uten standardoppsett", r[0] is False and r[1:3] == [True, True] and r[3] == 0.9 and r[4] and r[5:] == [0, 0], r)
    r = J(S + "PADS = [mk(0, 'Xbox pad (Vendor: 045e)', '', 8, 11)]; const P = PADS[0]; dn(P, 0); pad.poll(); const o = [pad.connected, pad.throttle]; dn(P, 0, false); P.axes[2] = -1; P.axes[5] = 1; pad.poll(); o.push(pad.throttle); return o; }")
    check("Xbox uten standardoppsett: avtrekker som akse", r == [True, 0, 1], r)
    # Menyer med venstre stikke, A og Start
    r = J(S + "PADS = [mk(0, 'Pad (STANDARD GAMEPAD)', 'standard', 4, 17)]; const P = PADS[0], f = () => { pad.poll(); g.ui.padNav(pad); g.ui.padPanel(); }; g.ui.show('start'); f(); const o = []; P.axes[1] = 1; f(); f(); o.push(document.activeElement.textContent); P.axes[1] = 0; f(); P.axes[1] = -1; f(); P.axes[1] = 0; f(); o.push(document.activeElement.textContent); dn(P, 9); f(); o.push(g.ui.open); return o; }")
    check("venstre stikke flytter ett steg, Start starter", r == ["Runde på 2 minutter", "Start", None], r)
    # Helt ukjent kontroller: oppsett
    J("() => { PADS = []; window.__game.pad.poll(); window.__game.ui.show('start'); }"); pg.click("#o-start >> text=Kontroller"); pg.click("#c-tabs >> text=Håndkontroll"); J("() => window.__game.ui.padPanel()")
    check("uten kontroller: hjelpetekst", "Ingen kontroller funnet" in pg.inner_text("#p-status"))
    J("() => { PADS = [mk(0, 'Billig Pad 3000', '', 6, 14, {4: -1})]; }"); pg.click("#p-setup")
    r = J(S + """const P = PADS[0], f = (n = 1) => { while (n--) { pad.poll(); g.ui.padNav(pad); g.ui.padPanel(); } }; f(3); const seen = [];
      const ax = (i, v) => { const r = P.axes[i]; seen.push(document.querySelector('#p-status').textContent); P.axes[i] = v; f(3); P.axes[i] = r; f(12); }, bt = (i) => { dn(P, i); f(3); dn(P, i, false); f(12); };
      ax(1, 1); ax(0, 1); ax(3, -1); ax(2, 1); for (const i of [7, 6, 5, 4, 3, 2]) bt(i); ax(4, 1); for (const i of [1, 0, 9]) bt(i);
      const done = !pad.setup; dn(P, 7); pad.poll(); const o = pad.ollie; dn(P, 7, false); P.axes[0] = -1; P.axes[4] = 0; pad.poll(); return [seen[0], done, o, pad.now.axes[1], +pad.now.buttons[6].toFixed(2)]; }""")
    check("ukjent kontroller satt opp steg for steg", r[1] and r[2] and r[3] == -1, r)
    J("() => { const g = window.__game; PADS[0].axes[0] = 0; PADS[0].axes[4] = -1; dn(PADS[0], 7); g.pad.poll(); g.ui.padPanel(); g.render(1); }"); check("viser hva som trykkes", "A" in pg.inner_text("#p-live"), pg.inner_text("#p-live"))
    if len(sys.argv) > 2: pg.screenshot(path=sys.argv[2] + "/pad.png")
    print("errors", errors); b.close()
