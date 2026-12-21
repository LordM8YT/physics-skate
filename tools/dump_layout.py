"""Henter park.kit (elementer med mål) fra spillet og skriver tools/blender/layout.json.
Bruk: npm run build && tests/run.sh tools/dump_layout.py"""
import json, os
from playwright.sync_api import sync_playwright
OUT = os.path.join(os.path.dirname(__file__), 'blender', 'layout.json')
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page()
    pg.goto('http://localhost:4173/'); pg.wait_for_function('window.__game && window.__game.park', timeout=60000)
    kit = pg.evaluate('''() => window.__game.park.kit.map(({ id, type, params }) => ({ id, type, params:
        JSON.parse(JSON.stringify(params, (k, v) => (v && v.isVector3) ? [v.x, v.y, v.z] : v)) }))''')
    b.close()
json.dump(kit, open(OUT, 'w'), indent=1)
print(len(kit), 'elementer ->', OUT)
