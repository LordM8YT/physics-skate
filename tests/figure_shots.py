"""Skjermbilder av figuren: kjører, huk, lufta (kickflip), manual, grind, fall (ragdoll)."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]; errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page(viewport={"width": 900, "height": 560})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(url + "?paused"); pg.wait_for_function("window.__game")
    def shot(name, js):
        pg.evaluate("() => { const g=window.__game; " + js + "; g.render(40); }")
        pg.screenshot(path=f"{out}/fig_{name}.png")
    shot("1_ride", "g.rider.reset(); g.step(120); g.step(150,{throttle:1}); g.step(60,{steer:-1})")
    shot("2_crouch", "g.step(30,{ollie:true})")
    shot("3_air", "g.step(1,{ollie:true, flick:{x:-0.6,y:0.8,power:0.7}}); g.step(20)")
    shot("4_manual", "g.step(200); g.rider.reset(); g.board.reset(g.spot('lane'),0); g.step(60); g.step(150,{throttle:1}); g.step(1,{flick:{x:0,y:-1,power:0.5}}); for(let i=0;i<50;i++) g.step(1,{throttle: g.board.lift>11?1:g.board.lift<7?-1:0})")
    shot("5_grind", "g.rider.reset(); g.board.reset({x:-11.5,y:0.2,z:9},0); g.step(60); g.board.body.setLinvel({x:3.6,y:0,z:0},true); g.rider.balance.reset(); for (let i=0;i<400 && g.board.body.translation().x < -10.0;i++) g.step(1); g.step(36,{ollie:true}); g.step(1,{ollie:true, flick:{x:0,y:1,power:1}}); for(let i=0;i<110;i++) g.step(1)")
    shot("6_bail_a", "g.rider.reset(); g.step(120); g.step(200,{throttle:1}); g.step(20,{ollie:true}); g.step(1,{ollie:true}); g.step(10); g.board.body.setRotation({x:1,y:0,z:0,w:0},true); g.board.body.setAngvel({x:0,y:0,z:0},true); for(let i=0;i<200 && g.rider.state!=='bailed';i++) g.step(1); g.step(12)")
    shot("7_bail_b", "g.step(60)")
    shot("8_bail_c", "g.step(100)")
    print("state etter fall:", pg.evaluate("window.__game.rider.state"), pg.evaluate("window.__game.rider.status"))
    pg.evaluate("window.__game.step(200)")
    print("etter respawn:", pg.evaluate("window.__game.rider.state"), "ragdoll?", pg.evaluate("!!window.__game.rider.figure.ragdoll"), "bodies:", pg.evaluate("window.__game.world.bodies.len()"))
    print("errors", errors)
    b.close()
