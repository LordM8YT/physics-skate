"""Fase 2-test: dytt, toppfart, utrulling, lene-sving, stabilitet, kick-turn, quarter pipe."""
import sys, json
from playwright.sync_api import sync_playwright
url = sys.argv[1]; errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
    pg.goto(url + "?paused"); pg.wait_for_function("window.__game")
    S = """() => { const b=window.__game.board, t=b.body.translation(), r=b.body.rotation();
      return {x:+t.x.toFixed(2), z:+t.z.toFixed(2), y:+t.y.toFixed(3), v:+b.speed().toFixed(2), wheels:b.wheelsInContact(),
        yaw:+(Math.atan2(2*(r.w*r.y+r.x*r.z),1-2*(r.y*r.y+r.z*r.z))*57.3).toFixed(1),
        tilt:+(b.tilt*57.3).toFixed(1), rider:window.__game.rider.state+(window.__game.rider.status?':'+window.__game.rider.status:''), upright:+(1-2*(r.x*r.x+r.z*r.z)).toFixed(3), pushes:b.pushCount??0} }"""
    st = lambda: pg.evaluate(S)
    step = lambda n, th=0, l=0: pg.evaluate(f"window.__game.step({n},{{throttle:{th},steer:{l}}})")
    reset = lambda: (pg.evaluate("window.__game.rider.reset(); window.__game.board.lean=0"), step(120))
    R = {}
    reset(); R["rest"] = st()
    step(30, 1); R["one_push"] = st()
    step(int(1.0*120)); R["after_1_push_coast"] = st()
    reset(); step(120*6, 1); R["hold_push_6s"] = st()     # toppfart ved dytting
    step(120*5); R["coast_5s"] = st()
    reset(); step(120*2, 1); step(60, 0, -1); R["brake_test_v0"] = st(); step(60, -1); R["brake_0.5s"] = st()
    for side, l in (("left", 1), ("right", -1)):
        reset(); step(120*3, 1)
        v0 = st()
        step(120*2, 0, l); R[f"lean_{side}_2s"] = st()
    # svingradius ved full lene: mål posisjoner over en runde
    reset(); step(120*3, 1); pts=[]
    for i in range(40): step(15, 0, 1); s=st(); pts.append((s["x"], s["z"]))
    xs=[p[0] for p in pts]; zs=[p[1] for p in pts]
    R["full_lean_circle_diameter"] = [round(max(xs)-min(xs),2), round(max(zs)-min(zs),2)]
    R["full_lean_end"] = st()
    # svingvending (slalom) i fart
    reset(); step(120*4, 1)
    for i in range(6): step(60, 0, 1 if i%2==0 else -1)
    R["slalom"] = st()
    # kick-turn fra stillstand
    reset(); step(120, 0, 1); R["pivot_1s"] = st()
    # quarter pipe
    reset(); step(120*3, 1); R["qp_v"] = st()["v"]; peak=0
    for i in range(100): step(6); peak=max(peak, st()["y"])
    R["qp_peak"] = peak; R["qp_end"] = st()
    R["errors"] = errors
    for k,v in R.items(): print(k, v)
    b.close()
