"""Leser utskriften fra tests/run_all.sh og feiler (exit 1) hvis noe forventet ikke holder.
Bruk: sh tests/run_all.sh | tee test-output.txt; python3 tests/check.py test-output.txt"""
import re, sys

out = open(sys.argv[1], encoding='utf-8').read()
sections = {}
for block in re.split(r'^=== ', out, flags=re.M)[1:]:
    name, _, body = block.partition('\n')
    sections[name.strip()] = body
fails = []

def need(cond, msg):
    if not cond: fails.append(msg)

def lines(sec, prefix):
    return [l for l in sections.get(sec, '').splitlines() if l.startswith(prefix)]

expected = 'phase2 phase3 phase3b fakie manual grind balance quarterpipe park_features touch gamepad gamepad_devices mouse_camera ui_shots sound score no_webgl perf'.split()
for s in expected:
    need(s in sections, f'{s}: testen kjørte ikke')
for s, body in sections.items():
    for l in body.splitlines():
        if l.startswith('errors ') and l.strip() != 'errors []':
            fails.append(f'{s}: JavaScript-feil: {l[:200]}')
    if 'Traceback' in body:
        fails.append(f'{s}: Python-feil i testen')

need(sections.get('phase3b', '').count('LANDET') >= 15, 'phase3b: ikke alle 15 triks landet')
p3 = sections.get('phase3', '')
need("six_ollies {'state': 'riding'" in p3, 'phase3: seks ollies på rad landet ikke')
need("forced_bail {'state': 'bailed'" in p3, 'phase3: tvunget fall ga ikke ragdoll')
need("after_respawn {'state': 'riding'" in p3, 'phase3: respawn virket ikke')
f = sections.get('fakie', '')
need('fakie=true' in f, 'fakie: ble aldri fakie')
need('Half-cab' in f, 'fakie: Half-cab ble ikke gjenkjent')
for l in lines('manual', 'manual, enkel spiller') + lines('manual', 'nose manual, enkel spiller'):
    need('fortsatt i manual' in l, f'manual: {l[:60]}')
need('air -> riding Kickflip' in sections.get('manual', ''), 'manual: kickflip ut av manual feilet')
g = sections.get('grind', '')
for l in lines('grind', 'rail 50-50') + lines('grind', 'ledge'):
    need("'state': 'riding'" in l, f'grind: {l[:60]}')
for l in lines('grind', 'rail, lener hardt'):
    need("'state': 'bailed'" in l, f'grind: skulle falt: {l[:60]}')
for l in sections.get('balance', '').splitlines():
    if re.match(r'(dytt|full|6 ollies)', l): need(' riding' in l, f'balance: falsk fall: {l[:60]}')
    if l.startswith('rett i'): need(' bailed' in l, f'balance: skulle falt: {l[:60]}')
qp = lines('quarterpipe', '')
qp = [l for l in qp if 'peak' in l]
need(len(qp) >= 4 and all('state=riding' in l for l in qp), 'quarterpipe: falt på quarter pipe')
pf = [l for l in sections.get('park_features', '').splitlines() if '|' in l]
need(len(pf) >= 15, 'park_features: for få park-tester')
for l in pf:
    need(' ok |' in l, f'park: {l[:70]}')
t = sections.get('touch', '')
need('swipe_result riding' in t and 'camera_drag_yaw' in t, 'touch: sveip eller kamera virket ikke')
gp = sections.get('gamepad', '')
for k in ['riding Kickflip', 'riding Ollie', 'manual=true', 'pause']:
    need(k in gp, f'gamepad: mangler «{k}»')
for l in sections.get('perf', '').splitlines():
    m = re.search(r'([\d.]+) ms/steg', l)
    if m: need(float(m.group(1)) < 3, f'perf: for tregt: {l[:70]}')

if fails:
    print('FEILET:'); [print(' -', x) for x in fails]; sys.exit(1)
print(f'Alle sjekker OK ({len(sections)} testgrupper)')
