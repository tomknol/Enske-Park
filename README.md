# Enske Park

Kaart van de parkeerzones in Enschede: zie waar de zones zitten, plus live parkeerstatus op basis van je locatie, tarieven, countdown, kosteninschatting, garages en een zoekfunctie voor adressen en garages.

**Productie:** [www.enskepark.nl](https://www.enskepark.nl)

Geen accounts, geen database. GPS en zone-bepaling blijven in de browser.

---

## Wat de app doet

Het statuspaneel toont de locatie, zone en huidige parkeerregel. Op een telefoon in portretstand staat het kostenpaneel onderaan. Op lage liggende schermen staan beide panelen links van de prijslabels.

### Status en kosten vergelijken

- In een betaalzone zie je tot wanneer je moet betalen, het uurtarief en eventuele bijzondere straatregels. Tijdens gratis uren zie je wanneer betaald parkeren hervat en hoeveel tijd je nog hebt. Het pijltje opent de reguliere betaaltijden.
- Buiten een betaalzone toont de app wat er op de gemeentelijke kaart staat. Borden ter plaatse blijven leidend.
- Tik op een betaalzone, zoek een adres of kies een garage om de geschatte kosten te zien. Bij je GPS-positie open je de vergelijking zelf. Kies 30 minuten, 1, 2 of 3 uur. Via het tijdvak kun je ook tot 18.00 uur rekenen.
- Bij straatparkeren vergelijkt de app met de goedkoopste geschikte garage binnen 750 meter hemelsbreed. Bij dezelfde prijs wint de dichtstbijzijnde garage. De app slaat bekende sluitingen en volle garages over. Als de bezetting onbekend is, blijft een prijsvergelijking mogelijk.
- Tik op een kaartprijs of de andere optie in het kostenpaneel om te wisselen. De parkeerduur blijft gelijk. De bedragen zijn schattingen op basis van uurtarieven, dag- en nachtmaxima en bekende voorwaarden. De [gemeente](https://www.enschede.nl/parkeertarieven-en-parkeerlocaties) rekent in garages af in stappen van € 0,50.
- Met **Route** kies je Apple Kaarten of Google Maps. De link geeft alleen het gekozen punt als bestemming door. De navigatie-app bepaalt het vertrekpunt.

### Context in hetzelfde paneel

| Context | Hoe |
| --- | --- |
| **Live GPS** | “Je locatie” zodra je positie bekend is |
| **Zone** | Tik op de kaart voor de parkeerregels op dat punt |
| **Punt buiten zone** | Tik op een leeg kaartgebied voor de status van de gekozen locatie |
| **Hover** | Op de computer verschijnt een tijdelijk voorbeeld bij “Op de kaart” |
| **Zoeken** | De zes garages worden lokaal gefilterd. Enter of het vergrootglas zoekt een adres in Enschede. Kies een resultaat met de pijltjestoetsen en Enter of tik op de naam. |
| **Garage** | Tik op de blauwe markering of zoek een garage. Een getal geeft het aantal vrije plaatsen aan. Een actuele sluitingsmelding krijgt voorrang op de telling. Na vijf minuten of bij een mislukte verversing wordt dit weer **P** en toont het paneel het tarief en “Bezetting onbekend”. |
| **Stadserf** | Tik in de voetgangerszone · `STADSERF` + venstertijd of ontheffing. Gaat vóór Zone 1. |
| **Toegang Stadserf** | Tik op een magenta openingsmarker op de grens · straat + in-/uitgang + dezelfde venstertijd/ontheffing |
| **Info** | Info-knop |

✕ sluit de selectie. De locatieknop centreert de kaart op je GPS-positie. Ook zonder GPS kun je de kaart en de zoekfunctie gebruiken.

### Kaartlagen (visuele prioriteit)

1. GPS-positie  
2. Huidige zone (highlight)  
3. Betaalzones + zone-nummers  
4. **Autoluwe binnenstad / stadserf** (zachte paarse tint + magenta stippellijn — tikbaar binnengebied)  
5. **Stadserf-toegangen** (compacte magenta markeringen op de grens, zichtbaar vanaf zoomniveau 15,3 en met straatnamen vanaf 16,25)
6. Garages (**P** / **184** / **VOL**)
7. Vergunningzones (rustig)  
8. Zoek-bestemming (gele pin)

Attributie linksonder: © OpenStreetMap · OpenFreeMap.

### Straattarieven en tijden

De app kiest het tarief op basis van de datum in **Europe/Amsterdam**. Zie [2026](https://lokaleregelgeving.overheid.nl/CVDR746130/1), [2027](https://lokaleregelgeving.overheid.nl/CVDR771295/1) en `src/lib/tariffs.ts`.

| Zones | Per uur in 2026 | Basis per uur in 2027 | Betaald op gewone dagen |
| --- | --- | --- | --- |
| 1, 1B | € 3,85 | € 3,90 | ma–za 09:00–23:00, zo 13:00–23:00 |
| 2 t/m 8 | € 3,45 | € 3,50 | ma–za 09:00–19:00, zo 13:00–19:00 |

De app gebruikt de laatst bekende tarieven totdat een nieuw jaar is geverifieerd. De maandcontrole signaleert een ontbrekend tariefjaar.

### Nederlandse feestdagen (Enschede)

Expliciet in `src/lib/holidays-nl.ts` + `src/lib/parking-schedule.ts`:

**Hele dag gratis:** Nieuwjaar, Eerste Paasdag, Eerste Pinksterdag, Eerste Kerstdag.

**Zondagschema (niet hele dag gratis):** Goede Vrijdag, Tweede Paasdag, Koningsdag, Bevrijdingsdag, Hemelvaart, Tweede Pinksterdag, Tweede Kerstdag.

Status, countdown, kosteninschatting en `tot`/`vanaf` gebruiken dezelfde regels.

### Bijzondere straatregels

De schatter gebruikt voor Stationsplein [RDW-gebied 010301](https://opendata.rdw.nl/resource/nsk3-v9n7.json?areamanagerid=153&areaid=010301) in `src/data/duration-restrictions-data.ts`. Binnen de Stadserfgrens gelden de toegangsregels. In [2026](https://lokaleregelgeving.overheid.nl/CVDR766969) geldt op Stationsplein een aanmeldduur van 30 minuten. Vanaf januari 2027 rekent de schatter er na twee betaalde uren € 5,80 per uur.

Voor andere [aangewezen straatdelen in 2027](https://enschede.bestuurlijkeinformatie.nl/Document/LoadAgendaItemDocument/697612ed-de99-48bc-a193-865cd9903f75?agendaItemId=552742df-37bb-4cd1-a311-66a1003d5297) ontbreken gecontroleerde grenzen in de app. Elders in zone 1 en 1B toont de schatter bij meer dan twee betaalde uren het basistarief met een waarschuwing. Afwijkende dagmaxima en andere lokale aanmeldtermijnen kunnen de uitkomst beïnvloeden.

### Stadserf / voetgangerszone binnenstad

Regels: `src/lib/stadserf.ts` (leges jaarlijks bijwerken). Geometrie: `src/data/stadserf-boundary-data.ts`.

Bron: [Toegang en parkeren binnenstad](https://www.enschede.nl/toegang-en-parkeren-binnenstad).

- Zonder ontheffing: **07:00–11:00** (Europe/Amsterdam) alleen **laden/lossen** — geen gratis parkeren
- Daarbuiten: **ontheffing** vereist. Dagontheffing toegang **€ 17,25** in 2026 en [**€ 19,15** in 2027](https://lokaleregelgeving.overheid.nl/CVDR771188/1), 30 uur geldig (00:00–06:00 de volgende ochtend)
- Deze ontheffing geeft **geen parkeerrecht**
- Voertuigopeningen: `src/data/stadserf-access-points-data.ts` — punten liggen op de grens (OSM-straat ∩ ring), richting uit de gemeentelijke toegangskaart / bebording 2025

Bij GPS, kaartselectie en adreszoeken heeft het Stadserf voorrang op zone 1.

### Garages

Tarieven staan in `src/lib/garage-tariffs.ts`. De [gemeentelijke tabel voor 2027](https://enschede.bestuurlijkeinformatie.nl/Document/LoadAgendaItemDocument/2f9fe0e3-a70e-4f6f-9712-963912248071?agendaItemId=732e95f9-398a-421b-92d7-289faecc065b) bevestigt geen dagmaximum voor Mooienhof. Vanaf januari 2027 laat de app dit bedrag daarom weg.

### Duitse feestdag

Hint NRW/Niedersachsen (`holidays-de.ts`). Bij Duitse feestdag + ≥2 live drukke centrumgarages: “Extra druk in centrum”.

---

## API’s

| Route | Functie |
| --- | --- |
| `GET /api/zones` | Gemeente ArcGIS → GeoJSON |
| `GET /api/garages` | RDW / Nationaal Parkeerregister. Vrije plaatsen alleen bij een telling jonger dan 5 minuten |
| `GET /api/geocode` | Nominatim-proxy op expliciet verzoek, beperkt tot Enschede |
| `GET /api/overlays` | Straatregels en Stadserf als GeoJSON |

---

## Technische stack

Next.js 16 · React 19 · TypeScript · Tailwind v4 · MapLibre 6 · Turf · date-fns-tz · Vitest · Playwright.

---

## Projectstructuur (kern)

```
src/
├── app/api/          # zones, garages, geocode, overlays
├── components/       # enske-park-app, parking-map, parking-context-panel, map-search-control
├── data/             # duration-restrictions-data, stadserf-boundary-data, stadserf-access-points-data
├── lib/
│   ├── tariffs.ts / garage-tariffs.ts
│   ├── holidays-nl.ts / holidays-de.ts
│   ├── parking-schedule.ts
│   ├── parking-status.ts
│   ├── parking-cost-estimator.ts
│   ├── duration-restrictions.ts
│   ├── garages.ts / stadserf.ts
│   └── panel-context.ts
```

---

## Setup

```bash
npm install
npm run dev
```

```bash
npm test
npm run lint
npx playwright install chromium --only-shell
npm run test:e2e  # Chromium op desktop en geëmuleerde Pixel 7
npm run build
```

Playwright start of hergebruikt de lokale server op poort 3001. Via `PLAYWRIGHT_BASE_URL` kan een al draaiende server worden getest. De tests simuleren GPS, klok, kaartstijl en externe API’s.

Met `NEXT_PUBLIC_MAP_STYLE_URL` en `NOMINATIM_SEARCH_URL` zijn de kaartstijl en adresdienst instelbaar. De proxy bewaart maximaal 128 zoekopdrachten gedurende 24 uur in het geheugen. Voor de [publieke Nominatim-dienst](https://operations.osmfoundation.org/policies/nominatim/) geldt maximaal één verzoek per seconde voor de hele app. De ingebouwde limiet werkt per serverproces. Gebruik bij meerdere instanties een gedeelde limiet of een eigen zoekdienst.

---

## Onderhoud

1. **Tarieven/tijden:** `tariffs.ts` (straat) en `garage-tariffs.ts` (gemeentelijke garages)  
2. **Feestdagen:** `holidays-nl.ts` (soorten blijven leidend)  
3. **Straatregels** in `duration-restrictions-data.ts` met bronvermelding.
4. **Stadserf:** `stadserf.ts` (venstertijd + € dagontheffing), `stadserf-boundary-data.ts` (NDW `ZE Enschede`-polygoon) en `stadserf-access-points-data.ts` (voertuigopeningen op de grens).  
5. **Garages:** `npr-garages.ts` (Enschede-faciliteiten 153_HEEK, 153_IRE, 153_MOO, 153_STAT, 153_HERM, 153_BROU) en `garages.ts`. Bron tarieven: [Parkeertarieven en parkeerlocaties](https://www.enschede.nl/parkeertarieven-en-parkeerlocaties)  

---

## Disclaimer

Onofficieel hulpmiddel op basis van open data. Geen gemeente-app. **Borden en officiële aanwijzingen ter plaatse zijn leidend.** GPS blijft in de browser.

Versie: `package.json` → `version`.
