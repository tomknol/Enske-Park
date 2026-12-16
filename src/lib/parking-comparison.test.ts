import { fromZonedTime } from "date-fns-tz";
import { describe, expect, it } from "vitest";
import { ENSCHEDE_GARAGES, resolveEnschedeGarage } from "@/lib/npr-garages";
import { compareParking, priceLabel } from "@/lib/parking-comparison";

const garages = ENSCHEDE_GARAGES.map((catalog) =>
  resolveEnschedeGarage({ catalog, staticPayload: null, dynamicPayload: null }),
);
const [, irene, mooienhof, station, hermandad, brouwerij] = garages;
const stationsplein = { kind: "paid", zoneRaw: "1", lon: 6.8918, lat: 52.22261 } as const;
const from = fromZonedTime("2026-03-11T15:00", "Europe/Amsterdam");
const input = {
  context: { type: "destination", label: "Stationsplein", ...stationsplein },
  live: null,
  garages,
  from,
  stay: 120,
  chosenGarage: null,
} as const;

describe("compareParking", () => {
  it("compares the same two hours at Stationsplein and Station, even without live counts", () => {
    const result = compareParking(input);
    expect(result).toMatchObject({
      from,
      until: fromZonedTime("2026-03-11T17:00", "Europe/Amsterdam"),
      primary: { kind: "street", cents: 770, note: "Na 30 minuten opnieuw aanmelden" },
      nearby: { kind: "garage", id: station.id, cents: 670 },
    });
    expect(priceLabel(result!.primary.cents!)).toBe("€ 7,70");
    expect(priceLabel(result!.nearby!.cents!)).toBe("€ 6,70");
  });

  it("rounds half cents up for both options at a live location", () => {
    const result = compareParking({ ...input, context: null, live: stationsplein, stay: 30 });
    expect(result).toMatchObject({
      primary: { cents: 193, note: null },
      nearby: { id: station.id, cents: 168 },
    });
  });

  it.each([
    { kind: "permit", zoneRaw: "1" },
    { kind: "outside", zoneRaw: null },
    { kind: "paid", zoneRaw: "9" },
    { kind: "paid", zoneRaw: null },
  ] as const)("does not fall back to live prices for a $kind selection in $zoneRaw", (zone) => {
    const context = { ...input.context, ...zone };
    expect(compareParking({ ...input, context, live: stationsplein })).toBeNull();
  });

  it("requires a position as well as a valid paid zone", () => {
    const context = { type: "zone", kind: "paid", zoneRaw: "1" } as const;
    expect(compareParking({ ...input, context })).toBeNull();
    expect(compareParking({ ...input, context: { type: "live" } })).toBeNull();
  });

  it("only suggests garages within 750 metres, even if a farther garage is free", () => {
    const north = (meters: number) => ({
      lon: stationsplein.lon,
      lat: stationsplein.lat + meters / 111_195,
    });
    const inside = { ...station, ...north(749) };
    const outside = { ...brouwerij, ...north(751) };
    const result = compareParking({ ...input, garages: [outside, inside] });
    expect(result?.nearby?.id).toBe(station.id);
    expect(result?.nearby?.meters).toBeCloseTo(749, 1);
    expect(compareParking({ ...input, garages: [outside] })?.nearby).toBeNull();
  });

  it("prefers the lowest total and uses distance to break ties", () => {
    const options = [irene, mooienhof, station];
    expect(compareParking({ ...input, garages: options, stay: 60 })?.nearby?.id).toBe(station.id);
    expect(compareParking({ ...input, garages: options, stay: "until18" })?.nearby).toMatchObject({
      id: mooienhof.id,
      cents: 850,
    });
  });

  it("skips a closed garage, a full garage and a garage without coordinates", () => {
    const closed = { ...hermandad, lon: stationsplein.lon, lat: stationsplein.lat };
    const full = { ...station, live: true, vacant: 0, lastUpdated: from.getTime() };
    const options = [closed, full, { ...brouwerij, lon: null }, irene];
    expect(compareParking({ ...input, garages: options })?.nearby?.id).toBe(irene.id);
  });

  it("keeps the explicit choice visible when its count changes to full", () => {
    const choice = { ...input, chosenGarage: irene.id };
    expect(compareParking(choice)?.nearby?.id).toBe(irene.id);
    const full = { ...irene, live: true, vacant: 0, lastUpdated: from.getTime() };
    expect(compareParking({ ...choice, garages: [station, full] })?.nearby).toMatchObject({
      id: irene.id,
      garage: { live: true, vacant: 0 },
    });
  });

  it("uses a live closure even when the feed lists vacant spaces", () => {
    const closed = { ...station, live: true, isOpen: false, vacant: 12, lastUpdated: from.getTime() };
    const request = { ...input, garages: [closed, irene] };
    expect(compareParking(request)?.nearby?.id).toBe(irene.id);
    expect(compareParking({ ...request, chosenGarage: station.id })?.nearby).toMatchObject({
      id: station.id,
      cents: null,
      note: "Nu gesloten",
    });
  });

  it("shows a directly selected closed garage without a misleading zero price", () => {
    const context = { type: "garage", garage: hermandad } as const;
    expect(compareParking({ ...input, context, live: stationsplein })).toMatchObject({
      primary: { kind: "garage", id: hermandad.id, cents: null, note: expect.any(String) },
      nearby: null,
    });
  });
});
