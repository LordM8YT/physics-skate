"""Spiller spillets lydmiks til fil og tegner den, så lyden kan vurderes uten høyttalere.
Bruk: tests/run.sh tools/audio/listen.py ut-mappe [referanse.ogg ...]"""
import base64, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
out, refs = sys.argv[1], sys.argv[2:]; SR = 44100
def load(f): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, '<f4')
JS = """async (v) => {   // ruller i v m/s over skjøter hver 5. m
  const V = window.__game.sound.Voices, c = new OfflineAudioContext(1, 44100 * 4, 44100), x = await V.create(c);
  x.master.gain.value = 0.7; window.__game.sound.rollMix(x, v, 4);
  const k = window.__game.sound.seamLevel(v);
  for (let t = 0.6; t < 3.8; t += 5 / v) for (const d of [0, 0.72 / v]) if (t + d < 3.9) c.suspend(t + d).then(() => { x.seam(k); c.resume(); });
  const d = (await c.startRendering()).getChannelData(0); const b = new Uint8Array(d.buffer); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }"""
clips = [(f.split('/')[-1], load(f)[:SR * 4]) for f in refs]
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"]); pg = b.new_page(viewport={"width": 200, "height": 150}); pg.goto('http://localhost:4173/?paused'); pg.wait_for_function('window.__game')
    for v in (2, 4, 6.5):
        x = np.frombuffer(base64.b64decode(pg.evaluate(JS, v)), '<f4'); clips.append((f'spillet {v} m/s', x))
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', f'{out}/roll_{v}.mp3'], input=x.tobytes())
    b.close()
W = Image.new('RGB', (1000, 190 * len(clips)), 'white'); D = ImageDraw.Draw(W)
for i, (name, x) in enumerate(clips):
    n, h = 1024, 256; F = np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(x, n)[::h] * np.hanning(n), axis=1)) ** 2
    fr = np.fft.rfftfreq(n, 1 / SR); bands = np.geomspace(60, 16000, 80)
    S = np.stack([F[:, (fr >= a) & (fr < b)].mean(1) if ((fr >= a) & (fr < b)).any() else F[:, np.argmin(abs(fr - a))] for a, b in zip(bands[:-1], bands[1:])])
    dB = 10 * np.log10(S + 1e-9); im = ((dB - dB.max() + 60) / 60).clip(0, 1); W.paste(Image.fromarray((255 * im[::-1]).astype('uint8')).resize((1000, 160)), (0, i * 190 + 28))
    e = np.sqrt(np.convolve(x ** 2, np.ones(441) / 441, 'same'))[::110]; med = np.median(e)           # 10 ms-nivå
    pk = [j for j in range(8, len(e) - 40) if e[j] == e[j - 8:j + 9].max() and e[j] > 1.7 * med]
    r = [e[j] / med for j in pk]; dur = [np.argmax(e[j:j + 40] < (e[j] + med) / 2) * 2.5 for j in pk]
    hz = [fr[np.searchsorted(np.cumsum(s) / s.sum(), .5)] for s in (np.abs(np.fft.rfft(x[max(0, j * 110 - 200):j * 110 + 1300])) ** 2 for j in pk)]; hz = [np.fft.rfftfreq(1500, 1 / SR)[min(750, int(h / 43.07))] for h in hz]
    t = f'{name}: rulling rms {med:.3f}, {len(pk)} slag, slag/rulling x{np.median(r) if r else 0:.1f} (maks {max(r) if r else 0:.1f}), halvtid {np.median(dur) if dur else 0:.0f} ms, midtfrekvens {np.median(hz) if hz else 0:.0f} Hz'
    print(t); D.text((6, i * 190 + 8), t, fill='black')
W.save(out + '/listen.png')
