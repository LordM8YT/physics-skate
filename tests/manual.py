"""Manual-test: med og uten balanse-input, nose manual, manual -> ollie, gå for langt."""
import sys
from playwright.sync_api import sync_playwright
url = sys.argv[1]; errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(url + "?paused"); pg.wait_for_function("window.__game")
    pg.evaluate("""() => { const g=window.__game;
      g.man = (dir, ctrl, steps=600) => { g.rider.reset(); g.board.reset(g.spot('lane'),0); g.step(60); g.step(150,{throttle:1});
        const v0=g.board.speed(); g.step(1,{flick:{x: dir<0?0:-0.6, y: dir<0?-1:-0.8, power:0.5}});
        let maxLift=0, minLift=99, t=0, lifts=[];
        for (let i=0;i<steps && g.board.manual && g.rider.state==='riding';i++){ const lift=g.board.lift;
          g.step(1, ctrl(lift, i)); maxLift=Math.max(maxLift,lift); minLift=Math.min(minLift,lift); t=g.board.manualTime; if(i%60==0) lifts.push(lift.toFixed(0)); }
        const res = g.board.manual ? 'fortsatt i manual' : g.rider.state==='bailed' ? g.rider.status : (g.board.manualResult?.result ?? 'slutt');
        return {tid:+t.toFixed(2), maxLift:+maxLift.toFixed(1), minLift:+minLift.toFixed(1), res, state:g.rider.state, v:`${v0.toFixed(1)}->${g.board.speed().toFixed(1)}`, lifts:lifts.join(',')}; };
    }""")
    R = {}
    R["manual, ingen input"] = pg.evaluate("window.__game.man(-1, () => ({}))")
    R["manual, enkel spiller (W/S av-på)"] = pg.evaluate("window.__game.man(-1, (l) => ({throttle: l > 11 ? 1 : l < 7 ? -1 : 0}))")
    R["manual, holder S (vekt bak)"] = pg.evaluate("window.__game.man(-1, () => ({throttle:-1}))")
    R["manual, holder W (vekt frem)"] = pg.evaluate("window.__game.man(-1, () => ({throttle:1}))")
    R["nose manual, enkel spiller"] = pg.evaluate("window.__game.man(1, (l) => ({throttle: l > 11 ? -1 : l < 7 ? 1 : 0}))")
    R["manual -> kickflip"] = pg.evaluate("""(() => { const g=window.__game; g.man(-1, (l)=>({throttle: l>11?1:l<7?-1:0}), 90);
       g.step(1,{flick:{x:-0.6,y:0.8,power:0.7}}); const st=g.rider.state; for(let i=0;i<200&&g.rider.state==='air';i++) g.step(1);
       return st+' -> '+g.rider.state+' '+(g.rider.lastTrick||g.rider.status); })()""")
    for k, v in R.items(): print(f"{k:36s} {v}")
    print("errors", errors)
    b.close()
