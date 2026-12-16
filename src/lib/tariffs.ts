const PAID_ZONE_IDS = ["1", "1B", "2", "3", "4", "5", "6", "7", "8"] as const;
export type PaidZoneId = (typeof PAID_ZONE_IDS)[number];

// https://lokaleregelgeving.overheid.nl/CVDR746130/1 (2026)
// https://lokaleregelgeving.overheid.nl/CVDR771295/1 (from 1 January 2027)
const STREET_RATES = {
  2026: { centre: 3.85, other: 3.45, progressiveCentre: null },
  2027: { centre: 3.9, other: 3.5, progressiveCentre: { afterMinutes: 120, hourlyEur: 5.8 } },
} as const;

/** Use the latest published schedule until the next one has been verified. */
export function tariffYearFor(year: number) {
  return year >= 2027 ? 2027 : 2026;
}

const zone1Schedule = {
  weekday: { startHour: 9, startMinute: 0, endHour: 23, endMinute: 0 },
  sunday: { startHour: 13, startMinute: 0, endHour: 23, endMinute: 0 },
} as const;

const zone2Schedule = {
  weekday: { startHour: 9, startMinute: 0, endHour: 19, endMinute: 0 },
  sunday: { startHour: 13, startMinute: 0, endHour: 19, endMinute: 0 },
} as const;

export function normalizeZoneId(raw: string | null | undefined): PaidZoneId | null {
  if (typeof raw !== "string") return null;
  const z = raw.trim().toUpperCase();
  return PAID_ZONE_IDS.find((id) => id === z) ?? null;
}

export function isPremiumZone(zone: PaidZoneId): boolean {
  return zone === "1" || zone === "1B";
}

export function hourlyRateEur(zone: PaidZoneId, year: number): number {
  const rates = STREET_RATES[tariffYearFor(year)];
  return isPremiumZone(zone) ? rates.centre : rates.other;
}

export function progressiveTariff(zone: PaidZoneId, year: number) {
  return isPremiumZone(zone) ? STREET_RATES[tariffYearFor(year)].progressiveCentre : null;
}

export function paidScheduleForZone(zone: PaidZoneId) {
  return isPremiumZone(zone) ? zone1Schedule : zone2Schedule;
}

export function formatEuro(amount: number): string {
  return amount.toFixed(2).replace(".", ",");
}

export function formatZoneLabel(zone: PaidZoneId): string {
  return zone === "1B" ? "Zone 1B" : `Zone ${zone}`;
}
