import { formatInTimeZone } from "date-fns-tz";
import {
  currentGarageHourlyEur,
  garageTariffForId,
  isGarageDayWindow,
  type GarageTariff,
} from "@/lib/garage-tariffs";
import { formatEuro } from "@/lib/tariffs";

/** A dynamic count older than this is not shown as live. */
export const GARAGE_FRESH_MS = 5 * 60 * 1000;

export type GarageOccupancyLevel = "plenty" | "busy" | "full" | "unknown";

export type GarageMarkerData = {
  id: string;
  label: string;
  shortLabel: string;
  lat: number | null;
  lon: number | null;
  vacant: number | null;
  capacity: number | null;
  live: boolean;
  isOpen?: boolean | null;
  level: GarageOccupancyLevel;
  lastUpdated: number | null;
};

export function garageCountIsFresh(updatedAt: number | null, now = Date.now()): boolean {
  if (updatedAt == null || !Number.isFinite(updatedAt)) return false;
  const age = now - updatedAt;
  return age >= -60_000 && age <= GARAGE_FRESH_MS;
}

/** First instant a live count is too old, even if the next poll is still pending. */
export function nextGarageExpiry(garages: readonly GarageMarkerData[]): number | null {
  let first = Infinity;
  for (const garage of garages) {
    if (garage.live && garage.lastUpdated != null) {
      first = Math.min(first, garage.lastUpdated + GARAGE_FRESH_MS + 1);
    }
  }
  return Number.isFinite(first) ? first : null;
}

export function occupancyLevel(
  vacant: number | null,
  capacity: number | null,
  full: boolean | null,
): GarageOccupancyLevel {
  if (vacant === 0 || (full === true && vacant == null)) return "full";
  if (vacant == null || capacity == null || capacity <= 0 || vacant > capacity) return "unknown";
  if (vacant / capacity <= 0.25) return "busy";
  return "plenty";
}

/** Marker text. The number is free spaces, and only when that count is live. */
export function garageMarkerText(freeSpaces: number | null, live: boolean): string {
  if (!live || freeSpaces == null) return "P";
  if (freeSpaces === 0) return "P VOL";
  return `P ${freeSpaces}`;
}

export function formatGarageMarkerLabel(
  level: GarageOccupancyLevel,
  vacant: number | null,
): string {
  return garageMarkerText(vacant, level !== "unknown");
}

export function presentGarageOccupancy(
  garage: GarageMarkerData,
  now = Date.now(),
): GarageMarkerData {
  const countIsUsable =
    garage.live &&
    garage.vacant != null &&
    Number.isInteger(garage.vacant) &&
    garage.vacant >= 0 &&
    garageCountIsFresh(garage.lastUpdated, now) &&
    (garage.capacity == null || garage.vacant <= garage.capacity);

  if (!countIsUsable) {
    return clearGarageLive(garage);
  }

  return {
    ...garage,
    live: true,
    level: occupancyLevel(garage.vacant, garage.capacity, garage.vacant === 0),
  };
}

export function clearGarageLive(garage: GarageMarkerData): GarageMarkerData {
  return { ...garage, vacant: null, live: false, isOpen: null, level: "unknown" };
}

function readApiNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function readApiInt(value: unknown): number | null {
  const n = readApiNumber(value);
  if (n == null || !Number.isInteger(n)) return null;
  return n;
}

/** Accepts the `/api/garages` record and drops any count that is no longer fresh. */
export function garageFromApi(raw: unknown, now = Date.now()): GarageMarkerData | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const id = typeof row.id === "string" ? row.id : null;
  const label =
    typeof row.label === "string"
      ? row.label
      : typeof row.name === "string"
        ? row.name
        : null;
  const shortLabel = typeof row.shortLabel === "string" ? row.shortLabel : null;
  if (!id || !label || !shortLabel) return null;

  const lat = readApiNumber(row.latitude ?? row.lat);
  const lon = readApiNumber(row.longitude ?? row.lon);

  return presentGarageOccupancy(
    {
      id,
      label,
      shortLabel,
      lat,
      lon,
      vacant: readApiInt(row.freeSpaces ?? row.vacant),
      capacity: readApiInt(row.capacity),
      live: row.live === true,
      isOpen: typeof row.isOpen === "boolean" ? row.isOpen : null,
      level: "unknown",
      lastUpdated: readApiNumber(row.updatedAt ?? row.lastUpdated),
    },
    now,
  );
}

/** Keep the garage and its tariff if a refresh omits or fails to read its row. */
export function refreshGarages(
  current: readonly GarageMarkerData[],
  rows: readonly unknown[],
  now: number,
): GarageMarkerData[] {
  const updates = new Map<string, GarageMarkerData>();
  for (const row of rows) {
    const garage = garageFromApi(row, now);
    if (garage) updates.set(garage.id, garage);
  }
  return current.map((garage) => {
    const update = updates.get(garage.id);
    if (!update) return clearGarageLive(garage);
    if (update.lat == null || update.lon == null) {
      return { ...update, lat: garage.lat, lon: garage.lon };
    }
    return update;
  });
}

function garageConditions(tariff: GarageTariff): string[] {
  const notes: string[] = [];
  if (tariff.freeHours > 0) {
    notes.push(
      tariff.freeHours === 1
        ? "Eerste uur gratis"
        : `Eerste ${tariff.freeHours} uur gratis`,
    );
  }
  if (tariff.weekendOnly) notes.push("Alleen za–zo");
  return notes;
}

function garageTariffNotes(tariff: GarageTariff, now: Date): string[] {
  const notes = garageConditions(tariff);
  if (isGarageDayWindow(now)) {
    if (tariff.dayMaxEur != null) notes.push(`Max. € ${formatEuro(tariff.dayMaxEur)}/dag`);
  } else {
    notes.push(`Avond max. € ${formatEuro(tariff.nightMaxEur)}`);
  }
  return notes;
}

export function garageSearchNote(id: string, now?: Date) {
  const tariff = garageTariffForId(id, now);
  return tariff ? garageConditions(tariff).join(" · ") : "";
}

export function garagePanelDetails(garage: GarageMarkerData, now = new Date()) {
  const tariff = garageTariffForId(garage.id, now);
  const notes = tariff ? garageTariffNotes(tariff, now) : [];
  if (!garage.live || garage.vacant == null) return notes;
  if (garage.capacity != null) {
    notes.push(`${garage.capacity.toLocaleString("nl-NL")} plaatsen`);
  }
  const updated = garage.lastUpdated == null ? null : new Date(garage.lastUpdated);
  if (updated && Number.isFinite(updated.getTime())) {
    notes.push(
      `bijgewerkt ${formatInTimeZone(updated, "Europe/Amsterdam", "HH:mm")}`,
    );
  }
  return notes;
}

export function garagePanelCopy(
  garage: GarageMarkerData,
  now = new Date(),
): {
  left: "GARAGE";
  center: string;
  right: string;
  secondary: string;
} {
  const center = garage.shortLabel.toUpperCase();
  const tariff = garageTariffForId(garage.id, now);
  const hourlyLabel = tariff
    ? `€ ${formatEuro(currentGarageHourlyEur(tariff, now))}/u`
    : null;
  const notes = garagePanelDetails(garage, now);

  if (!garage.live || garage.vacant == null) {
    return {
      left: "GARAGE",
      center,
      right: hourlyLabel ?? "PARKEREN",
      secondary: [...notes, "Bezetting onbekend"].join(" · "),
    };
  }

  const right = garage.isOpen === false
    ? "GESLOTEN"
    : garage.vacant === 0 ? "VOL" : `${garage.vacant.toLocaleString("nl-NL")} VRIJ`;
  const parts: string[] = [];
  if (hourlyLabel) parts.push(hourlyLabel);
  parts.push(...notes);
  if (parts.length === 0) parts.push("Live bezetting via RDW/NPR");

  return {
    left: "GARAGE",
    center,
    right,
    secondary: parts.join(" · "),
  };
}
