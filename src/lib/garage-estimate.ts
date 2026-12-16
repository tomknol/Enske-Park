import { addDays, setHours, startOfDay } from "date-fns";
import {
  GARAGE_DAY_END_HOUR,
  GARAGE_DAY_START_HOUR,
  garageTariffForId,
} from "@/lib/garage-tariffs";
import { ENSCHEDE_GARAGES } from "@/lib/npr-garages";
import { amsterdamDate, fromAmsterdamDate } from "@/lib/parking-schedule";

const HOUR_MS = 3_600_000;
const BROUWERIJ_ID = ENSCHEDE_GARAGES.find((g) => g.facilityCode === "153_BROU")?.id;

type GarageEstimate = {
  totalEur: number;
  available: boolean;
  note: string | null;
};

// Published opening hours: https://www.enschede.nl/parkeertarieven-en-parkeerlocaties
function closedReason(id: string, weekendOnly: boolean, from: Date, until: Date) {
  const day = startOfDay(amsterdamDate(from));
  const sunday = day.getDay() === 0;
  if (weekendOnly) {
    const monday = addDays(day, sunday ? 1 : 2);
    if ((!sunday && day.getDay() !== 6) || until > fromAmsterdamDate(monday)) {
      return "Alleen open op zaterdag en zondag";
    }
  }
  if (id === BROUWERIJ_ID) {
    const opens = fromAmsterdamDate(setHours(day, sunday ? 12 : 7));
    const closes = fromAmsterdamDate(setHours(day, sunday ? 19 : 20));
    if (from < opens || until > closes) {
      return sunday ? "Zondag open van 12.00 tot 19.00 uur" : "Open van 07.00 tot 20.00 uur";
    }
  }
  return null;
}

/** Hourly estimate. The payment terminal settles in increments of €0.50. */
export function estimateGarageCost(id: string, from: Date, until: Date): GarageEstimate | null {
  if (!(from < until)) return null;
  const initial = garageTariffForId(id, from);
  if (!initial) return null;
  const reason = closedReason(id, initial.weekendOnly, from, until);
  if (reason) return { totalEur: 0, available: false, note: reason };

  let note = initial.freeHours ? `Eerste ${initial.freeHours} uur gratis` : null;
  let cursor = from.getTime() + initial.freeHours * HOUR_MS;
  let cents = 0;
  while (cursor < until.getTime()) {
    const instant = new Date(cursor);
    const tariff = garageTariffForId(id, instant);
    if (!tariff) return null;
    const local = amsterdamDate(instant);
    const hour = local.getHours();
    const daytime = hour >= GARAGE_DAY_START_HOUR && hour < GARAGE_DAY_END_HOUR;
    // Keep the entire night under one cap, including midnight and clock changes.
    const day = hour >= GARAGE_DAY_END_HOUR ? addDays(local, 1) : local;
    const endHour = daytime ? GARAGE_DAY_END_HOUR : GARAGE_DAY_START_HOUR;
    const boundary = fromAmsterdamDate(setHours(startOfDay(day), endHour));
    const end = Math.min(until.getTime(), boundary.getTime());
    const rate = daytime ? tariff.dayHourlyEur : tariff.nightHourlyEur;
    const cap = daytime ? tariff.dayMaxEur : tariff.nightMaxEur;
    if (cap === null) note = "Dagmaximum onbekend";
    const cost = ((end - cursor) * Math.round(rate * 100)) / HOUR_MS;
    cents += Math.min(cost, (cap ?? Infinity) * 100);
    cursor = end;
  }

  return { totalEur: Math.round(cents) / 100, available: true, note };
}
