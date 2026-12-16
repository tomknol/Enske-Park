---
name: enske-park-data-check
description: Controleer de parkeerdata van Enske Park in Enschede bij periodiek onderhoud, een nieuw tariefjaar of twijfel over straat- en garagetarieven, feestdagen, zonegrenzen, Stadserf of actuele RDW-bezetting. Vergelijk bron, ingangsdatum en appgedrag en rapporteer afwijkingen.
---

# Parkeerdata van Enske Park controleren

Bepaal de peildatum in `Europe/Amsterdam`. Gebruik bij een reguliere controle vandaag en signaleer ook al vastgestelde toekomstige wijzigingen. Houd de controle alleen-lezen, tenzij de gebruiker ook om aanpassingen vraagt. Gebruik openbare gegevens zonder gebruikerslocaties.

## Gegevens verzamelen

Voer vanuit de projectroot de relevante controles uit. Bij de maandcontrole horen beide opdrachten en de bronvergelijking hieronder.

```sh
TZ=Europe/Amsterdam node_modules/.bin/vite-node --config vitest.config.ts .agents/skills/enske-park-data-check/scripts/check-data.ts --live
npm test
```

- De helper gebruikt de projectafhankelijkheden uit `package-lock.json`. Zonder `--live` leest hij alleen de app. Gebruik bijvoorbeeld `--year=2027` voor de feestdagen, straatregels en tarieven van straatparkeren, garages en Stadserf in dat jaar. Als het tariefjaar afwijkt van het peiljaar, controleer dan welke tarieventabel nog ontbreekt. Live bronnen geven altijd de stand van nu.
- De helper leest geconfigureerde tarieven, tijden en feestdagen, toetst de eerstvolgende betaalstart vóór gratis dagen en bevraagt met `--live` ArcGIS en RDW. Exitcode 1 met regels die beginnen met ‘Controleer’ betekent dat er aandachtspunten zijn. Lees de hele uitvoer en voer de overige controles ook uit. Benoem een mislukte bron of opdracht apart.
- Zoek bedragen en besluiten zelf op bij de primaire bronnen. Een geslaagde test bevestigt alleen het geteste gedrag. Als de helper ontbreekt of niet draait, vergelijk de bronbestanden en openbare gegevens rechtstreeks.

## Bronvergelijking

1. **Straatparkeren en feestdagen.** Vergelijk de [gemeentelijke tarieven](https://www.enschede.nl/parkeertarieven-en-parkeerlocaties) met de voor de peildatum geldige [lokale regelgeving](https://lokaleregelgeving.overheid.nl/). Zoek op ‘Verordening parkeerbelastingen Enschede’ en ‘Aanwijzingsbesluit parkeren’ inclusief wijzigingen, tarieventabel en kaart. Controleer geldigheid en opvolgers van bijvoorbeeld de [verordening 2027](https://lokaleregelgeving.overheid.nl/CVDR771295/1), het [aanwijzingsbesluit september 2026](https://lokaleregelgeving.overheid.nl/CVDR766969) en het [aanwijzingsbesluit 2027](https://enschede.bestuurlijkeinformatie.nl/Document/LoadAgendaItemDocument/697612ed-de99-48bc-a193-865cd9903f75?agendaItemId=552742df-37bb-4cd1-a311-66a1003d5297). Onderscheid tariefgebieden, vergunningzones, straatdelen, staffels, dagmaxima en maximale aanmeldduur. Controleer `src/lib/tariffs.ts`, `parking-schedule.ts`, `holidays-nl.ts`, `parking-status.ts`, `parking-cost-estimator.ts` en `src/data/duration-restrictions-data.ts`. Test ook de jaarwisseling, verplaatste Koningsdag en het verschil tussen gratis dagen en zondagschema. Duitse feestdagen beïnvloeden alleen de druktehint. Controleer op Stationsplein de overgang van de maximale aanmeldduur in 2026 naar het hogere tarief na twee uur in 2027. Vergelijk ook de andere aangewezen straatdelen met de beschikbare geometrie.
2. **Kaart.** Raadpleeg de [ArcGIS-lagen](https://geoportaal.enschede.nl/arcgis/rest/services/Parkeren_Parkeervergunningzones/MapServer) en `src/app/api/zones/route.ts`. Laag 0 bevat vergunninghoudersstraten, laag 1 levert de zonecodes die de app voor betaald parkeren gebruikt. Toets de koppeling aan de officiële tariefkaart. Vergelijk met [de referentiemeting](references/arcgis.json). De helper vergelijkt per vlak de getrimde straatnaam of zonecode en een verkorte SHA-256 van de GeoJSON-geometrie. Eén zone kan meerdere vlakken hebben. Controleer bij verschil ook puntvolgorde, afronding en echte grenswijzigingen. Meld onbekende codes als risico op een fout tarief of onterechte gratis-status in `src/lib/zones.ts` en `parking-status.ts`. Vernieuw de referentie alleen na inhoudelijke verificatie en een verzoek om bij te werken.
3. **Garages.** Vergelijk de gemeentelijke tarieven en besluiten per garage, zoals de [tarieventabel 2027](https://enschede.bestuurlijkeinformatie.nl/Document/LoadAgendaItemDocument/2f9fe0e3-a70e-4f6f-9712-963912248071?agendaItemId=732e95f9-398a-421b-92d7-289faecc065b), met `src/lib/garage-tariffs.ts`, inclusief dag, nacht, maxima, gratis uren en weekendtoegang. Bij `dayMaxEur: null` ontbreekt een bevestigd dagmaximum. Controleer dit apart voor Mooienhof in 2027. Controleer de UUID’s uit `src/lib/npr-garages.ts` in de [RDW-index](https://npropendata.rdw.nl/parkingdata/v2). Onderscheid geen openbare feed, onbereikbare bron en oude of ongeldige telling. Gebruik de meettijd en de grenzen uit `src/lib/garages.ts`. Bij onbekende bezetting blijft het tarief zichtbaar, zonder claim over vrije plaatsen. Vergelijk bij afwijkingen ook `src/app/api/garages/route.ts`, kaart en geopend paneel na verversing.
4. **Stadserf.** Vergelijk [toegang en parkeren](https://www.enschede.nl/toegang-en-parkeren-binnenstad), de geldende beleidsregel en de legesverordening voor het jaar (bijvoorbeeld [2027, onderdeel 1.35.d.1](https://lokaleregelgeving.overheid.nl/CVDR771188/1)) met `src/lib/stadserf.ts`. Scheid laden en lossen, toegang, geldigheidsduur en parkeerrecht. Controleer de geometrie en rijrichtingen in `src/data/stadserf-*-data.ts` met de gemeentelijke toegangskaart, [zonebeschrijving](https://www.enschede.nl/zero-emissiezone) en [NDW-geometrie](https://data.ndw.nu/api/rest/static-road-data/emission-zones/v1/map) voor ‘ZE Enschede’.

## Resultaat

Rapporteer kort in het Nederlands. Begin met wat voor gebruikers nu afwijkt, gevolgd door vastgestelde wijzigingen met ingangsdatum en wat nog onzeker is. Vermeld per bevinding bronlink, waarde in de app, relevante bestandslocatie en aanbevolen actie. Benoem peildatum, tijd van live metingen en testresultaat. Maak bij herhaling onderscheid tussen nieuwe en eerder gemelde afwijkingen als het vorige rapport beschikbaar is.
