"""Lyd og jevnhet: riktige lyder til riktig tid, hørbart nivå uten klipping, og jevn bevegelse på 144 Hz."""
import sys, statistics
from playwright.sync_api import sync_playwright
url = sys.argv[1]; errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader", "--autoplay-policy=no-user-gesture-required"]); pg = b.new_page(viewport={"width": 400, "height": 260})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(url + "?paused"); pg.wait_for_function("window.__game")
    def run(name, js, must=(), never=()):
        log = pg.evaluate("() => { const g = window.__game; g.rider.reset(); g.step(60, {}); g.sound.log = {}; " + js + "; return g.sound.log; }")
        print(f"{name:28}", log)
        for m in must:
            if not log.get(m): errors.append(f"{name}: mangler {m}")
        for m in never:
            if log.get(m): errors.append(f"{name}: uventet {m}")
    run("står stille 2 s", "g.step(240, {})", never=["pop", "impact", "seam", "thud", "clank", "scuff"])
    run("dytter 4 s", "g.step(480, {throttle: 1})", ["scuff", "seam"], ["pop", "impact", "thud", "clank"])
    run("ollie", "g.step(240, {throttle: 1}); g.step(30, {ollie: true}); g.step(120, {})", ["pop", "impact"], ["thud", "clank"])
    run("rett i muren", "const s = g.spot('wallRun'); g.board.reset(s, 0); g.step(30, {}); g.board.body.setLinvel({x: 5, y: 0, z: 0}, true); g.step(300, {})", ["impact", "thud"], ["pop", "clank"])
    # Nivåer: regn ut hver lyd i en OfflineAudioContext
    levels = pg.evaluate("""async () => {
        const V = window.__game.sound.Voices, out = {}, R = Math.random; Math.random = () => 0.4;
        for (const n of ['pop','impact','seam','clank','thud','scuff','roll','grind_rail','grind_ledge','shoe']) {
            const c = new OfflineAudioContext(1, 22050, 44100), v = await V.create(c); v.master.gain.value = 1;
            if (v[n].gain) v.set(v[n], 0.6); else v[n](1);
            const d = (await c.startRendering()).getChannelData(0); let pk = 0, e = 0;
            for (const x of d) { pk = Math.max(pk, Math.abs(x)); e += x * x; }
            out[n] = [+pk.toFixed(3), +Math.sqrt(e / d.length).toFixed(3)];
        } Math.random = R; return out; }""")
    for k, (pk, rms) in levels.items():
        print(f"nivå {k:23} topp {pk} rms {rms}")
        if not 0.05 < pk < 1.0: errors.append(f"nivå {k}: topp {pk}")
    # Jevnhet: 144 bilder/s i jevn fart. Uten glatting står brettet stille i hvert sjette bilde
    r = pg.evaluate("""() => { const g = window.__game; g.rider.reset(); g.step(60, {}); g.step(300, {throttle: 1}); g.step(60, {});
        const S = 1 / 120, raw = [], smooth = []; let acc = 0, a = null, c = null;
        for (let f = 0; f < 72; f++) { acc += 1 / 144;
            while (acc >= S) { if (acc < 2 * S) g.smoother.remember(); g.step(1, {}); acc -= S; }
            const x = g.board.body.translation().x; g.smoother.apply(acc / S); const y = g.board.root.position.x;
            if (a !== null) { raw.push(x - a); smooth.push(y - c); } a = x; c = y; }
        return [raw, smooth]; }""")
    cv = [statistics.pstdev(x) / statistics.mean(x) for x in r]
    print(f"ujevnhet på 144 Hz: før {cv[0]*100:.0f} %, nå {cv[1]*100:.1f} %")
    if cv[1] > 0.05: errors.append("bevegelsen er ikke jevn på 144 Hz")
    print("errors", errors); b.close()
