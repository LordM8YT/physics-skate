"""Mus-kamera: høyreknapp-dra roterer, hjul zoomer; kamera går ikke gjennom vegger."""
import sys, time
from playwright.sync_api import sync_playwright
url = sys.argv[1]
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page(viewport={"width": 1000, "height": 600})
    pg.goto(url); pg.wait_for_function("window.__game"); time.sleep(1); pg.click("#o-start >> text=Start")
    y0 = pg.evaluate("window.__game.rig.yawOff"); z0 = pg.evaluate("window.__game.rig.zoom")
    pg.mouse.move(500, 300); pg.mouse.down(button="right"); pg.mouse.move(650, 280, steps=8); pg.mouse.up(button="right")
    pg.mouse.wheel(0, 400); time.sleep(0.2)
    print(f"yaw {y0:.2f} -> {pg.evaluate('window.__game.rig.yawOff'):.2f}   zoom {z0:.2f} -> {pg.evaluate('window.__game.rig.zoom'):.2f}")
    # Rygg inn mot muren: kameraet skal holde seg innenfor
    pg.evaluate("() => { const g=window.__game; g.rider.reset(); g.board.reset({x:33.5,y:0.2,z:0}, 0); g.rig.zoom=2.2; g.rig.yawOff=Math.PI; g.rig.idle=0; g.settings.camAutoCenter=false; g.render(80); }")
    cx = pg.evaluate("window.__game.rig.camera.position.x")
    print(f"kamera x ved muren (mur ved x=34.8): {cx:.2f}")
    b.close()
