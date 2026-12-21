"""Oversiktsbilder av parken (fugleperspektiv + noen spot-bilder)."""
import sys, time
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]; errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page(viewport={"width": 1200, "height": 760})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(url + "?paused"); pg.wait_for_function("window.__game"); pg.evaluate("window.__game.park.kitLoaded"); print("kit", pg.evaluate("window.__game.park.kitCount"))
    def view(name, pos, target):
        pg.evaluate(f"""() => {{ const g=window.__game; g.render(1); const c=g.rig.camera; c.position.set({pos}); c.lookAt({target}); g.renderer.render(c.parent ?? g.rig.camera.parent ?? null, c); }}""") if False else None
        pg.evaluate(f"""() => {{ const g=window.__game; const r=g.rig; r.update = () => {{ r.camera.position.set({pos}); r.camera.lookAt({target}); }}; g.render(2); }}""")
        pg.screenshot(path=f"{out}/park_{name}.png")
    view("top", "0, 62, 30", "0, 0, 1")
    view("street", "-6, 9, 2", "6, 0, -16")
    view("transition", "8, 8, 5", "-10, 0, 22")
    view("flow", "-22, 3.5, 6", "26, 0.5, -2")
    view("bowl", "-14, 4.5, 20", "-25, 0, 26")
    view("ground", "-6, 1.6, 3", "10, 0.6, -6")
    print("errors", errors)
    b.close()
