"""Poeng, linjer, runde på tid, toppliste, og at hvert oppdrag faktisk er mulig (spilt med vanlig input)."""
import sys
from playwright.sync_api import sync_playwright
url = sys.argv[1]; errors = []
HELP = """() => { const g = window.__game, s = g.score; window.F = { kick: [-0.6, 0.8], heel: [0.6, 0.8], shove: [-1, 0], ollie: [0, 1] };
  g.go = (x, z, yaw, v, y = 0.2) => { g.rider.reset(); g.board.reset({ x, y, z }, yaw); g.step(40, {}); const d = { x: Math.cos(yaw) * v, y: 0, z: -Math.sin(yaw) * v }; g.board.body.setLinvel(d, true); g.rider.balance.reset(); s.clear(); s.message = null; };
  g.tr = (k, p = 0.7) => { g.step(20, { ollie: true }); g.step(1, { ollie: true, flick: { x: F[k][0], y: F[k][1], power: p } }); for (let i = 0; i < 220 && g.rider.state === 'air'; i++) g.step(1, {}); return g.rider.state; };
  g.man = (n) => { g.step(1, { flick: { x: 0, y: -1, power: 0.5 } }); for (let i = 0; i < n && g.rider.state === 'riding'; i++) g.step(1, { throttle: !g.board.manual ? 0 : g.board.lift < 9 ? -1 : g.board.lift > 11 ? 1 : 0 }); };
  g.goals = () => Object.keys(g.store.data.goals); }"""
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page(viewport={"width": 1100, "height": 640})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    # Falsk server med samme svar som supabase/migrations. Testene rører aldri den ekte topplista
    import json, re
    srv = {"up": True, "calls": [], "rows": [{"place": 1, "name": "Mia", "points": 90000, "detail": "Beste linje 12000", "mine": False}]}
    def rpc(route):
        fn = route.request.url.split("/")[-1]; a = json.loads(route.request.post_data or "{}") if route.request.method == "POST" else {}
        if route.request.method == "OPTIONS": return route.fulfill(status=200, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
        srv["calls"].append((fn, a))
        if not srv["up"]: return route.abort()
        out = "11111111-1111-4111-8111-111111111111" if fn == "start_run" else srv["rows"] if fn == "top_scores" else a.get("p_name")
        if fn == "submit_score":
            assert re.fullmatch(r"[A-Za-z0-9 ,-]{0,90}", a["p_detail"]), a
            if a["p_kind"] == "run": srv["rows"].append({"place": 2, "name": a["p_name"], "points": a["p_points"], "detail": a["p_detail"], "mine": True})
            out = {"place": 2, "best": a["p_points"]}
        if fn == "set_player_name": srv["rows"][-1]["name"] = a["p_name"]
        route.fulfill(status=200, headers={"access-control-allow-origin": "*"}, content_type="application/json", body=json.dumps(out))
    pg.add_init_script("window.__fakeServer = true"); pg.route("**/rest/v1/rpc/**", rpc); pg.goto(url + "?paused"); pg.wait_for_function("window.__game"); pg.evaluate(HELP)
    J = pg.evaluate
    def check(name, ok, info=""):
        print(f"{'ok  ' if ok else 'FEIL'} {name} {info}")
        if not ok: errors.append(name)
    r = J("() => { const g = window.__game; g.play(false); g.go(-20, 0, 0, 5); g.tr('kick'); const a = [g.score.points, g.score.mult]; g.step(60, {throttle: 1}); g.tr('heel'); const b = [g.score.points, g.score.mult]; g.step(400, {}); return [a, b, g.score.total, g.score.items.length]; }")
    check("linje: to ulike triks ganges med 2 og settes i banken", r[0][1] == 1 and r[1][1] == 2 and r[1][0] > 2 * r[0][0] and r[2] == r[1][0] and r[3] == 0, r)
    r = J("() => { const g = window.__game; g.play(false); g.go(-20, 0, 0, 5); g.tr('ollie'); const a = g.score.points; g.tr('ollie'); return [a, g.score.points, g.score.mult]; }")
    check("samme triks to ganger gir mindre og ingen ekstra multiplikator", r[2] == 1 and r[1] < 1.7 * r[0], r)
    r = J("() => { const g = window.__game; g.play(false); g.go(-20, 0, 0, 5); g.tr('kick'); const a = g.score.points; g.rider.bail('test'); g.step(2, {}); return [a, g.score.message.lost, g.score.total]; }")
    check("fall: linja er tapt", r[0] == r[1] and r[2] == 0, r)
    J("() => { const g = window.__game; g.store.data.goals = {}; g.play(false); }")
    J("() => { const g = window.__game; g.go(-20, 0, 0, 4.5); g.tr('kick'); g.go(-20, 0, 0, 4.5); g.tr('heel'); }")
    J("() => { const g = window.__game; g.go(-20, 0, 0, 5); g.man(420); }")
    J("() => { const g = window.__game; g.go(-11.5, 9, 0, 4.5); while (g.board.body.translation().x < -10.45) g.step(1, {}); g.step(30, {ollie: true}); g.step(1, {}); for (let i = 0; i < 600 && g.rider.state !== 'bailed'; i++) g.step(1, {}); }")
    for v in (4.5, 5): print('  trapp:', J(f"() => {{ const g = window.__game; g.go(4, -25.6, -Math.PI / 2, {v}, 1.0); while (g.board.body.translation().z < -23.3) g.step(1, {{}}); const a = g.tr('ollie', 1), t = g.board.body.translation(); return [a, +t.y.toFixed(2), +t.z.toFixed(2)]; }}"))
    for v in (6, 6.5): J(f"() => {{ const g = window.__game; g.go(18, 0, 0, {v}); g.step(330, {{}}); }}")
    r = J("() => { const g = window.__game; g.go(-20, 0, 0, -4); g.step(30, {}); const f = g.board.fakie; g.tr('kick'); return [f, g.rider.lastTrick]; }"); print("  fakie:", r)
    # Fem ulike i én linje, og kickflip + grind i samme linje, med vanlig dytting
    r = J("() => { const g = window.__game; g.go(-24, 0, 0, 5.5); const o = []; for (const k of ['kick', 'heel', 'shove', 'ollie']) { o.push(g.tr(k)); g.step(14, {throttle: 1}); } g.man(200); g.step(60, {throttle: 1}); g.step(20, {}); const p = [g.score.points, g.score.mult, g.score.items.map((i) => i.name).join(', ')]; for (let i = 0; i < 420; i++) g.step(1, { throttle: g.board.speed() > 0.5 ? -1 : 0 }); return [o, p, g.score.total, g.rider.state]; }"); print("  fem ulike:", r)
    r = J("() => { const g = window.__game; g.go(-17.5, 9, 0, 5.2); const a = g.tr('kick', 0.4); while (g.rider.state === 'riding' && g.board.body.translation().x < -10.45) g.step(1, {}); g.step(30, {ollie: true}); g.step(1, {}); for (let i = 0; i < 500 && g.rider.state !== 'bailed'; i++) g.step(1, {}); return [a, g.rider.state, g.score.total]; }"); print("  kickflip + grind:", r)
    J("() => { const s = window.__game.score; s.event({ type: 'run', points: 20000 }); }")
    done = set(J("window.__game.goals()")); allg = ["kickflip", "heelflip", "manual", "grind", "stairs", "qp", "fakie", "intogrind", "five", "line5k", "run20k"]
    for g in allg: check(f"oppdrag {g}", g in done)
    # Runde på 2 minutter: spiller av seg selv, ender med resultat og plass på lista
    r = J("""() => { const g = window.__game; g.store.data.run = []; g.play(true); let n = 0; const t0 = g.score.time;
      while (g.score.mode === 'run' && n < 40) { n++; g.go(-22, 0, 0, 5); for (const k of ['kick', 'heel', 'shove', 'ollie']) { g.tr(k); g.step(20, {throttle: 1}); } g.step(320, {}); if (!g.score.time) g.step(600, {}); }
      return [t0, g.ui.open, g.store.data.run.length, g.store.data.run[0]?.points, n]; }""")
    check("runden varer 2 min og ender på resultatskjermen", r[0] == 120 and r[1] == "result" and r[2] == 1 and r[3] > 0, r)
    pg.wait_for_timeout(400); subs = [a for f, a in srv["calls"] if f == "submit_score" and a["p_kind"] == "run"]
    check("runden sendes én gang, med serverens runde-id", len(subs) == 1 and subs[0]["p_run"].startswith("1111") and subs[0]["p_points"] == r[3])
    check("felles plassering vises", "nummer 2 av alle" in pg.inner_text("#r-note") and pg.inner_text("#r-list li.mine strong") != "", pg.inner_text("#r-note"))
    check("linjer: bare nye rekorder sendes", (lambda l: l == sorted(set(l)))([a["p_points"] for f, a in srv["calls"] if f == "submit_score" and a["p_kind"] == "line"]))
    pg.fill("#r-input", "<b>Patrick</b>"); pg.wait_for_timeout(1300); check("navn vises som ren tekst", pg.inner_text("#r-list li.mine b") == "<b>Patrick</b>" and pg.locator("#r-list b b").count() == 0)
    pg.screenshot(path=(sys.argv[2] + "/score_result.png") if len(sys.argv) > 2 else "/tmp/score_result.png")
    J("() => { const g = window.__game; g.ui.show('start'); }"); pg.click("#o-start >> text=Toppliste"); pg.wait_for_timeout(300); check("felles liste", pg.inner_text("#b-where") == "Alle spillere" and "Mia" in pg.inner_text("#b-list"))
    srv["up"] = False; pg.click("#b-tabs >> text=Beste linjer"); pg.click("#b-tabs >> text=Runder"); pg.wait_for_timeout(400); check("uten nett: lista på enheten", "denne enheten" in pg.inner_text("#b-where") and "Patrick" in pg.inner_text("#b-list"))
    J("() => window.__game.ui.show('result')"); pg.focus("#r-input")
    pg.keyboard.press("r"); pg.keyboard.press("w"); check("bokstaver i navnefeltet styrer ikke spillet", J("window.__game.ui.open") == "result")
    pg.reload(); pg.wait_for_function("window.__game"); check("huskes etter ny innlasting", J("window.__game.store.data.run.length") == 1 and len(J("Object.keys(window.__game.store.data.goals)")) == 11)
    print("errors", errors); b.close()
