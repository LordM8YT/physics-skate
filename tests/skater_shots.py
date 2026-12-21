"""Bilder av figuren i ulike situasjoner: stå, huk, luft, grind, manual, fakie, fall."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]; errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page(viewport={"width": 620, "height": 560}); pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(url + "?paused"); pg.wait_for_function("window.__game"); pg.evaluate("window.__game.park.kitLoaded")
    def shot(name, js, off="1.3, 0.7, 2.1"):
        pg.evaluate("() => { const g = window.__game; g.rider.reset(); g.board.reset({x:-20,y:.2,z:0},0); g.step(60,{}); g.board.body.setLinvel({x:4,y:0,z:0},true); g.rider.balance.reset(); " + js +
          f"; const r = g.rig, o = [{off}]; r.update = () => {{ const t = g.board.root.position; r.camera.position.set(t.x+o[0], t.y+.35+o[1], t.z+o[2]); r.camera.lookAt(t.x, t.y+.75, t.z); }}; g.ui.hud.style.display='none'; g.ui.top.style.display='none'; for (let i=0;i<40;i++) g.rider.syncVisuals(); g.render(1); }}")
        pg.screenshot(path=f"{out}/sk_{name}.png")
    shot("std", "g.step(20,{})"); shot("back", "g.step(20,{})", "-1.6, .8, -1.8"); shot("huk", "g.step(40,{ollie:true})"); shot("sving", "g.step(90,{steer:1})")
    shot("ollie", "g.step(36,{ollie:true}); g.step(26,{})"); shot("flip", "g.step(20,{ollie:true}); g.step(1,{ollie:true,flick:{x:-.6,y:.8,power:.7}}); g.step(20,{})")
    shot("fakie", "g.board.body.setLinvel({x:-4,y:0,z:0},true); g.step(40,{})"); shot("fall", "g.rider.bail('test'); g.step(45,{})"); shot("fall2", "g.rider.bail('test'); g.step(130,{})"); shot("fall3", "g.board.body.setLinvel({x:6,y:0,z:0},true); g.rider.bail('test'); g.step(170,{})"); shot("fall4", "g.board.body.setLinvel({x:0,y:0,z:0},true); g.step(5,{}); g.rider.bail('test'); g.step(170,{})")
    print("errors", errors); b.close()
