"""Ytelse: fysikk-tid per steg (CPU) i ulike situasjoner + tegnekall/trekanter per bilde."""
import sys
from playwright.sync_api import sync_playwright
url = sys.argv[1]
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page(viewport={"width": 1280, "height": 720})
    pg.goto(url + "?paused"); pg.wait_for_function("window.__game")
    print(pg.evaluate("""() => { const g=window.__game, out=[];
      const time = (label, setup, n, input) => { setup(); const t0=performance.now(); g.step(n, input); const ms=(performance.now()-t0)/n; out.push(`${label.padEnd(28)} ${ms.toFixed(3)} ms/steg  => ${(ms*2).toFixed(2)} ms per bilde ved 60 FPS (2 steg)`); };
      time('kjører (brett+rytter)', () => { g.rider.reset(); g.step(60); }, 1200, {throttle:1});
      time('i lufta (2 kropper)', () => { g.rider.reset(); g.step(60); g.step(20,{ollie:true}); g.step(1,{ollie:true,flick:{x:-0.6,y:0.8,power:1}}); }, 60, {});
      time('ragdoll (13 kropper)', () => { g.rider.reset(); g.step(60); g.board.body.setLinvel({x:5,y:0,z:0},true); g.rider.balance.reset(); g.board.reset(g.spot('wallRun'),0); g.step(1); g.board.body.setLinvel({x:5,y:0,z:0},true); g.step(200); }, 240, {});
      g.render(1); const info = window.__game.rig.camera ? null : null;
      return out.join('\\n'); }"""))
    pg.evaluate("window.__game.rider.reset(); window.__game.step(60); window.__game.render(3)")
    print(pg.evaluate("() => { const i = window.__game.renderer.info.render; return 'tegnekall ' + i.calls + ', trekanter ' + i.triangles; }"))
    b.close()
