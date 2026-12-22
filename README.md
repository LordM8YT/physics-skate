# PHYSICS SKATE
### NO ANIMATIONS. JUST PHYSICS.

En spillbar prototype av et fysikkdrevet skateboardspill i nettleseren, inspirert av fysikk-filosofien i *Jibbers*.
Brettet, hjulene, rytteren og fallene er simulert – ingen ferdige triks-animasjoner. En kickflip er et fotflikk
som setter brettet i rotasjon; navnet på trikset regnes ut fra hvor mye brettet *faktisk* roterte.

Laget med **Three.js** (grafikk) og **Rapier** (rigid body-fysikk, WebAssembly). Ingen server, ingen installasjon for spillerne.

---

## Spill

| Hva | Tastatur + mus | Touch | Håndkontroll |
|---|---|---|---|
| Dytt / brems | W / S | Stikke ↑ / ↓, DYTT | Venstre stikke ↑ ↓, RT / LT |
| Len deg / sving / balanse på rail | A / D | Stikke ← → | Venstre stikke ← → |
| Ollie | Hold og slipp Space | Hold og slipp OLLIE | Hold og slipp A |
| Triks | Hold venstre mus + flikk | Sveip på høyre side | Flikk høyre stikke |
| Kamera | Høyre mus-dra, hjul | Dra / klyp øverst | D-pad |

Flikk-retninger: ↑ ollie · ↖ kickflip · ↗ heelflip · ←/→ shove-it (hardt = pop shove-it) · ↓ manual · ↙ nose manual.
Full oversikt: **[CONTROLS.md](CONTROLS.md)**.

**Tips:** Manual = finn balansepunktet med W/S. Grind = ollie med fullt huk opp på rail/ledge, land med truckene
på kanten, balanser med A/D. Boardslide = vri 90° i lufta med A/D før du lander på railen.

---

### Fakie
Ruller du baklengs (etter en 180, eller ned fra en rampe) står du **fakie**: W dytter i kjøreretningen, og triks får navn som *Fakie kickflip*, *Half-cab* (fakie 180) og *Full-cab* (fakie 360). HUD-en viser FAKIE.

## Kjør lokalt

```bash
npm install
npm run dev            # http://localhost:5173
npm run build          # statisk bygg i dist/
npm run preview        # server dist/ lokalt
npm run build:single   # alt i én HTML-fil (dist-single/index.html) – fin for deling/itch.io
```

URL-parametere: `?debug` (fysikk-debug fra start), `?touch` (vis touch-kontroller på PC).

## Publiser

Bygget (`dist/`) er helt statisk og bruker relative stier (`base: './'`), så det fungerer i en undermappe.

- **GitHub Pages:** push til `main`. `.github/workflows/deploy.yml` bygger og publiserer automatisk.
  Slå på én gang: repo → *Settings* → *Pages* → *Source: GitHub Actions*.
- **Cloudflare Pages:** koble repoet, *Build command* `npm run build`, *Output* `dist`.
- **Vercel:** importer repoet; Vite gjenkjennes automatisk (*Output* `dist`).
- **Én fil:** `npm run build:single` → last opp `dist-single/index.html` hvor som helst.

---

## Hvordan fysikken er bygget

| Del | Fil | Kort |
|---|---|---|
| Brett | `src/board.js` | Én rigid body (deck + to avrundede truck-hangere) + fire raycast-hjul (Rapier vehicle controller) med egen fjæring, grep og sidegrep. |
| Bevegelse | `src/board.js` | Fotdytt som impulser, rullemotstand (Crr) + luftmotstand, fotbrems. Svinging: rytterens føtter ruller decket (PD-regulator); trucks svinger ut fra *faktisk* tilt. |
| Rytter | `src/rider.js` | Tre tilstander: *på brettet* (massen lagt inn i brettet), *i lufta* (egen kapsel-kropp), *falt* (ragdoll). Overgangene bevarer bevegelsesmengde. |
| Triks | `src/rider.js` | Pop = halen slår brettet opp + nese opp. Flikk = rotasjon rundt brettets lengde-/loddakse. Føttene slipper og fanger brettet. Navn fra målt rotasjon. |
| Manual / grind | `src/board.js` | Manual: vektforskyvning over én truck (invertert pendel). Grind: hangere i fysisk kontakt med kanten, sidesperre (hjulene), balanse rundt kantens akse. |
| Balanse | `src/balance.js` | Kroppen er en invertert pendel som kjenner effektiv tyngde *g − a* i brettets ramme. Begrenset muskelkraft ⇒ vegg/dårlig landing = fall. |
| Figur / ragdoll | `src/figure.js` | 11 kroppsdeler. Positur fra fysikk-tilstanden (IK); ved fall 11 rigide kropper med kule- og hengselledd. |
| Park | `src/park.js` | Tre soner: **gata** (lang ledge, manual pad, funbox, trapp med rekkverk, bank, pyramide, flat bar, curb), **flyt** (rail, buet kicker → boks, mini ramp, roller) og **bowl** (nyreformet, innfelt i en gressvoll). To quarter pipes på 2,3 m med litt vert, wedge i hjørnet. Trimesh-kollidere med `FIX_INTERNAL_EDGES`. Utseende: bakt skygge mot bakken, betongplater i ulike nyanser (shader), graffiti, gjerde, skilt, trær, skyline og fjell. |
| Kamera | `src/camera.js` | Følger fartsretningen, kan roteres/zoomes, stråletest mot vegger. |
| Input | `src/flick.js`, `src/touch.js`, `src/gamepad.js` | Alt blir samme signal: lene, dytt, ollie og *flikk (retning + styrke)*. |

**Alle fysikkparametere** står med kommentarer i `src/config.js` (brett, rytter, bevegelse, luft/triks, manual, grind)
og `src/balance.js`. Fysikken går i fast steg på 120 Hz.

### Fysikk-debug
F1, eller *Innstillinger → Fysikk-debug*: kollisjonsformer, tyngdepunkt (gult = brett+rytter, oransje = rytterkropp),
akse-kryss på hver rigid body, hjulkontakter (lilla), fart (grønn/blå pil), rotasjonsfart (rød pil),
balanse-pendelen (hvit pil), ragdoll-ledd (oransje linjer) og et panel med FPS, fysikktid, masse og balanse.

---

## Tester

Automatiske tester kjører spillet i en ekte (headless) nettleser og stepper fysikken deterministisk:

```bash
pip install playwright && playwright install chromium
npm test                     # bygger og kjører alt
sh tests/run.sh tests/grind.py http://localhost:4173/   # én test
```

| Test | Sjekker |
|---|---|
| `phase2.py` | dytt, utrulling, brems, sving begge veier, slalom, kick-turn |
| `phase3.py` / `phase3b.py` | ollie (fart/stillstand), 180, fall, 8 ollies på rad · alle flikk-triks × 3 styrker |
| `manual.py`, `grind.py` | manual/nose manual med og uten balansering · rail/ledge 50-50, boardslide, ollie ut |
| `balance.py`, `quarterpipe.py` | ingen falske fall i vanlig kjøring, fall mot vegg · quarter pipe i ulike farter |
| `touch.py`, `gamepad.py`, `mouse_camera.py` | ekte touch-hendelser (multitouch, sveip, kamera) · simulert håndkontroll · mus-kamera |
| `perf.py` | fysikktid per steg og tegnekall |

## Ytelse

Målt i headless Chromium uten GPU på en treg 2-kjerners sky-maskin (mobil og M1 er raskere):

| | |
|---|---|
| Fysikk, kjører | ~0,2 ms per steg (≈ 0,4 ms per bilde ved 60 FPS) |
| Fysikk, ragdoll (13 kropper) | ~0,3–0,5 ms per steg (≈ 1 ms per bilde) |
| Tegning | ~97 tegnekall, ~16 000 trekanter |

Grafikk-kvalitet (*Innstillinger*): **Auto** velger Middels/Lav på mobil (lavere pikseltetthet, mindre eller ingen
skygger) og Høy på PC. Skyggene følger rytteren, så skyggekartet kan være lite.

---

## Kjente begrensninger

**Brett og hjul**
- Hjulene er stråler (raycast), ikke sylindre. De kan ikke hekte seg på kanter, og «tilt» er bare ~4°
  (raycast-fjæringen tilter mindre enn ekte bushings) – derfor høy `truckGain`.
- Sidegrep over ~2 blir ustabilt (Rapier-friksjonen overkorrigerer annethvert steg).
- Rytterens effektive pitch-treghet må ligge mellom ~2 (fjæringen «galopperer») og ~6 (brettet rekker ikke å vippe
  opp i quarter pipen i høy fart).

**Rytter**
- Mens du står på brettet er rytterens masse én klump med lavt tyngdepunkt i brettets rigid body. Figuren og
  balanse-pendelen påvirker ikke brettets bane direkte – de avgjør positur og fall.
- Figurens positur er kinematisk (IK) styrt av fysikk-tilstanden; bare ragdollen er fullt simulert.
- Rapier oppdaterer massen først i neste steg når rytteren går på brettet; rytterens krefter venter ett steg.

**Triks**
- Flip/shove-rotasjon gis som én impuls ved pop (fotflikket), ikke som kontinuerlig fotkontakt.
- Ved fang presser føttene brettet flatt på ~0,08 s (forenklet kontaktimpuls).
- Spinn i lufta (A/D) er en arcade-hjelp – ekte bevaring av spinn ville krevd opp-vridning før pop.
- Rytteren står på brettet i det hjulene treffer; beina tar opp 85 % av farten inn mot underlaget.

**Manual og grind**
- Manual/grind har litt «assist» (`MANUAL.assistK`, `GRIND.assistK`, eller *Balansehjelp* i innstillingene).
  0 % = rå fysikk.
- Hjulene på hver side av railen er modellert som en sidesperre, ikke egne kollidere; hjulene har ikke sidegrep under grind.
- Bowl-copingen og quarter pipe-copingen er bare visuelle (ikke grindbare).
- Manual og grind er krevende på touch – analog håndkontroll gir best kontroll.

**Park**
- Rampene er trimesher; kanter der rampe møter bakken er rettet med `FIX_INTERNAL_EDGES` og senket 2 mm.
- I quarter pipen ved ~7,3 m/s kan brettet bli hengende loddrett med nesen over kanten (stall) – det gir fall.

---

## Videre

- La balanse-pendelen drive vektforskyvningen (brettets bane), og gi figuren aktive ledd (active ragdoll).
- Grindbar coping, flere grinds (crooked, smith, feeble) fra kontaktgeometri.
- Replay/opptak for deling, poengsystem og utfordringer.

## Håndkontroller

`src/padmap.js` velger kontrolleren som faktisk brukes (ikke bare den første i lista) og oversetter den til standardoppsettet. Kjente PlayStation- og Xbox-varianter virker rett ut av boksen. Andre settes opp steg for steg under **Kontroller → Håndkontroll**, der man også ser hva kontrolleren sender.

## Poeng, runder og oppdrag

`src/score.js` leser den målte rotasjonen, lufttiden og grind-/manualtiden, og påvirker aldri fysikken.

- **Linje:** triks etter hverandre uten fall. Poengene ganges med antall *ulike* triks. Samme triks igjen gir mindre. Ruller du 2,5 sekunder uten nytt triks er linja i havn; faller du, mister du den.
- **Runde på 2 minutter:** samle så mange poeng du kan. En linje som er i gang når tiden er ute, får fullføres.
- **Oppdrag:** 11 stykker. `tests/score.py` spiller seg gjennom dem for å vise at de er mulige.
- **Toppliste:** felles for alle spillere, i Supabase (`src/online.js`, `supabase/migrations`). Uten nett brukes lista på enheten (`src/leaderboard.js`).

Nettleseren når bare fire databasefunksjoner, aldri tabellene. Serveren tar tiden på hver runde, setter tak på poeng, begrenser antall forsøk og renser navn. Poengene regnes likevel ut i nettleseren, så en som vil jukse nok, får det til. Slett juks i tabellen `game.scores`. Spillerne har ingen konto, bare en tilfeldig nøkkel i nettleseren.

## Lyd

Ekte skateopptak fra Freesound (alle CC0, se [CREDITS](src/assets/sfx/CREDITS.md)), styrt av fysikken i `src/sound.js`: rulling følger farten, landinger følger hvor brått brettet endrer fart, og hjulene klikker når akslene krysser skjøtene i betongen. Volumet justeres i innstillingene.

## 3D-modeller

**Skate-elementene** (quarter pipes, ledger, bokser, trapp, rails, banker, kicker, pyramide) er ekte 3D-modeller laget i **Blender** av `tools/blender/build_kit.py`. Skriptet leser de nøyaktige målene fra spillet (`tools/blender/layout.json`), og modellene får avrundede kanter, stålkant (coping), vinkeljern, stolper med fotplater, stålplater der rampene møter bakken og bakt skygge (ambient occlusion). Kollisjonen bygges fortsatt fra koden, så fysikken er nøyaktig lik. Modellen erstatter bare utseendet (`applyKit` i `src/park.js`).

Endrer du et element i `src/park.js`, bygg modellene på nytt:

```bash
pip install bpy            # eller bruk en installert Blender 4.2+
npm run build && npm run kit
```

| Fil | Innhold |
|---|---|
| `src/assets/park-kit.glb` | Modellene som spillet laster |
| `assets/unreal/park-kit.fbx` | Samme modeller for en Unreal-versjon |
| `src/assets/props.glb` | Trær, busker, møbler, lysmaster og paviljong laget i Meshy, pakket av `tools/blender/pack_props.py` |
| `src/assets/skater.glb` | Rytteren (Meshy), vektet til de fysiske kroppsdelene av `tools/blender/rig_skater.py` |
| `assets/unreal/skater.fbx` | Rytteren med skjelett for Unreal |
| `assets/unreal/props.fbx` | De samme modellene for Unreal |
| `assets/meshy/tasks.json` | Oppgave-ID-ene i Meshy (originalene i full oppløsning) |

## Bidra og lisens

Physics Skate er et community-prosjekt: forslag, feilrapporter og pull requests er velkomne. Les [CONTRIBUTING.md](CONTRIBUTING.md) først. Alle pull requests kjøres gjennom testsuiten automatisk.

Koden er **synlig, men ikke åpen kildekode**. Se [LICENSE](LICENSE): du kan spille, kjøre spillet lokalt og lage en fork for å bidra, men ikke legge ut eller selge din egen versjon. Det offisielle spillet ligger på **https://lordm8yt.github.io/physics-skate/**.
