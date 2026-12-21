"""Balanse-test: vanlig kjøring skal ikke gi fall; vegg i fart og stygg landing skal."""
import sys
from playwright.sync_api import sync_playwright
url = sys.argv[1]; errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(url + "?paused"); pg.wait_for_function("window.__game")
    pg.evaluate("""() => { const g=window.__game; g.maxTh = () => (g.rider.balance.dev ?? 0)*57.3;
      g.track = (n, inp) => { let m=0; for (let i=0;i<n && g.rider.state!=='bailed';i++){ g.step(1, typeof inp==='function'?inp(i):inp); m=Math.max(m,g.maxTh()); } return 'avvik '+m.toFixed(0)+'° '+g.rider.state+' '+(g.rider.state==='bailed'?g.rider.status:''); }; }""")
    cases = {
      "dytt 4 s":                      "g.rider.reset(); g.step(60); return g.track(480, {throttle:1})",
      "full brems fra 5 m/s":          "g.rider.reset(); g.board.reset(g.spot('lane'),0); g.step(60); g.board.body.setLinvel({x:5,y:0,z:0},true); g.rider.balance.reset(); return g.track(240, {throttle:-1})",
      "full sving i fart":             "g.rider.reset(); g.board.reset(g.spot('lane'),0); g.step(60); g.board.body.setLinvel({x:5,y:0,z:0},true); g.rider.balance.reset(); return g.track(300, {steer:1})",
      "slalom":                        "g.rider.reset(); g.board.reset(g.spot('lane'),0); g.step(60); g.board.body.setLinvel({x:5,y:0,z:0},true); g.rider.balance.reset(); return g.track(480, i => ({steer: Math.floor(i/60)%2?1:-1}))",
      "quarter pipe 7 m/s":            "g.rider.reset(); g.board.reset(g.spot('qpApproach'),0); g.step(60); g.board.body.setLinvel({x:7,y:0,z:0},true); g.rider.balance.reset(); return g.track(400, {})",
      "6 ollies (lander)":             "g.rider.reset(); g.board.reset(g.spot('lane'),0); g.step(60); let r=''; for(let k=0;k<6;k++){ g.step(70,{throttle:1}); g.step(30,{ollie:true}); g.step(1,{flick:{x:0,y:1,power:0.8}}); r=g.track(120,{}); } return r+' lands='+g.rider.stats.lands",
      "rett i muren 5 m/s":            "g.rider.reset(); g.board.reset(g.spot('wallRun'),0); g.step(60); g.board.body.setLinvel({x:5,y:0,z:0},true); g.rider.balance.reset(); return g.track(240, {})",
      "rett i ledgen 4 m/s":           "g.rider.reset(); g.board.reset(g.spot('ledgeFace'),Math.PI/2); g.step(60); g.board.body.setLinvel({x:0,y:0,z:-4},true); g.rider.balance.reset(); return g.track(240, {})",
    }
    for k, js in cases.items():
        print(f"{k:28s} {pg.evaluate('() => { const g=window.__game; ' + js + '; }')}")
    print("errors", errors)
    b.close()
