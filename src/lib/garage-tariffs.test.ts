import { describe, expect, it } from "vitest";
import { fromZonedTime } from "date-fns-tz";
import {
  currentGarageHourlyEur,
  garageTariffForId,
  isGarageDayWindow,
} from "@/lib/garage-tariffs";
import { garagePanelCopy } from "@/lib/garages";
import { ENSCHEDE_GARAGES, resolveEnschedeGarage } from "@/lib/npr-garages";

const TZ = "Europe/Amsterdam";

function ams(y: number, m: number, d: number, h: number, min = 0): Date {
  const p = (n: number) => String(n).padStart(2, "0");
  return fromZonedTime(`${y}-${p(m)}-${p(d)}T${p(h)}:${p(min)}:00`, TZ);
}

const [VAN_HEEK, IRENE, MOOIENHOF, STATION, HERMANDAD, BROUWERIJ] = ENSCHEDE_GARAGES;

describe("garage tariffs", () => {
  it("uses the municipal day rate between 07:00 and 19:00", () => {
    const tariff = garageTariffForId(VAN_HEEK.id, ams(2026, 11, 4, 11));
    expect(tariff?.dayMaxEur).toBe(16.75);
    expect(isGarageDayWindow(ams(2026, 11, 4, 11))).toBe(true);
    expect(currentGarageHourlyEur(tariff!, ams(2026, 11, 4, 11))).toBe(3.35);
  });

  it("uses the night rate after 19:00", () => {
    const tariff = garageTariffForId(VAN_HEEK.id, ams(2026, 11, 4, 20));
    expect(isGarageDayWindow(ams(2026, 11, 4, 20))).toBe(false);
    expect(currentGarageHourlyEur(tariff!, ams(2026, 11, 4, 20))).toBe(1);
  });

  it("keeps Brouwerij first two hours free and Hermandad weekend-only", () => {
    const now = ams(2026, 11, 4, 11);
    expect(garageTariffForId(BROUWERIJ.id, now)).toMatchObject({
      dayMaxEur: 16.75,
      freeHours: 2,
    });
    expect(garageTariffForId(HERMANDAD.id, now)).toMatchObject({
      dayMaxEur: 8.5,
      weekendOnly: true,
    });
  });

  it("switches the day rates at midnight in Amsterdam, before midnight UTC", () => {
    const before = new Date("2026-12-31T22:59:59.999Z");
    const after = new Date("2026-12-31T23:00:00Z");
    for (const garage of [VAN_HEEK, IRENE, STATION, BROUWERIJ]) {
      expect(garageTariffForId(garage.id, before)).toMatchObject({
        dayHourlyEur: 3.35, dayMaxEur: 16.75,
      });
      expect(garageTariffForId(garage.id, after)).toMatchObject({
        dayHourlyEur: 3.4, dayMaxEur: 17, nightHourlyEur: 1, nightMaxEur: 5,
      });
    }
    expect(garageTariffForId(BROUWERIJ.id, after)?.freeHours).toBe(2);
    expect(garageTariffForId(HERMANDAD.id, after)).toMatchObject({
      dayHourlyEur: 3.4, dayMaxEur: 8.5, weekendOnly: true,
    });
    expect(garageTariffForId(MOOIENHOF.id, before)?.dayMaxEur).toBe(8.5);
    expect(garageTariffForId(MOOIENHOF.id, after)?.dayMaxEur).toBeNull();
  });

  it("keeps the hourly rate but omits an unconfirmed day maximum at Mooienhof", () => {
    const garage = resolveEnschedeGarage({
      catalog: MOOIENHOF, staticPayload: null, dynamicPayload: null,
    });
    const day = ams(2027, 1, 2, 7);
    const copy = garagePanelCopy(garage, day);
    expect(copy.right).toBe("€ 3,40/u");
    expect(copy.secondary).not.toContain("Max.");
    expect(garagePanelCopy({ ...garage, live: true, vacant: 5 }, day).secondary)
      .not.toContain("Max.");
    expect(garagePanelCopy(garage, ams(2027, 1, 2, 19))).toMatchObject({
      right: "€ 1,00/u", secondary: "Avond max. € 5,00 · Bezetting onbekend",
    });
  });
});
