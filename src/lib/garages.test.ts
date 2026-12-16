import { describe, expect, it } from "vitest";
import {
  GARAGE_FRESH_MS,
  garagePanelCopy,
  nextGarageExpiry,
  presentGarageOccupancy,
  refreshGarages,
  type GarageMarkerData,
} from "@/lib/garages";
import { garageBadgeText, garageDetailText } from "@/lib/map-overlays";
import { ENSCHEDE_GARAGES, resolveEnschedeGarage } from "@/lib/npr-garages";
import { withCurrentGarage } from "@/lib/panel-context";

const now = Date.parse("2026-10-12T10:00:00Z");
const [vanHeek, irene] = ENSCHEDE_GARAGES.map((catalog) =>
  resolveEnschedeGarage({ catalog, staticPayload: null, dynamicPayload: null }),
);
const reading = { ...vanHeek, freeSpaces: 12, live: true, updatedAt: now };
const initial = refreshGarages([vanHeek], [reading], now);
const selection = { type: "garage" as const, garage: initial[0] };
const hover = { kind: "garage" as const, garage: initial[0] };

function expectSameOccupancy(garages: GarageMarkerData[], marker: string, right: string) {
  const selected = withCurrentGarage(selection, garages).garage;
  const hovered = withCurrentGarage(hover, garages).garage;
  expect(selected).toBe(garages[0]);
  expect(hovered).toBe(garages[0]);
  expect(garageDetailText(garages[0])).toBe(marker);
  expect(garagePanelCopy(selected, new Date(now)).right).toBe(right);
}

describe("garage updates on the map and in an open panel", () => {
  it("shows a live closure instead of the vacancy count until the garage reopens", () => {
    const closed = refreshGarages(initial, [{ ...reading, isOpen: false }], now);
    expect(closed[0]).toMatchObject({ isOpen: false, live: true, vacant: 12 });
    expectSameOccupancy(closed, "P GESLOTEN", "GESLOTEN");
    expect(garageBadgeText(closed[0])).toBe("DICHT");
    const reopened = refreshGarages(closed, [{ ...reading, isOpen: true }], now);
    expect(reopened[0].isOpen).toBe(true);
    expectSameOccupancy(reopened, "P 12", "12 VRIJ");
  });

  it("clears the closure when the count expires or a refresh loses the garage", () => {
    const closed = refreshGarages(initial, [{ ...reading, isOpen: false }], now);
    const expired = presentGarageOccupancy(closed[0], now + GARAGE_FRESH_MS + 1);
    const [missing] = refreshGarages(closed, [], now);
    for (const garage of [expired, missing]) {
      expect(garage).toMatchObject({ isOpen: null, vacant: null, live: false });
      expectSameOccupancy([garage], "P", "€ 3,35/u");
    }
  });

  it("ignores malformed opening statuses and timestamps", () => {
    const invalid = refreshGarages(initial, [{ ...reading, isOpen: "false" }], now);
    expect(invalid[0].isOpen).toBeNull();
    expectSameOccupancy(invalid, "P 12", "12 VRIJ");
    const outdated = refreshGarages(initial, [{ ...reading, isOpen: false, updatedAt: NaN }], now);
    expectSameOccupancy(outdated, "P", "€ 3,35/u");
    const copy = garagePanelCopy({ ...initial[0], lastUpdated: NaN }, new Date(now));
    expect(copy.secondary).not.toContain("bijgewerkt");
  });

  it("follows a refreshed count by identifier even if API order changes", () => {
    expectSameOccupancy(initial, "P 12", "12 VRIJ");
    const updated = refreshGarages(
      [...initial, irene],
      [irene, { ...reading, freeSpaces: 0, updatedAt: now + 60_000 }],
      now + 60_000,
    );
    expectSameOccupancy(updated, "P VOL", "VOL");
  });

  it("drops counts on failure or partial responses, then recovers without reselection", () => {
    const offline = refreshGarages(initial, [], now);
    expectSameOccupancy(offline, "P", "€ 3,35/u");
    expectSameOccupancy(refreshGarages(initial, [irene], now), "P", "€ 3,35/u");
    const restored = refreshGarages(offline, [{ ...reading, freeSpaces: 8 }], now);
    expectSameOccupancy(restored, "P 8", "8 VRIJ");
  });

  it("expires only the first stale count between polls and schedules the next one", () => {
    const garages = refreshGarages(
      [vanHeek, irene],
      [{ ...reading, updatedAt: now - GARAGE_FRESH_MS }, { ...reading, id: irene.id }],
      now,
    );
    expectSameOccupancy(garages, "P 12", "12 VRIJ");
    expect(nextGarageExpiry(garages)).toBe(now + 1);
    const updated = garages.map((garage) => presentGarageOccupancy(garage, now + 1));
    expectSameOccupancy(updated, "P", "€ 3,35/u");
    expect(nextGarageExpiry(updated)).toBe(now + GARAGE_FRESH_MS + 1);
    expect(nextGarageExpiry([updated[0]])).toBeNull();
  });

  it("rejects stale or too-far-future timestamps as soon as the response arrives", () => {
    for (const updatedAt of [now - GARAGE_FRESH_MS - 1, now + 60_001]) {
      const updated = refreshGarages(initial, [{ ...reading, updatedAt }], now);
      expectSameOccupancy(updated, "P", "€ 3,35/u");
    }
  });
});
