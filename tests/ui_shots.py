"""Skjermbilder og enkle sjekker av menyer og HUD (PC, mobil liggende og stående)."""
import sys, time
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]; errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"])
    def page(w, h, touch=False):
        ctx = b.new_context(viewport={"width": w, "height": h}, is_mobile=touch, has_touch=touch)
        pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
        pg.goto(url + "?paused" + ("&touch" if touch else "")); pg.wait_for_function("window.__game")
        pg.evaluate("() => window.__game.park.kitLoaded"); pg.evaluate("() => window.__game.step(90, {})")
        return pg
    def shot(pg, name):
        pg.evaluate("() => { for (let i = 0; i < 6; i++) window.__game.render(1); }"); time.sleep(0.3)
        pg.screenshot(path=f"{out}/ui_{name}.png")
        cut = pg.evaluate("""() => [...document.querySelectorAll('.overlay.on button,.hud .speed,.line.on > *')].filter((e) => {
            if (e.closest('.scroll')) return false; const r = e.getBoundingClientRect();
            return r.width && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1); }).map((e) => e.textContent)""")
        if cut: errors.append(f"{name}: utenfor skjermen: {cut}")
    def check(name, got, want):
        print(name, got)
        if got != want: errors.append(f"{name}: {got} != {want}")
    LINE = "() => { const u = window.__game.ui; u.line = []; u.pushTrick({text:'Kickflip'}); u.pushTrick({text:'50-50'}); u.pushTrick({text:'50-50', done:'2,1 s'}); u.pushTrick({text:'Pop shove-it'}); }"
    OPEN = "window.__game.ui.open"
    pg = page(1100, 640)
    pg.evaluate("() => window.__game.ui.show('start')"); shot(pg, "1_start")
    pg.keyboard.press("ArrowDown"); pg.keyboard.press("ArrowDown"); pg.keyboard.press("Enter"); check("piltaster + Enter", pg.evaluate(OPEN), "settings")
    v0 = pg.evaluate("window.__game.settings.assist"); pg.keyboard.press("ArrowRight")
    check("pil høyre justerer", pg.evaluate("window.__game.settings.assist") > v0, True)
    shot(pg, "5_settings")
    pg.keyboard.press("Escape"); check("Esc fra innstillinger", pg.evaluate(OPEN), "start")
    pg.click("#o-start >> text=Kontroller"); pg.click("#c-tabs >> text=Håndkontroll"); shot(pg, "6_controls")
    pg.click("#o-controls >> text=Tilbake"); pg.click("#o-start >> text=Start"); check("Start", pg.evaluate(OPEN), None)
    pg.evaluate("() => window.__game.step(150, {throttle:1})"); shot(pg, "2_ride")
    pg.evaluate(LINE); shot(pg, "3_line")
    check("trikslinje", pg.evaluate("window.__game.ui.line.join(' + ')"), "Kickflip + 50-50 2,1 s + Pop shove-it")
    pg.evaluate("() => window.__game.ui.pushTrick({text:'Mistet balansen', bad:true})"); shot(pg, "4_fall")
    pg.keyboard.press("Escape"); check("Esc i spill", pg.evaluate(OPEN), "pause"); shot(pg, "7_pause")
    m = page(844, 390, True); shot(m, "8_mhint"); m.evaluate(LINE); shot(m, "9_mline")
    m.evaluate("() => window.__game.ui.show('start')"); shot(m, "10_mstart")
    m.tap("#o-start >> text=Innstillinger"); shot(m, "11_mset")
    q = page(390, 844, True); shot(q, "12_pplay"); q.evaluate("() => window.__game.ui.show('start')"); shot(q, "13_pstart")
    print("errors", errors); b.close()
