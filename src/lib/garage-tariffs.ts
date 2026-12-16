import { amsterdamDate } from "@/lib/parking-schedule";
import { tariffYearFor } from "@/lib/tariffs";

/**
 * https://www.enschede.nl/parkeertarieven-en-parkeerlocaties (2026)
 * https://enschede.bestuurlijkeinformatie.nl/Document/LoadAgendaItemDocument/2f9fe0e3-a70e-4f6f-9712-963912248071?agendaItemId=732e95f9-398a-421b-92d7-289faecc065b (2027)
 * The 2027 table lists a cap for Hermandad only in the Hermandad/Mooienhof section.
 */
const DAY_RATES = {
  2026: { hourlyEur: 3.35, maxEur: { centre: 16.75, hermandad: 8.5, mooienhof: 8.5 } },
  2027: { hourlyEur: 3.4, maxEur: { centre: 17, hermandad: 8.5, mooienhof: null } },
} as const;

export const GARAGE_NIGHT_HOURLY_EUR = 1;
export const GARAGE_NIGHT_MAX_EUR = 5;
export const GARAGE_DAY_START_HOUR = 7;
export const GARAGE_DAY_END_HOUR = 19;

export type GarageTariff = {
  dayHourlyEur: number;
  nightHourlyEur: number;
  nightMaxEur: number;
  dayMaxEur: number | null;
  freeHours: number;
  weekendOnly: boolean;
};

const TARIFF_BY_ID: Record<
  string,
  Pick<GarageTariff, "freeHours" | "weekendOnly"> & {
    dayMaxKey: "centre" | "mooienhof" | "hermandad";
  }
> = {
  "1a39c8e9-91f9-40d9-bdf3-ce1f6e438a14": {
    dayMaxKey: "centre",
    freeHours: 0,
    weekendOnly: false,
  },
  "824a6cd5-acd4-4d88-893e-d38aa1fc5116": {
    dayMaxKey: "centre",
    freeHours: 0,
    weekendOnly: false,
  },
  "51e760d1-9c5b-479b-bede-b31cd56911d0": {
    dayMaxKey: "centre",
    freeHours: 0,
    weekendOnly: false,
  },
  "335d508f-cb75-480d-b034-b30f128fccce": {
    dayMaxKey: "centre",
    freeHours: 2,
    weekendOnly: false,
  },
  "480c50ad-2ef0-48df-8dbc-d2c8552151fd": {
    dayMaxKey: "mooienhof",
    freeHours: 0,
    weekendOnly: false,
  },
  "f52ac3d2-2c37-4f22-8851-e4b154f0b2ba": {
    dayMaxKey: "hermandad",
    freeHours: 0,
    weekendOnly: true,
  },
};

export function garageTariffForId(id: string, now = new Date()): GarageTariff | null {
  if (!Object.hasOwn(TARIFF_BY_ID, id)) return null;
  const { dayMaxKey, freeHours, weekendOnly } = TARIFF_BY_ID[id];
  const day = DAY_RATES[tariffYearFor(amsterdamDate(now).getFullYear())];
  return {
    dayHourlyEur: day.hourlyEur,
    dayMaxEur: day.maxEur[dayMaxKey],
    nightHourlyEur: GARAGE_NIGHT_HOURLY_EUR,
    nightMaxEur: GARAGE_NIGHT_MAX_EUR,
    freeHours,
    weekendOnly,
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
