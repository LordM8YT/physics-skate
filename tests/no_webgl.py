"""Uten 3D-støtte skal spilleren få en forklaring, ikke en evig lasteskjerm."""
import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=["--disable-gpu", "--disable-webgl", "--disable-webgl2", "--disable-3d-apis"]); pg = b.new_page()
    pg.goto(sys.argv[1]); pg.wait_for_timeout(3000); t = pg.inner_text("#loading"); print(t); print("errors", [] if "WebGL" in t else ["mangler forklaring uten 3D"]); b.close()
