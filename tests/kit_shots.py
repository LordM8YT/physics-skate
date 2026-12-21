"""Nærbilder av Blender-modellene (coping, ledge-kant, trapp, rail, kicker)."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]; errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page(viewport={"width": 900, "height": 560})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(url + "?paused"); pg.wait_for_function("window.__game"); pg.evaluate("window.__game.park.kitLoaded")
    print("kit", pg.evaluate("[window.__game.park.kitCount, window.__game.park.propCount, window.__game.park.props.length]"))
    def view(name, pos, target):
        pg.evaluate(f"""() => {{ const g=window.__game; const r=g.rig; r.update = () => {{ r.camera.position.set({pos}); r.camera.lookAt({target}); }}; g.render(2); }}""")
        pg.screenshot(path=f"{out}/kit_{name}.png")
    view("qp", "22.5, 1.4, -4", "28, 1.6, 2")
    view("ledge", "-2, 0.9, -6.6", "3, 0.2, -9")
    view("stairs", "11, 1.6, -18", "4, 0.4, -22")
    view("rail", "-2, 0.8, 11", "-6, 0.2, 8.6")
    view("kicker", "8, 1.2, 10.5", "13, 0.3, 8")
    view("mini", "15, 2.4, 14", "15, 0.5, 21")
    view("bench", "-1, 1.8, 28.5", "-3, 0.6, 33")
    view("corner", "27, 2.2, -17", "33, 0.6, -23")
    view("pavilion", "24, 3.2, 11", "31.4, 3.2, 5.5")
    view("planter", "-3, 2.2, -11", "-8, 1.6, -16")
    view("wide", "-14, 3.2, 8", "14, 1.5, -10")
    view("trees", "24, 1.8, -4", "14, 3, -36")
    print("errors", errors)
    b.close()
