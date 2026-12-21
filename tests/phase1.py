"""Fase 1-test: brettet skal lande, stå stabilt på 4 hjul, rulle, svinge og kjøre opp quarter pipen."""
import sys, json
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], sys.argv[2]
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width": 1100, "height": 620})
    pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(url + "?paused&debug")
    pg.wait_for_function("window.__game", timeout=30000)

    def state():
        return pg.evaluate("""() => { const b = window.__game.board; const t=b.body.translation(), r=b.body.rotation(), v=b.body.linvel();
          const yaw = Math.atan2(2*(r.w*r.y+r.x*r.z), 1-2*(r.y*r.y+r.z*r.z))*57.3;
          return {x:+t.x.toFixed(2), y:+t.y.toFixed(4), z:+t.z.toFixed(2), wheels:b.wheelsInContact(), speed:+b.speed().toFixed(2),
                  tilt:+(2*Math.asin(Math.min(1,Math.hypot(r.x,r.z)))*57.3).toFixed(1), yaw:+yaw.toFixed(1)} }""")
    step = lambda n, th=0, st=0: pg.evaluate(f"window.__game.step({n}, {{throttle:{th}, steer:{st}}})")
    reset = lambda: pg.evaluate("window.__game.board.reset()")
    res = {}

    step(240); res["rest_2s"] = state()
    step(240); res["rest_4s"] = state()
    pg.evaluate("window.__game.render(1)"); pg.screenshot(path=f"{out}/p1_rest.png")

    # Rett frem + rulle (rullemotstand)
    step(60, 1); res["push_0.5s"] = state()
    step(120); res["coast_1s"] = state()

    # Sving på flatt
    reset(); step(120); step(60, 1); step(120, 0, 1); res["turn_left_1s"] = state()
    reset(); step(120); step(60, 1); step(120, 0, -1); res["turn_right_1s"] = state()

    # Quarter pipe ved x=18: dytt til ~7 m/s og la den rulle opp
    reset(); step(120); step(150, 1)
    res["qp_launch_speed"] = state()["speed"]
    peak = 0; shot = False
    for i in range(80):
        step(6); s = state(); peak = max(peak, s["y"])
        if not shot and s["y"] > 1.0:
            pg.evaluate("window.__game.render(30)"); pg.screenshot(path=f"{out}/p1_qp.png"); shot = True
    res["qp_peak_y"] = round(peak, 2)
    res["qp_after_4s"] = state()
    res["errors"] = errors
    print(json.dumps(res))
    b.close()
