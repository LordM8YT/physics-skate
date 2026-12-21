"""Tester hvert element i den nye parken fysisk: kjør gjennom/over, ollie av, grind på."""
import sys
from playwright.sync_api import sync_playwright
url = sys.argv[1]; errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(url + "?paused"); pg.wait_for_function("window.__game")
    pg.evaluate("""() => { const g=window.__game;
      // Start (x,y,z,yaw,fart). pop(g) => true når det skal poppes. steer(g) gir lene under grind (balanse).
      g.ride = (x, y, z, yaw, speed, steps, pop, flick) => {
        g.rider.reset(); g.board.reset({x, y, z}, yaw); g.step(40);
        g.board.body.setLinvel({x: Math.cos(yaw)*speed, y: 0, z: -Math.sin(yaw)*speed}, true); g.rider.balance.reset();
        let peak=0, popped=false, grinds=new Set(), fakie=false, maxGrind=0, h=[];
        for (let i=0;i<steps;i++){
          let inp = {};
          if (pop && !popped && pop(g)) { g.step(36, {ollie:true}); g.step(1, {ollie:true, flick: flick ?? {x:0,y:1,power:1}}); popped=true; continue; }
          if (g.board.grind) { const tl=g.board.grindTilt??0; h.push(tl); const s=h[Math.max(0,h.length-18)]; inp={steer: Math.max(-1,Math.min(1,-s*0.12))}; }
          g.step(1, inp);
          const t=g.board.body.translation(); peak=Math.max(peak,t.y);
          if (g.board.grind) { grinds.add(g.board.grind.type); maxGrind=Math.max(maxGrind,g.board.grind.time); }
          if (g.board.fakie) fakie=true;
          if (g.rider.state==='bailed') break;
        }
        const t=g.board.body.translation();
        return `${g.rider.state==='bailed' ? 'FALL ('+g.rider.status.replace('FALL: ','')+')' : 'ok'} | topp ${peak.toFixed(2)} m | slutt (${t.x.toFixed(1)}, ${t.z.toFixed(1)})` +
          (grinds.size ? ` | grind ${[...grinds].join('/')} ${maxGrind.toFixed(1)} s` : '') + (fakie ? ' | var fakie' : '') + (g.rider.lastTrick ? ' | ' + g.rider.lastTrick : ''); };
    }""")
    X = lambda g: f"g.board.body.translation().x"
    cases = {
      "mini ramp (frem og tilbake 4 s)":  "g.ride(15, 0.2, 20, 0, 4.5, 480)",
      "roller (over i fart)":             "g.ride(-20, 0.2, 19, 0, 5.5, 360)",
      "roller (sakte, ruller tilbake)":   "g.ride(-20, 0.2, 19, 0, 3.0, 360)",
      "funbox (over)":                    "g.ride(8, 0.2, -12, 0, 4.0, 360)",
      "pyramide (over)":                  "g.ride(-28, 0.2, -21, 0, 4.2, 360)",
      "bowl (inn, carve, ut)":            "g.ride(-14, 0.2, 26, Math.PI, 5.0, 600)",
      "wedge i hjørnet":                  "g.ride(20, 0.2, 20, -Math.PI/4, 5.0, 300)",
      "east QP (dyttefart 6,5)":          "g.ride(10, 0.2, 0, 0, 6.5, 480)",
      "ollie ned trappa":                 "g.ride(4, 1.0, -25.2, -Math.PI/2, 4.0, 300, g => g.board.body.translation().z > -22.9)",
      "kickflip ned trappa":              "g.ride(4, 1.0, -25.2, -Math.PI/2, 4.2, 300, g => g.board.body.translation().z > -22.9, {x:-0.6,y:0.8,power:0.7})",
      "rail (8 m)":                       "g.ride(-11.5, 0.2, 9, 0, 3.8, 600, g => g.board.body.translation().x > -10.0)",
      "flat bar":                         "g.ride(13.0, 0.2, -21, 0, 3.6, 500, g => g.board.body.translation().x > 15.0)",
      "curb":                             "g.ride(13.5, 0.2, -26.3, 0.1, 3.6, 500, g => g.board.body.translation().x > 15.0)",
      "kicker -> boks":                   "g.ride(4, 0.2, 8, 0, 5.5, 300)",
      "kicker -> boks (sakte, treffer)":  "g.ride(5, 0.2, 8, 0, 2.5, 300)",
      "lang ledge":                       "g.ride(-10.5, 0.2, -8.25, 0.1, 3.6, 600, g => g.board.body.translation().x > -9.0)",
      "manual pad (ollie opp, kjør over)":"g.ride(-26, 0.2, -10.2, 0, 4.0, 300, g => g.board.body.translation().x > -23.6)",
    }
    for k, js in cases.items():
        print(f"{k:36s} {pg.evaluate('() => { const g=window.__game; return ' + js + '; }')}")
    print("errors", errors)
    b.close()
