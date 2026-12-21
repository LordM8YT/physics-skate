"""Fase 3a-test: ollie (fart/stillstand), lufttid/høyde, landing, spinn, tvunget fall + respawn."""
import sys, json
from playwright.sync_api import sync_playwright
url = sys.argv[1]; out = sys.argv[2] if len(sys.argv) > 2 else None; errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page(viewport={"width": 1100, "height": 620})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
    pg.goto(url + "?paused"); pg.wait_for_function("window.__game")
    pg.evaluate("""() => { const g = window.__game;
      g.S = () => { const b=g.board, r=g.rider, t=b.body.translation(), q=b.body.rotation();
        const yaw=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.y*q.y+q.z*q.z))*57.3;
        return {state:r.state, bx:+t.x.toFixed(2), by:+t.y.toFixed(3), ry: r.body? +r.body.translation().y.toFixed(3) : null,
          v:+b.speed().toFixed(2), wheels:b.wheelsInContact(), yaw:+yaw.toFixed(1), up:+(1-2*(q.x*q.x+q.z*q.z)).toFixed(3),
          air:+(r.state==='air'?r.airTime:r.lastAir).toFixed(2), status:r.status, stats:{...r.stats}} };
      // ollie: huk 'crouch' steg, slipp, kjør 'after' steg. Returnerer topp-høyder.
      g.ollie = (crouch, after, input={}) => { g.step(crouch, {...input, ollie:true}); let pb=0, pr=0, minDist=9, maxPitch=0;
        const y0 = g.board.body.translation().y;
        for (let i=0;i<after;i++){ g.step(1, typeof input === 'function' ? input(g) : input); const t=g.board.body.translation(); pb=Math.max(pb,t.y-y0);
          if (g.rider.body) pr=Math.max(pr, g.rider.body.translation().y - (y0+0.0125+0.545));
          const q=g.board.body.rotation(); maxPitch=Math.max(maxPitch, Math.abs(Math.asin(2*(q.w*q.z-q.y*q.x))*57.3)); }
        return {boardPeak:+pb.toFixed(3), riderPeak:+pr.toFixed(3), maxPitch:+maxPitch.toFixed(1), ...g.S()}; };
      g.fresh = () => { g.rider.reset(); g.rider.stats={pops:0,lands:0,bails:0}; g.step(120); };
    }""")
    R = {}
    pg.evaluate("window.__game.fresh()")
    R["standstill_ollie"] = pg.evaluate("window.__game.ollie(36, 180)")
    pg.evaluate("window.__game.fresh(); window.__game.step(240,{throttle:1})")
    R["v_before_ollie"] = pg.evaluate("window.__game.S().v")
    R["moving_ollie"] = pg.evaluate("window.__game.ollie(36, 150)")
    R["after_ollie_1s"] = pg.evaluate("window.__game.step(120); window.__game.S()")
    R["quick_tap_ollie"] = pg.evaluate("window.__game.fresh(); window.__game.ollie(2, 160)")
    # spinn: hold A i lufta
    # 180: hold A til rytteren har snurret ~170°, slipp (spinnet bremses av)
    R["spin_180_ollie"] = pg.evaluate("window.__game.fresh(); window.__game.step(180,{throttle:1}); window.__game.ollie(36, 160, g => ({steer: (g.rider.spinAcc ?? 0) < 2.95 ? 1 : 0}))")
    R["spin_held_too_long"] = pg.evaluate("window.__game.fresh(); window.__game.step(180,{throttle:1}); window.__game.ollie(36, 160, {steer:1})")
    # tvunget fall: vri brettet 90° i lufta
    def forced():
        pg.evaluate("window.__game.fresh(); window.__game.step(36,{ollie:true}); window.__game.step(10)")
        # snu brettet opp ned (uten rotasjon) – føttene skal ikke kunne redde det
        pg.evaluate("""() => { const b=window.__game.board.body;
          b.setRotation({x:1,y:0,z:0,w:0}, true); b.setAngvel({x:0,y:0,z:0}, true); }""")
        pg.evaluate("window.__game.step(25)")
        if out: pg.evaluate("window.__game.render(5)"); pg.screenshot(path=f"{out}/p3_forced.png")
        return pg.evaluate("window.__game.step(90); window.__game.S()")
    R["forced_bail"] = forced()
    if out: pg.evaluate("window.__game.render(5)"); pg.screenshot(path=f"{out}/p3_bailed.png")
    R["after_respawn"] = pg.evaluate("window.__game.step(300); window.__game.S()")
    # 10 olliers på rad i fart
    pg.evaluate("window.__game.fresh(); window.__game.board.reset(window.__game.spot('lane'),0); window.__game.step(60)")
    for i in range(6): pg.evaluate("window.__game.step(70,{throttle:1}); window.__game.ollie(30, 120)")
    R["six_ollies"] = pg.evaluate("window.__game.S()")
    R["errors"] = errors
    for k, v in R.items(): print(k, v)
    b.close()
