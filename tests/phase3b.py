"""Fase 3b-test: flip/shove-triks fra flikk (alle retninger x styrker), ekte musedrag, navn fra målt rotasjon."""
import sys
from playwright.sync_api import sync_playwright
url = sys.argv[1]; out = sys.argv[2] if len(sys.argv) > 2 else None; errors = []
TRICKS = {"ollie ↑": (0, 1), "kickflip ↖": (-0.6, 0.8), "heelflip ↗": (0.6, 0.8), "shove ←": (-1, 0), "shove →": (1, 0)}
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page(viewport={"width": 1100, "height": 620})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
    pg.goto(url + "?paused"); pg.wait_for_function("window.__game")
    pg.evaluate("""() => { const g = window.__game;
      g.trick = (x, y, power, crouch=20) => { g.rider.reset(); g.step(120); g.step(200, {throttle:1});
        const v0 = g.board.speed(); g.step(crouch, {ollie:true}); g.step(1, {ollie:true, flick:{x, y, power}});
        let maxH = 0; const y0 = g.board.body.translation().y;
        for (let i=0; i<200 && g.rider.state==='air'; i++) { g.step(1); maxH = Math.max(maxH, g.board.body.translation().y - y0); }
        const r = g.rider; g.step(60);
        return { result: r.state === 'riding' ? 'LANDET' : 'FALL', name: r.state==='riding' ? r.lastTrick : r.status,
          flip: Math.round(r.rollAcc*57.3), shove: Math.round(r.yawAcc*57.3), air: +r.airTime.toFixed(2), h: +maxH.toFixed(2),
          v: +v0.toFixed(1) + '→' + g.board.speed().toFixed(1) }; };
    }""")
    for name, (x, y) in TRICKS.items():
        for power in (0.25, 0.6, 1.0):
            r = pg.evaluate(f"window.__game.trick({x},{y},{power})")
            print(f"{name:12s} p={power:<4} {r['result']:7s} {r['name']:28s} flip={r['flip']:5.0f}° shove={r['shove']:5.0f}° luft={r['air']}s h={r['h']}m v={r['v']}")
    # Ekte musedrag (pointerType mouse) – flikk opp-venstre
    pg.evaluate("window.__game.rider.reset(); window.__game.step(120); window.__game.step(200,{throttle:1})")
    pg.mouse.move(550, 400); pg.mouse.down()
    pg.evaluate("window.__game.step(20)")
    for i in range(1, 6): pg.mouse.move(550 - i * 12, 400 - i * 16)
    pending = pg.evaluate("JSON.stringify(window.__game.rider.state)")
    pg.mouse.up()
    pg.evaluate("window.__game.step(1)")
    st = pg.evaluate("() => ({state: window.__game.rider.state, kind: window.__game.rider.trick?.kind, dir: window.__game.rider.trick?.dir})")
    print("ekte musedrag ↖ ->", st)
    if out:
        pg.evaluate("window.__game.step(14); window.__game.render(3)"); pg.screenshot(path=f"{out}/p3b_flip.png")
    pg.evaluate("window.__game.step(200)")
    print("etter musedrag:", pg.evaluate("window.__game.rider.state"), pg.evaluate("window.__game.rider.lastTrick || window.__game.rider.status"))
    print("errors", errors)
    b.close()
