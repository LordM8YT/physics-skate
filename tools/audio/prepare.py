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
land = load(A + '/land.mp3')
shot('pop', load(A + '/pop.mp3')); shot('land1', land, 0, 0.6); shot('land2', land, 0.62); shot('clack', load(A + '/clack.mp3')); shot('body', load(A + '/bail_thud.mp3'))
for i, k in enumerate((1, 3, 6)): shot(f'clank{i + 1}', load(f'{B}/clank_{k}.ogg'))
loop('roll', load(A + '/roll_concrete.mp3'), 0.05, 4.05); loop('grind_ledge', load(A + '/grind_concrete.mp3'), 0.35, 2.05)
loop('grind_rail', load(B + '/grind_metal.ogg'), 0.1, 4.3); loop('shoe', load(B + '/powerslide.ogg'), 0.1, 4.0)
