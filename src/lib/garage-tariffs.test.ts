import { describe, expect, it } from "vitest";
import { fromZonedTime } from "date-fns-tz";
import {
  currentGarageHourlyEur,
  garageTariffForId,
  isGarageDayWindow,
} from "@/lib/garage-tariffs";
import { ENSCHEDE_GARAGES } from "@/lib/npr-garages";

const TZ = "Europe/Amsterdam";

function ams(y: number, m: number, d: number, h: number, min = 0): Date {
  const p = (n: number) => String(n).padStart(2, "0");
  return fromZonedTime(`${y}-${p(m)}-${p(d)}T${p(h)}:${p(min)}:00`, TZ);
}

const VAN_HEEK = ENSCHEDE_GARAGES[0];
const BROUWERIJ = ENSCHEDE_GARAGES[5];
const HERMANDAD = ENSCHEDE_GARAGES[4];

describe("garage tariffs", () => {
  it("uses the municipal day rate between 07:00 and 19:00", () => {
    const tariff = garageTariffForId(VAN_HEEK.id);
    expect(tariff?.dayMaxEur).toBe(16.75);
    expect(isGarageDayWindow(ams(2026, 11, 4, 11))).toBe(true);
    expect(currentGarageHourlyEur(tariff!, ams(2026, 11, 4, 11))).toBe(3.35);
  });

  it("uses the night rate after 19:00", () => {
    const tariff = garageTariffForId(VAN_HEEK.id);
    expect(isGarageDayWindow(ams(2026, 11, 4, 20))).toBe(false);
    expect(currentGarageHourlyEur(tariff!, ams(2026, 11, 4, 20))).toBe(1);
  });

  it("keeps Brouwerij first two hours free and Hermandad weekend-only", () => {
    expect(garageTariffForId(BROUWERIJ.id)).toMatchObject({
      dayMaxEur: 16.75,
      freeHours: 2,
    });
    expect(garageTariffForId(HERMANDAD.id)).toMatchObject({
      dayMaxEur: 8.5,
      weekendOnly: true,
    });
  });
});
