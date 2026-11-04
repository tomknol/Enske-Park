import { amsterdamDate } from "@/lib/parking-schedule";

/**
 * Municipal garage tariffs. Source:
 * https://www.enschede.nl/parkeertarieven-en-parkeerlocaties
 * Check yearly with the street rates.
 */
export const GARAGE_DAY_HOURLY_EUR = 3.35;
export const GARAGE_NIGHT_HOURLY_EUR = 1;
export const GARAGE_NIGHT_MAX_EUR = 5;
export const GARAGE_DAY_START_HOUR = 7;
export const GARAGE_DAY_END_HOUR = 19;

export type GarageTariff = {
  dayHourlyEur: number;
  nightHourlyEur: number;
  nightMaxEur: number;
  dayMaxEur: number;
  freeHours: number;
  weekendOnly: boolean;
};

const DAY_MAX_CENTRE = 16.75;
const DAY_MAX_EDGE = 8.5;

const TARIFF_BY_ID: Record<
  string,
  Pick<GarageTariff, "dayMaxEur" | "freeHours" | "weekendOnly">
> = {
  "1a39c8e9-91f9-40d9-bdf3-ce1f6e438a14": {
    dayMaxEur: DAY_MAX_CENTRE,
    freeHours: 0,
    weekendOnly: false,
  },
  "824a6cd5-acd4-4d88-893e-d38aa1fc5116": {
    dayMaxEur: DAY_MAX_CENTRE,
    freeHours: 0,
    weekendOnly: false,
  },
  "51e760d1-9c5b-479b-bede-b31cd56911d0": {
    dayMaxEur: DAY_MAX_CENTRE,
    freeHours: 0,
    weekendOnly: false,
  },
  "335d508f-cb75-480d-b034-b30f128fccce": {
    dayMaxEur: DAY_MAX_CENTRE,
    freeHours: 2,
    weekendOnly: false,
  },
  "480c50ad-2ef0-48df-8dbc-d2c8552151fd": {
    dayMaxEur: DAY_MAX_EDGE,
    freeHours: 0,
    weekendOnly: false,
  },
  "f52ac3d2-2c37-4f22-8851-e4b154f0b2ba": {
    dayMaxEur: DAY_MAX_EDGE,
    freeHours: 0,
    weekendOnly: true,
  },
};

export function garageTariffForId(id: string): GarageTariff | null {
  const extra = TARIFF_BY_ID[id];
  if (!extra) return null;
  return {
    dayHourlyEur: GARAGE_DAY_HOURLY_EUR,
    nightHourlyEur: GARAGE_NIGHT_HOURLY_EUR,
    nightMaxEur: GARAGE_NIGHT_MAX_EUR,
    ...extra,
  };
}

export function isGarageDayWindow(now = new Date()): boolean {
  const zoned = amsterdamDate(now);
  const minutes = zoned.getHours() * 60 + zoned.getMinutes();
  return (
    minutes >= GARAGE_DAY_START_HOUR * 60 && minutes < GARAGE_DAY_END_HOUR * 60
  );
}

export function currentGarageHourlyEur(tariff: GarageTariff, now = new Date()): number {
  return isGarageDayWindow(now) ? tariff.dayHourlyEur : tariff.nightHourlyEur;
}
