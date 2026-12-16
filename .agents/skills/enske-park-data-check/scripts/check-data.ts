import { createHash } from "node:crypto";
import { parseArgs } from "node:util";
import { format } from "date-fns";
import { durationRestrictionsData } from "@/data/duration-restrictions-data";
import { streetRuleFor } from "@/lib/duration-restrictions";
import { garageTariffForId } from "@/lib/garage-tariffs";
import { garageCountIsFresh } from "@/lib/garages";
import { nlHolidaysForYear } from "@/lib/holidays-nl";
import {
  ENSCHEDE_GARAGES,
  matchNprFacility,
  preferredNprUrl,
  resolveEnschedeGarage,
  type NprIndexFacility,
} from "@/lib/npr-garages";
import { isWithinPaidWindow, nextPaidStart } from "@/lib/parking-schedule";
import { STADSERF, isPointInStadserf, stadserfDayPermitEur } from "@/lib/stadserf";
import { hourlyRateEur, normalizeZoneId, paidScheduleForZone, tariffYearFor } from "@/lib/tariffs";
import baseline from "../references/arcgis.json";

const arcgis = "https://geoportaal.enschede.nl/arcgis/rest/services/Parkeren_Parkeervergunningzones/MapServer";
const npr = "https://npropendata.rdw.nl/parkingdata/v2";
const { values } = parseArgs({ options: { live: { type: "boolean" }, year: { type: "string" } } });
const year = Number(values.year ?? new Intl.DateTimeFormat("nl-NL", {
  year: "numeric", timeZone: "Europe/Amsterdam",
}).format());
if (!Number.isInteger(year) || year < 1000 || year > 9999) throw new Error("Gebruik --year=JJJJ");

function warn(message: string) {
  console.warn("Controleer —", message);
  process.exitCode = 1;
}

const tariffYear = tariffYearFor(year);
const referenceDate = new Date(Date.UTC(year, 0, 1, 12));
console.log("Peiljaar", year, "· tariefjaar app", tariffYear);
if (year !== tariffYear) warn("Het tariefjaar verschilt van het peiljaar.");
for (const zone of ["1", "1B", "2", "3", "4", "5", "6", "7", "8"] as const) {
  console.log("Zone", zone, hourlyRateEur(zone, year), "EUR/u", JSON.stringify(paidScheduleForZone(zone)));
}
const point = [6.8918, 52.22261] as const;
if (isPointInStadserf(...point)) warn("Controlepunt Stationsplein valt op het Stadserf.");
const stationsplein = streetRuleFor("1", year, ...point);
if (stationsplein?.label) console.log("Stationsplein", stationsplein.label);
else warn("Geen specifieke parkeerregel op het controlepunt van Stationsplein.");

console.log("Stadserf", stadserfDayPermitEur(referenceDate), "EUR", STADSERF.accessStartHour, "tot", STADSERF.accessEndHour, "uur");
for (const garage of ENSCHEDE_GARAGES) {
  const tariff = garageTariffForId(garage.id, referenceDate);
  if (!tariff) warn("Geen garagetarief voor " + garage.facilityCode);
  else console.log(garage.facilityCode, JSON.stringify(tariff));
}

// De planningsfuncties werken met lokale kalenderdagen.
for (const holiday of nlHolidaysForYear(year).sort((a, b) => +a.date - +b.date)) {
  console.log(format(holiday.date, "yyyy-MM-dd"), holiday.label, holiday.kind);
  if (holiday.kind !== "full_free") continue;
  const before = new Date(year, holiday.date.getMonth(), holiday.date.getDate() - 1, 23, 59);
  for (const zone of ["1", "2"] as const) {
    const next = nextPaidStart(zone, before);
    if (next <= before || !isWithinPaidWindow(zone, next)) {
      const stamp = "yyyy-MM-dd HH:mm";
      warn(`Zone ${zone} op ${format(before, stamp)} meldt een ongeldige betaalstart op ${format(next, stamp)}`);
    }
  }
}

async function get(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(12000), redirect: "error" });
  if (!response.ok) throw new Error(`HTTP ${response.status} bij ${url}`);
  return response;
}

async function checkLayer(layer: "0" | "1") {
  const url = `${arcgis}/${layer}/query?where=1%3D1&outFields=*&outSR=4326&f=geojson`;
  const data = await (await get(url)).json();
  if (data.type !== "FeatureCollection" || !data.features?.length ||
      data.exceededTransferLimit || data.properties?.exceededTransferLimit) {
    throw new Error("Lege of onvolledige GeoJSON");
  }
  const fingerprints: string[] = [];
  for (const { properties, geometry } of data.features) {
    const name = (layer === "0" ? properties?.STRAAT : properties?.ZONE)?.trim();
    if (!name || !["Polygon", "MultiPolygon"].includes(geometry?.type) || !geometry.coordinates?.length) {
      throw new Error("Controleer de velden en geometrie van de laag");
    }
    if (layer === "1" && normalizeZoneId(name) !== name.toUpperCase()) warn("Onbekende zonecode " + name);
    const hash = createHash("sha256").update(JSON.stringify(geometry)).digest("hex").slice(0, 16);
    fingerprints.push(name + " " + hash);
  }
  fingerprints.sort();
  console.log("ArcGIS", layer, url, fingerprints);
  if (JSON.stringify(fingerprints) !== JSON.stringify(baseline[layer])) {
    warn(`Laag ${layer} wijkt af van ${baseline.checked}. Vergelijk namen en vorm per polygoon.`);
  }
}

async function check(label: string, run: () => Promise<void>) {
  try {
    await run();
  } catch (error) {
    warn(label + " niet verifieerbaar — " + (error instanceof Error ? error.message : String(error)));
  }
}

async function checkStationsplein() {
  const url = "https://opendata.rdw.nl/resource/nsk3-v9n7.json?areamanagerid=153&areaid=010301";
  const area = durationRestrictionsData.features.find((f) => f.properties.id === "stationsplein");
  const rows = await (await get(url)).json();
  const active = rows.find((row: { startdatearea: string; enddatearea: string }) =>
    Number(row.startdatearea.slice(0, 4)) <= year && Number(row.enddatearea.slice(0, 4)) >= year,
  );
  if (!active || area?.geometry.type !== "Polygon") throw new Error("RDW-gebied 010301 ontbreekt");
  const ring = area.geometry.coordinates[0].map((pair) => pair.join(" ")).join(", ");
  if (active.areageometryastext !== `POLYGON ((${ring}))`) warn("Controleer de RDW-grens van Stationsplein (010301).");
  else console.log("Stationsplein RDW-gebied 010301 ongewijzigd");
}

async function checkGarages() {
  const { ParkingFacilities } = await (await get(npr)).json();
  if (!Array.isArray(ParkingFacilities) || !ParkingFacilities.length) throw new Error("Geen RDW-index");
  for (const catalog of ENSCHEDE_GARAGES) {
    await check(catalog.facilityCode, async () => {
      const entry = matchNprFacility<NprIndexFacility>(ParkingFacilities, catalog.id);
      if (!entry) throw new Error("UUID ontbreekt in RDW-index");
      if (entry.limitedAccess || !entry.dynamicDataUrl) {
        console.log(catalog.facilityCode, "geen openbare telling via de index");
        return;
      }
      const url = preferredNprUrl(entry.dynamicDataUrl);
      if (url !== `${npr}/dynamic/${catalog.id}`) throw new Error("Controleer gewijzigd RDW-adres");
      let staticPayload = null;
      if (entry.staticDataUrl) {
        const staticUrl = preferredNprUrl(entry.staticDataUrl);
        if (staticUrl !== `${npr}/static/${catalog.id}`) throw new Error("Controleer gewijzigd RDW-adres");
        staticPayload = await (await get(staticUrl)).text();
      }
      const dynamicPayload = await (await get(url)).text();
      const reading = resolveEnschedeGarage({ catalog, dynamicPayload, staticPayload });
      const updated = reading.updatedAt == null ? "geen tijdstip" : new Date(reading.updatedAt).toISOString();
      console.log(catalog.facilityCode, url, updated, reading.live ? reading.freeSpaces + " vrij" : "onbekend");
      if (!reading.live) {
        const stale = reading.updatedAt != null && !garageCountIsFresh(reading.updatedAt);
        warn(catalog.facilityCode + (stale ? " — tijdstip buiten livevenster" : " — ongeldige of ontbrekende telling"));
      }
    });
  }
}

if (values.live) {
  console.log("Broncontrole", new Date().toISOString());
  await check("Vergunninghouders", () => checkLayer("0"));
  await check("Parkeerzones", () => checkLayer("1"));
  await check("Stationsplein", checkStationsplein);
  await check("RDW", checkGarages);
}
