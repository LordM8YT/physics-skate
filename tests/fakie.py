"""Fakie: etter en 180 ruller du hale først – dytt skal gi fart bakover, triks får fakie-navn."""
import sys
from playwright.sync_api import sync_playwright
url = sys.argv[1]; errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(url + "?paused"); pg.wait_for_function("window.__game")
    print(pg.evaluate("""() => { const g=window.__game, out=[];
      const S = () => { const v=g.board.body.linvel(), r=g.board.body.rotation(); const f={x:1-2*(r.y*r.y+r.z*r.z), z:2*(r.x*r.z-r.w*r.y)};
        return `fart ${Math.hypot(v.x,v.z).toFixed(2)} m/s, langs nesen ${(v.x*f.x+v.z*f.z).toFixed(2)}, fakie=${g.board.fakie}`; };
      g.rider.reset(); g.step(120); g.step(180,{throttle:1});
      g.step(36,{ollie:true}); g.step(1);
      for (let i=0;i<200 && g.rider.state!=='riding' || i<5;i++) g.step(1, {steer: g.rider.state==='air' && (g.rider.spinAcc??0) < 2.95 ? 1 : 0});
      g.step(30); out.push('etter 180:      ' + g.rider.lastTrick + ' | ' + S());
      g.step(240,{throttle:1}); out.push('dytt 2 s fakie: ' + S());
      g.step(30,{ollie:true}); g.step(1,{ollie:true, flick:{x:-0.6,y:0.8,power:0.7}}); for(let i=0;i<200 && g.rider.state==='air';i++) g.step(1); g.step(20);
      out.push('kickflip fakie: ' + (g.rider.lastTrick||g.rider.status));
      g.step(120,{throttle:1}); g.step(36,{ollie:true}); g.step(1);
      for (let i=0;i<200 && g.rider.state!=='riding' || i<5;i++) g.step(1, {steer: g.rider.state==='air' && (g.rider.spinAcc??0) < 2.95 ? 1 : 0});
      g.step(30); out.push('180 ut av fakie: ' + (g.rider.lastTrick||g.rider.status) + ' | ' + S());
      g.step(30,{throttle:-1}); out.push('brems 0.25 s:   ' + S());
      return out.join('\\n'); }"""))
    print("errors", errors)
    b.close()
