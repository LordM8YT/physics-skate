# Bidra til Physics Skate

Takk for at du vil hjelpe! Physics Skate er et community-prosjekt: alle kan foreslå endringer, men spillet publiseres bare herfra. Les [LICENSE](LICENSE) før du bidrar. Kort sagt: du kan forke for å lage pull requests, men ikke legge ut din egen versjon. Det du bidrar med kan brukes i spillet.

*English: Contributions are welcome. Issues and pull requests may be written in English or Norwegian.*

## Grunnregelen

**Ingen ferdiglagde trikse-animasjoner. Fysikken er gameplayet.** Triks skal komme fra krefter, rotasjon og kontakt, ikke fra animasjoner som spilles av. Bidrag som bryter med dette blir ikke tatt inn.

## Kom i gang

```bash
npm install
npm run dev        # http://localhost:5173
```

Se [README.md](README.md) for hvordan koden er bygget opp, og [CONTROLS.md](CONTROLS.md) for kontrollene.

## Tester

Fysikken er følsom: en liten endring i én konstant kan ødelegge ollies, grinds eller landinger et helt annet sted. Derfor finnes det en testsuite som kjører spillet i en nettleser uten skjerm og sjekker at triks, grinds, balanse og park-elementer fortsatt fungerer.

```bash
pip install playwright && python -m playwright install chromium
npm run build
npm test           # alle testene (tar en stund)
tests/run.sh tests/grind.py   # én test
```

Alle testene kjøres automatisk på hver pull request. **En pull request må bestå testene før den kan tas inn.** Hvis du med vilje endrer oppførsel (f.eks. høyere ollie), forklar hvorfor og oppdater testen.

## Slik sender du inn en endring

1. Lag en fork og en egen branch (`fiks-grind-ende`, `ny-bowl`).
2. Hold endringen liten og avgrenset: én ting per pull request.
3. Kjør testene lokalt.
4. Beskriv **hva** du endret og **hvordan du testet det**, gjerne med en kort video eller GIF for ting som merkes i spillet.
5. Endrer du fysikk-konstanter i `src/config.js`, skriv hvilke verdier du prøvde og hvorfor.

## Kodestil

- Vanlig JavaScript (ES-moduler), ingen rammeverk utover Three.js og Rapier.
- Fysikk-tall hører hjemme i `src/config.js`, ikke spredt rundt i koden.
- Nye park-elementer bygges i `src/park.js` med trimesh-kollidere (se de eksisterende hjelpefunksjonene), og bør få en test i `tests/park_features.py`.
- Tenk på mobil: ting skal gå bra på en vanlig telefon (se `tests/perf.py`).
- Kommentarer på norsk eller engelsk er begge greit.

## Feil og forslag

Bruk malene under **Issues**: feilrapport, forslag eller nytt park-element. For feil hjelper det mye å si hvilken enhet og nettleser du brukte, og hva du gjorde rett før.

## Oppførsel

Vær grei. Kritikk av kode er velkommen, kritikk av personer er det ikke.
