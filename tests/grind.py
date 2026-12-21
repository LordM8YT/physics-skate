"""Grind-test: ollie opp på rail/ledge, grind (med/uten balanse), boardslide, ollie ut."""
import sys
from playwright.sync_api import sync_playwright
url = sys.argv[1]; out = sys.argv[2] if len(sys.argv) > 2 else None; errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page(viewport={"width": 1100, "height": 620})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(url + "?paused"); pg.wait_for_function("window.__game")
    pg.evaluate("""() => { const g=window.__game;
      // start: posisjon, yaw, fart; pop når x passerer popX; ctrl(i, g) gir input under grind
      g.grindRun = (sx, sz, yaw, speed, popX, ctrl, flick={x:0,y:1,power:1}, shot, airCtrl) => {
        window.__hist = []; g.rider.reset(); g.board.reset({x:sx,y:0.2,z:sz}, yaw); g.step(60);
        const f = {x:Math.cos(yaw), z:-Math.sin(yaw)};
        g.board.body.setLinvel({x:f.x*speed, y:0, z:f.z*speed}, true); g.rider.balance.reset();
        for (let i=0;i<400 && g.board.body.translation().x < popX;i++) g.step(1);
        g.step(36,{ollie:true}); g.step(1,{ollie:true, flick});
        let seen=null, maxT=0, endX=0, shotDone=false;
        for (let i=0;i<600;i++){ g.step(1, g.board.grind ? ctrl(i,g) : (g.rider.state==='air' && airCtrl ? airCtrl(g) : {}));
          if (g.board.grind) { seen = seen ?? g.board.grind.type; maxT = Math.max(maxT, g.board.grind.time); endX = g.board.body.translation().x;
            if (shot && !shotDone && g.board.grind.time > 0.4) { g.render(40); shotDone = true; window.__shot = true; return 'SHOT'; } }
          if (seen && !g.board.grind && g.rider.state !== 'air' && i > 50) { g.step(90); break; } }
        return {grind: seen, tid: +maxT.toFixed(2), sluttX: +endX.toFixed(2), state: g.rider.state, status: g.rider.status, v: +g.board.speed().toFixed(1)}; };
    }""")
    # Spiller med 0,15 s reaksjonstid (stikke): styrer mot vannrett ut fra det han så for 18 steg siden
    pg.evaluate("window.__hist = []")
    bal = "(i, g) => { const h = window.__hist; h.push(g.board.grindTilt ?? 0); const s = h[Math.max(0, h.length - 18)]; return {steer: Math.max(-1, Math.min(1, -s * 0.12))}; }"
    none = "() => ({})"
    cases = {
      "rail 50-50, balanserer":   f"g.grindRun(-11.5, 9, 0, 3.6, -10.0, {bal})",
      "rail 50-50, ingen input":  f"g.grindRun(-11.5, 9, 0, 3.6, -10.0, {none})",
      "rail, lener hardt V":      f"g.grindRun(-11.5, 9, 0, 3.6, -10.0, () => ({{steer: 1}}))",
      "ledge 50-50, balanserer":  f"g.grindRun(-10.5, -8.25, 0.1, 3.6, -9.0, {bal})",
      "ledge, ollie ut midtveis": f"g.grindRun(-10.5, -8.25, 0.1, 3.6, -9.0, (i,g) => g.board.grind.time > 0.6 ? {{flick:{{x:0,y:1,power:0.8}}}} : ({bal})(i,g))",
      "rail boardslide (ollie + 90° vri)": f"g.grindRun(-11.5, 9, 0, 3.6, -10.0, {bal}, undefined, false, (g) => ({{steer: (g.rider.spinAcc ?? 0) < 1.35 ? 1 : 0}}))",
      "rail 50-50, kommer skrått inn": f"g.grindRun(-11.5, 8.75, -0.06, 3.6, -10.0, {bal})",
    }
    for k, js in cases.items():
        print(f"{k:34s} {pg.evaluate('() => { const g=window.__game; return ' + js + '; }')}")
    if out:
        pg.evaluate(f"() => {{ const g=window.__game; return g.grindRun(-11.5, 9, 0, 3.6, -10.0, {bal}, undefined, true); }}")
        pg.screenshot(path=f"{out}/p3c_grind.png")
    print("errors", errors)
    b.close()
