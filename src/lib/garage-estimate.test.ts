import { fromZonedTime } from "date-fns-tz";
import { describe, expect, it } from "vitest";
import { estimateGarageCost } from "@/lib/garage-estimate";
import { ENSCHEDE_GARAGES, type EnschedeGarage } from "@/lib/npr-garages";

const [, , MOOIENHOF, STATION, HERMANDAD, BROUWERIJ] = ENSCHEDE_GARAGES;

function estimate(garage: EnschedeGarage, from: string, until: string) {
  const ams = (local: string) => fromZonedTime(local, "Europe/Amsterdam");
  return estimateGarageCost(garage.id, ams(from), ams(until));
}

describe("estimateGarageCost", () => {
  it("returns no estimate for unknown garages and invalid intervals", () => {
    expect(estimateGarageCost("unknown", new Date(0), new Date(1))).toBeNull();
    expect(estimateGarageCost(STATION.id, new Date(1), new Date(0))).toBeNull();
    expect(estimateGarageCost(STATION.id, new Date(NaN), new Date(0))).toBeNull();
  });

  it.each([
    ["2026-11-04T10:00", "2026-11-04T12:00", 6.7],
    ["2026-11-04T06:30", "2026-11-04T07:30", 2.18],
    ["2026-11-04T18:30", "2026-11-04T19:30", 2.18],
    ["2026-11-04T07:00", "2026-11-04T19:00", 16.75],
    ["2026-11-04T19:00", "2026-11-05T07:00", 5],
    ["2026-12-31T18:00", "2027-01-01T08:00", 3.35 + 5 + 3.4],
    ["2027-01-01T07:00", "2027-01-02T19:00", 17 + 5 + 17],
  ])("prices Station from %s to %s in Amsterdam", (from, until, totalEur) => {
    expect(estimate(STATION, from, until)).toEqual({ totalEur, available: true, note: null });
  });

  it.each([
    ["2026-03-29T01:00", "2026-03-29T04:00", 2],
    ["2026-10-25T01:00", "2026-10-25T04:00", 4],
  ])("uses elapsed hours across the clock change at %s", (from, until, cost) => {
    expect(estimate(STATION, from, until)?.totalEur).toBe(cost);
  });

  it("only applies a verified day maximum at Mooienhof", () => {
    expect(estimate(MOOIENHOF, "2026-11-04T08:00", "2026-11-04T11:00")?.totalEur).toBe(8.5);
    expect(estimate(MOOIENHOF, "2027-01-04T08:00", "2027-01-04T11:00")).toMatchObject({
      totalEur: 10.2,
      note: "Dagmaximum onbekend",
    });
    expect(estimate(MOOIENHOF, "2027-01-04T19:00", "2027-01-04T21:00")?.note).toBeNull();
  });

  it("requires the whole Hermandad stay to fit inside the weekend", () => {
    expect(estimate(HERMANDAD, "2026-11-07T08:00", "2026-11-07T12:00")?.totalEur).toBe(8.5);
    expect(estimate(HERMANDAD, "2026-11-08T22:00", "2026-11-09T00:00")?.available).toBe(true);
    expect(estimate(HERMANDAD, "2026-11-08T22:00", "2026-11-09T00:01")).toMatchObject({
      available: false,
      note: expect.stringContaining("zaterdag en zondag"),
    });
    expect(estimate(HERMANDAD, "2026-11-06T22:00", "2026-11-07T00:01")?.available).toBe(false);
  });

  it("waives the first two hours once, across the day to night transition", () => {
    expect(estimate(BROUWERIJ, "2026-11-07T07:00", "2026-11-07T09:00")).toMatchObject({
      totalEur: 0,
      available: true,
    });
    expect(estimate(BROUWERIJ, "2026-11-07T17:00", "2026-11-07T20:00")?.totalEur).toBe(1);
    expect(estimate(BROUWERIJ, "2026-11-08T12:00", "2026-11-08T19:00")?.totalEur).toBe(16.75);
  });

  it.each([
    ["2026-11-07T06:59", "2026-11-07T07:30"],
    ["2026-11-07T19:00", "2026-11-07T20:01"],
    ["2026-11-08T11:59", "2026-11-08T13:00"],
    ["2026-11-08T18:00", "2026-11-08T19:01"],
    ["2026-11-07T17:00", "2026-11-08T14:00"],
  ])("checks Brouwerij opening hours before free time from %s to %s", (from, until) => {
    expect(estimate(BROUWERIJ, from, until)).toMatchObject({
      available: false,
      note: expect.stringContaining("uur"),
    });
  });
});
