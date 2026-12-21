"""Håndkontroll-test med simulert gamepad (navigator.getGamepads erstattes)."""
import sys, time
from playwright.sync_api import sync_playwright
url = sys.argv[1]; errors = []
INIT = """
window.__pad = { id: 'Test Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard',
  axes: [0,0,0,0], buttons: Array.from({length:17}, () => ({pressed:false, value:0})) };
navigator.getGamepads = () => [window.__pad];
"""
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page()
    pg.add_init_script(INIT)
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(url + "?paused"); pg.wait_for_function("window.__game")
    # Hjelpere: sett stikke/knapp, poll, steg (pad.poll kalles normalt hver frame)
    pg.evaluate("""() => { const g=window.__game, P=window.__pad;
      g.padStep = (n, f) => { for (let i=0;i<n;i++){ if (f) f(i); g.pad.poll(); g.step(1, undefined); } };
      g.btn = (i, on) => { P.buttons[i] = {pressed:on, value:on?1:0}; }; }""")
    R = {}
    R["tilkoblet"] = pg.evaluate("() => { const g=window.__game; g.pad.poll(); return g.pad.connected + ' ' + g.pad.name; }")
    # Venstre stikke opp = dytt
    R["stikke opp 2 s (dytt)"] = pg.evaluate("() => { const g=window.__game; g.rider.reset(); g.padStep(240, () => { window.__pad.axes[1] = -1; }); window.__pad.axes[1]=0; return g.board.speed().toFixed(2) + ' m/s, spark ' + g.board.pushCount; }")
    # Venstre stikke venstre = sving venstre
    R["stikke venstre 1 s (sving)"] = pg.evaluate("() => { const g=window.__game; g.padStep(120, () => { window.__pad.axes[0] = -1; }); window.__pad.axes[0]=0; const r=g.board.body.rotation(); return 'yaw ' + (Math.atan2(2*(r.w*r.y+r.x*r.z),1-2*(r.y*r.y+r.z*r.z))*57.3).toFixed(0) + '°, lene ' + g.board.lean.toFixed(2); }")
    # A: hold 0.3 s, slipp = ollie
    R["A hold+slipp (ollie)"] = pg.evaluate("() => { const g=window.__game; g.rider.reset(); g.step(60); g.padStep(36, () => g.btn(0, true)); g.btn(0,false); g.padStep(2); const st=g.rider.state; g.padStep(150); return st + ' -> ' + g.rider.state + ' ' + (g.rider.lastTrick||''); }")
    # Høyre stikke: rask flikk opp-venstre fra midten = kickflip
    R["høyre stikke flikk ↖"] = pg.evaluate("""async () => { const g=window.__game, P=window.__pad; g.rider.reset(); g.rider.trick=null; g.step(60); g.padStep(150, () => { P.axes[1] = -1; }); P.axes[1]=0;
        P.axes[2]=0; P.axes[3]=0; g.pad.poll(); await new Promise(r=>setTimeout(r,30));
        P.axes[2]=-0.6; P.axes[3]=-0.8; g.pad.poll(); g.step(1, undefined); const k = g.rider.trick?.kind+' dir '+g.rider.trick?.dir;
        P.axes[2]=0; P.axes[3]=0; g.padStep(200); return k + ' -> ' + g.rider.state + ' ' + (g.rider.lastTrick||g.rider.status); }""")
    # Høyre stikke: rolig ned (huk), så flikk opp = ollie
    R["høyre stikke ned-hold, flikk opp"] = pg.evaluate("""async () => { const g=window.__game, P=window.__pad; g.rider.reset(); g.step(60);
        P.axes[3]=0; g.pad.poll(); await new Promise(r=>setTimeout(r,250)); P.axes[3]=0.95; g.pad.poll(); g.step(1, undefined);
        const crouching = g.pad.ollie; for (let i=0;i<30;i++){ g.pad.poll(); g.step(1, undefined); }
        P.axes[3]=-0.95; g.pad.poll(); g.step(1, undefined); const st = g.rider.state + ' ' + g.rider.trick?.kind; P.axes[3]=0; g.padStep(200);
        return 'huk=' + crouching + ' -> ' + st + ' -> ' + g.rider.state + ' ' + (g.rider.lastTrick||g.rider.status); }""")
    # Knapper: X kickflip, LB manual
    R["X = kickflip"] = pg.evaluate("() => { const g=window.__game; g.rider.reset(); g.step(60); g.padStep(150, () => { window.__pad.axes[1] = -1; }); window.__pad.axes[1]=0; g.btn(2,true); g.padStep(1); g.btn(2,false); const k=g.rider.trick?.kind; g.padStep(200); return k + ' -> ' + (g.rider.lastTrick||g.rider.status); }")
    R["LB = manual, balanser med stikke"] = pg.evaluate("() => { const g=window.__game, P=window.__pad; g.rider.reset(); g.board.reset(g.spot('lane'),0); g.step(60); g.padStep(150, () => { P.axes[1] = -1; }); P.axes[1]=0; g.btn(4,true); g.padStep(1); g.btn(4,false); g.padStep(360, () => { const l=g.board.lift; P.axes[1] = -Math.max(-1,Math.min(1,(l-9)*0.2)); }); P.axes[1]=0; return 'manual=' + !!g.board.manual + ' tid ' + g.board.manualTime.toFixed(1) + ' s, ' + g.rider.state; }")
    # Start = meny
    R["Start = meny"] = pg.evaluate("() => { const g=window.__game; g.btn(9,true); g.pad.poll(); g.btn(9,false); g.pad.poll(); const o=g.ui.open; g.ui.hide(); return o; }")
    for k, v in R.items(): print(f"{k:36s} {v}")
    print("errors", errors)
    b.close()
