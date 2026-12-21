"""Klipper og nivåjusterer opptakene i src/assets/sfx (kilder og lisenser: src/assets/sfx/CREDITS.md).
Bruk: python3 tools/audio/prepare.py <mappe skate-park/public/audio> <mappe skateboard/Assets/sounds/skate>"""
import subprocess, sys, numpy as np
A, B = sys.argv[1:3]; SR = 44100; OUT = 'src/assets/sfx/'
def load(f): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, '<f4').copy()
def save(name, x):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '112k', OUT + name + '.mp3'], input=x.astype('<f4').tobytes(), check=True)
def shot(name, x, a=0.0, b=None):
    x = x[int(a * SR):None if b is None else int(b * SR)]
    on = np.argmax(np.abs(x) > 0.06 * np.abs(x).max()); x = x[max(0, on - 90):].copy()      # start rett på slaget
    n = min(len(x), int(0.05 * SR)); x[-n:] *= np.linspace(1, 0, n); save(name, x / np.abs(x).max() * 0.9)
def loop(name, x, a=0.0, b=None, rms=0.16):
    x = x[int(a * SR):None if b is None else int(b * SR)]
    e = np.sqrt(np.convolve(x ** 2, np.ones(8820) / 8820, 'same')) + 1e-4                   # jevn ut nivået, så løkka ikke pulserer
    x = x / e * rms; save(name, np.tanh(x * 1.1) / 1.1)
def env(x, ms): n = int(SR * ms / 1000); return np.sqrt(np.convolve(x ** 2, np.ones(n) / n, 'same')) + 1e-6
def split_seams(x):
    """Rulleopptaket har egne skjøter. Klipp ut de tre tydeligste som egne lyder, og demp dem alle i løkka,
    så klikkene bare høres når hjulene faktisk krysser en skjøt i parken."""
    hp = x - np.convolve(x, np.ones(180) / 180, 'same')
    ratio = env(hp, 4) / env(hp, 220); r = ratio.copy(); r[:SR // 5] = r[-SR // 5:] = 0
    for i in range(3):
        j = int(np.argmax(r)); r[max(0, j - SR // 6):j + SR // 6] = 0
        c = hp[j - 260:j + 2600].copy(); c[:120] *= np.linspace(0, 1, 120); c *= np.exp(-np.maximum(0, np.arange(len(c)) - 500) / 650)
        save(f'seam{i + 1}', c / np.abs(c).max() * 0.9); print(f'skjøt {i + 1} ved {j / SR:.2f} s, x{ratio[j]:.1f}')
    g = np.minimum(1, 1.15 / ratio); k = int(SR * 0.004)
    g = np.min(np.lib.stride_tricks.sliding_window_view(np.pad(g, k, mode='edge'), 2 * k + 1)[:, ::16], axis=1)
    return x * np.convolve(g, np.ones(k) / k, 'same')
land = load(A + '/land.mp3')
shot('pop', load(A + '/pop.mp3')); shot('land1', land, 0, 0.6); shot('land2', land, 0.62); shot('clack', load(A + '/clack.mp3')); shot('body', load(A + '/bail_thud.mp3'))
for i, k in enumerate((1, 3, 6)): shot(f'clank{i + 1}', load(f'{B}/clank_{k}.ogg'))
loop('roll', split_seams(load(A + '/roll_concrete.mp3')), 0.05, 4.05); loop('grind_ledge', load(A + '/grind_concrete.mp3'), 0.35, 2.05)
loop('grind_rail', load(B + '/grind_metal.ogg'), 0.1, 4.3); loop('shoe', load(B + '/powerslide.ogg'), 0.1, 4.0)
