"""Quarter pipe-test: kjør inn i QP-en ved x=18 i ulike farter. Skal klatre og komme ned uten fall (8 m/s går over kanten)."""
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page()
    pg.goto("http://localhost:4173/?paused"); pg.wait_for_function("window.__game")
    for v in [5.5, 6.5, 7.3, 8.0]:
        print(v, pg.evaluate("""(v) => { const g=window.__game; g.rider.reset(); g.board.reset(g.spot('qpApproach'),0); g.step(60);
          g.board.body.setLinvel({x:v,y:0,z:0},true); g.rider.balance.reset(); let peak=0, events=[];
          let last=g.rider.state;
          for (let i=0;i<600;i++){ g.step(1); const y=g.board.body.translation().y; peak=Math.max(peak,y);
            if (g.rider.state!==last){ events.push(i+':'+g.rider.state+(g.rider.status?'('+g.rider.status+')':'')); last=g.rider.state; } }
          const t=g.board.body.translation();
          return `peak ${peak.toFixed(2)} end x=${t.x.toFixed(1)} state=${g.rider.state} v=${g.board.speed().toFixed(1)} events=${events.join(' ')}`; }""", v))
    b.close()
