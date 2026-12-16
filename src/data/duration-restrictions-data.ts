import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import type { DurationRestrictionProps } from "@/lib/duration-restrictions";

export const durationRestrictionsData: FeatureCollection<
  Polygon | MultiPolygon,
  DurationRestrictionProps
> = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: {
        id: "stationsplein",
        name: "Stationsplein",
        zone: "1",
        maxMinutes: 30,
        progressiveFromYear: 2027,
        source: "Stationsplein, 30 min per aanmelding in 2026, progressief tarief vanaf 2027",
        sourceUrl: "https://lokaleregelgeving.overheid.nl/CVDR766969",
        progressiveSourceUrl:
          "https://enschede.bestuurlijkeinformatie.nl/Document/LoadAgendaItemDocument/697612ed-de99-48bc-a193-865cd9903f75?agendaItemId=552742df-37bb-4cd1-a311-66a1003d5297",
        geometryNote: "RDW/NPR 153, gebied 010301. De bebording per parkeervak blijft leidend.",
        geometryUrl: "https://opendata.rdw.nl/resource/nsk3-v9n7.json?areamanagerid=153&areaid=010301",
      },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [6.890789082, 52.222553853],
            [6.892695338, 52.222733866],
            [6.892865878, 52.222274595],
            [6.891022715, 52.22195873],
            [6.890789082, 52.222553853],
          ],
        ],
      },
    },
  ],
};
