"""Touch-test i emulert telefon: ekte touch-hendelser via CDP, multitouch (stikke + dytt-knapp)."""
import sys, json, time
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"])
    ctx = b.new_context(**p.devices["Pixel 7"])  # landskap:
    ctx = b.new_context(viewport={"width": 915, "height": 412}, device_scale_factor=2.6, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(url); pg.wait_for_function("window.__game"); time.sleep(1)
    pg.tap("#o-start >> text=Start"); time.sleep(0.3)
    cdp = ctx.new_cdp_session(pg)
    T = lambda typ, pts: cdp.send("Input.dispatchTouchEvent", {"type": typ, "touchPoints": pts})
    st = lambda: pg.evaluate("() => { const b=window.__game.board; return {v:+b.speed().toFixed(2), lean:+b.lean.toFixed(2), tilt:+(b.tilt*57.3).toFixed(1), pushes:b.pushCount??0} }")
    R = {"ui": pg.evaluate("() => ({stick: !!document.querySelector('.tc-zone'), push: !!document.querySelector('.tc-push'), kamera: !!document.querySelector('.tc-cam')})")}
    # 1) Hold DYTT-knappen 2 s
    bx, by = 915 - 24 - 48, 412 - 28 - 48
    T("touchStart", [{"x": bx, "y": by, "id": 1}]); time.sleep(2.0); R["push_btn_2s"] = st()
    # 2) Multitouch: hold knappen + dra stikken til venstre
    T("touchStart", [{"x": bx, "y": by, "id": 1}, {"x": 150, "y": 300, "id": 2}])
    for i in range(1, 8):
        T("touchMove", [{"x": bx, "y": by, "id": 1}, {"x": 150 - i * 10, "y": 300, "id": 2}]); time.sleep(0.03)
    time.sleep(1.0); R["push+lean_left"] = st()
    pg.screenshot(path=f"{out}/touch.png")
    T("touchEnd", []); time.sleep(0.3); R["released"] = st()
    # 3) Stikke ned = brems
    T("touchStart", [{"x": 150, "y": 250, "id": 3}])
    for i in range(1, 8): T("touchMove", [{"x": 150, "y": 250 + i * 10, "id": 3}]); time.sleep(0.03)
    time.sleep(0.6); R["brake"] = st(); T("touchEnd", [])
    # 4) Sveip ↖ på høyre side (kickflip) mens brettet ruller
    pg.evaluate("window.__game.rider.reset()"); time.sleep(0.3)
    T("touchStart", [{"x": bx, "y": by, "id": 1}]); time.sleep(1.5); T("touchEnd", [])
    T("touchStart", [{"x": 700, "y": 300, "id": 4}]); time.sleep(0.15)
    for i in range(1, 6): T("touchMove", [{"x": 700 - i * 9, "y": 300 - i * 13, "id": 4}]); time.sleep(0.012)
    T("touchEnd", [])
    time.sleep(0.05)
    R["swipe_trick"] = pg.evaluate("() => ({state: window.__game.rider.state, kind: window.__game.rider.trick?.kind, dir: window.__game.rider.trick?.dir})")
    time.sleep(1.2)
    R["swipe_result"] = pg.evaluate("window.__game.rider.state + ' ' + (window.__game.rider.lastTrick || window.__game.rider.status)")
    # 5) Kamera: dra øverst på skjermen roterer kameraet
    y0 = pg.evaluate("window.__game.rig.yawOff")
    T("touchStart", [{"x": 300, "y": 60, "id": 7}])
    for i in range(1, 8): T("touchMove", [{"x": 300 + i * 20, "y": 60, "id": 7}]); time.sleep(0.02)
    T("touchEnd", [])
    R["camera_drag_yaw"] = f"{y0:.2f} -> {pg.evaluate('window.__game.rig.yawOff'):.2f}"
    R["errors"] = errors
    for k, v in R.items(): print(k, v)
    b.close()
