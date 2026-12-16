import { describe, expect, it } from "vitest";
import { fromZonedTime } from "date-fns-tz";
import { classifyNlHoliday } from "@/lib/holidays-nl";
import {
  defaultEstimateUntil,
  describeEstimateUntil,
  estimateParkingCost,
  estimateUntilClock,
  isUntilWithinSamePaidWindow,
} from "@/lib/parking-cost-estimator";
import { amsterdamDate, isWithinPaidWindow } from "@/lib/parking-schedule";
import { resolveParkingAtLocation } from "@/lib/parking-status";

const TZ = "Europe/Amsterdam";

function ams(y: number, m: number, d: number, h: number, min = 0): Date {
  const p = (n: number) => String(n).padStart(2, "0");
  return fromZonedTime(`${y}-${p(m)}-${p(d)}T${p(h)}:${p(min)}:00`, TZ);
}

describe("Dutch holidays Enschede", () => {
  it("marks full-free holidays", () => {
    expect(classifyNlHoliday(ams(2026, 1, 1, 12))?.kind).toBe("full_free");
    expect(classifyNlHoliday(ams(2026, 4, 5, 12))?.kind).toBe("full_free");
    expect(classifyNlHoliday(ams(2026, 5, 24, 12))?.kind).toBe("full_free");
    expect(classifyNlHoliday(ams(2026, 12, 25, 12))?.kind).toBe("full_free");
  });

  it("marks sunday-schedule holidays", () => {
    expect(classifyNlHoliday(ams(2026, 4, 3, 12))?.kind).toBe("sunday_schedule");
    expect(classifyNlHoliday(ams(2026, 4, 6, 12))?.kind).toBe("sunday_schedule");
    expect(classifyNlHoliday(ams(2026, 4, 27, 12))?.kind).toBe("sunday_schedule");
    expect(classifyNlHoliday(ams(2026, 5, 14, 12))?.kind).toBe("sunday_schedule");
    expect(classifyNlHoliday(ams(2026, 5, 25, 12))?.kind).toBe("sunday_schedule");
    expect(classifyNlHoliday(ams(2026, 12, 26, 12))?.kind).toBe("sunday_schedule");
  });
});

describe("paid windows", () => {
  it("zone 1 paid on weekday afternoon", () => {
    const t = ams(2026, 3, 11, 15);
    expect(isWithinPaidWindow("1", amsterdamDate(t))).toBe(true);
    expect(resolveParkingAtLocation("paid", "1", t).isPaidNow).toBe(true);
  });

  it("zone 4 paid on weekday afternoon", () => {
    const t = ams(2026, 3, 11, 15);
    expect(isWithinPaidWindow("4", amsterdamDate(t))).toBe(true);
  });

  it("zone 4 free after 19:00 weekday", () => {
    const t = ams(2026, 3, 11, 20);
    expect(isWithinPaidWindow("4", amsterdamDate(t))).toBe(false);
  });

  it("uses sunday hours on regular sunday", () => {
    const t = ams(2026, 3, 15, 12);
    expect(isWithinPaidWindow("4", amsterdamDate(t))).toBe(false);
    const afternoon = ams(2026, 3, 15, 15);
    expect(isWithinPaidWindow("4", amsterdamDate(afternoon))).toBe(true);
  });
});

describe("cost estimator", () => {
  const stationsplein = { lon: 6.8918, lat: 52.22261 };

  it("charges only the requested duration for an hourly preset", () => {
    const from = ams(2026, 6, 10, 15);
    const until = defaultEstimateUntil(from, 1);
    expect(until).toEqual(ams(2026, 6, 10, 16));
    expect(describeEstimateUntil(until, from)).toBe("Tot 16:00");
    expect(isUntilWithinSamePaidWindow("1", from, until)).toBe(true);
    expect(estimateParkingCost({ zone: "1", from, until }).paidMinutes).toBe(60);
  });

  it("calculates the 18:00 preset in Amsterdam across a free holiday", () => {
    const from = ams(2026, 12, 24, 21);
    const until = estimateUntilClock(from, 18);
    expect(until).toEqual(ams(2026, 12, 25, 18));
    expect(describeEstimateUntil(until, from)).toBe("Tot 18:00 (andere dag)");
    expect(isUntilWithinSamePaidWindow("1", from, until)).toBe(false);
    expect(estimateParkingCost({ zone: "1", from, until }).paidMinutes).toBe(120);
  });

  it("resumes charging at Sunday hours on Boxing Day", () => {
    const from = ams(2026, 12, 24, 19);
    const until = ams(2026, 12, 26, 13, 30);
    expect(estimateParkingCost({ zone: "2", from, until }).paidMinutes).toBe(30);
  });

  it("charges within paid period", () => {
    const from = ams(2026, 3, 11, 15);
    const until = ams(2026, 3, 11, 17);
    const r = estimateParkingCost({ zone: "1", from, until });
    expect(r.totalEur).toBeCloseTo(7.7, 1);
  });

  it("stops at end of paid window", () => {
    const from = ams(2026, 3, 11, 18);
    const until = ams(2026, 3, 11, 22);
    const r = estimateParkingCost({ zone: "4", from, until });
    expect(r.paidMinutes).toBeCloseTo(60, 0);
  });

  it("uses the applicable tariff on each side of the year boundary", () => {
    const result = estimateParkingCost({
      zone: "1",
      from: ams(2026, 12, 31, 22),
      until: ams(2027, 1, 2, 11),
    });
    expect(result).toMatchObject({ paidMinutes: 180, label: "± € 11,65", durationWarning: null });
  });

  it("warns when a new registration is needed at Stationsplein in 2026", () => {
    const start = { zone: "1" as const, ...stationsplein, from: ams(2026, 3, 11, 15) };
    const short = estimateParkingCost({ ...start, until: ams(2026, 3, 11, 15, 30) });
    const long = estimateParkingCost({ ...start, until: ams(2026, 3, 11, 18) });
    expect(short.durationWarning).toBeNull();
    expect(long.durationWarning).toBe("Na 30 minuten opnieuw aanmelden");
  });

  it("counts only paid minutes toward the registration limit at Stationsplein", () => {
    const result = estimateParkingCost({
      zone: "1",
      ...stationsplein,
      from: ams(2026, 12, 24, 22, 30),
      until: ams(2026, 12, 25, 18),
    });
    expect(result).toMatchObject({ paidMinutes: 30, durationWarning: null });
  });

  it("uses the higher rate at Stationsplein only beyond two paid hours in 2027", () => {
    const start = { zone: "1" as const, ...stationsplein, from: ams(2027, 1, 2, 8) };
    const two = estimateParkingCost({ ...start, until: ams(2027, 1, 2, 11) });
    const longer = estimateParkingCost({ ...start, until: ams(2027, 1, 2, 11, 30) });
    expect(two).toMatchObject({ paidMinutes: 120, label: "± € 7,80", durationWarning: null });
    expect(longer).toMatchObject({ paidMinutes: 150, label: "± € 10,70", durationWarning: null });
  });

  it("excludes the free overnight period from the progressive rate calculation", () => {
    const result = estimateParkingCost({
      zone: "1",
      ...stationsplein,
      from: ams(2027, 1, 2, 22),
      until: ams(2027, 1, 3, 15),
    });
    expect(result).toMatchObject({ paidMinutes: 180, label: "± € 13,60", durationWarning: null });
  });

  it("flags possible higher charges outside the mapped street without guessing a tariff", () => {
    const stay = { from: ams(2027, 1, 2, 13), until: ams(2027, 1, 2, 16) };
    for (const zone of ["1", "1B"] as const) {
      const estimate = estimateParkingCost({ zone, ...stay, lon: 6.9012, lat: 52.2169 });
      expect(estimate.label).toBe("± € 11,70");
      expect(estimate.durationWarning).toContain("€ 5,80/u");
    }
    expect(estimateParkingCost({ zone: "2", ...stay })).toMatchObject({
      label: "± € 10,50",
      durationWarning: null,
    });
  });
});
