import { describe, expect, it } from "vitest";
import { priceFitPadding, priceLabelOffsets } from "./map-price-layout";

describe("priceLabelOffsets", () => {
  const street = { x: 150, y: 120, width: 130, height: 44 };
  const garage = { x: 152, y: 140, width: 165, height: 44 };

  it("keeps labels on the coordinates when they already fit", () => {
    expect(priceLabelOffsets([street])).toEqual([0]);
    expect(priceLabelOffsets([street, { ...garage, x: 310 }])).toEqual([0, 0]);
    expect(priceLabelOffsets([street, { ...garage, y: 200 }])).toEqual([0, 0]);
  });

  it("separates nearby touch targets while keeping their geographic order", () => {
    expect(priceLabelOffsets([street, garage])).toEqual([-17, 17]);
    expect(priceLabelOffsets([garage, street])).toEqual([17, -17]);
    expect(priceLabelOffsets([street, street])).toEqual([-27, 27]);
  });
});

describe("priceFitPadding", () => {
  it("leaves space for wide markers and both panels on a small phone", () => {
    const { left, right, top, bottom } = priceFitPadding(320, 568, { top: 150, bottom: 258 }, 192);
    expect(left).toBeGreaterThan(96);
    expect(right).toBe(left);
    expect(left + right).toBeLessThan(320);
    expect(top - 150).toEqual(bottom - 258 - 64);
    expect(top - 150).toBeGreaterThan(22);
    expect(top + bottom).toBeLessThan(568);
  });

  it("positions landscape prices beside the panels and above the controls", () => {
    const { left, right, top, bottom } = priceFitPadding(568, 320, { top: 140, bottom: 170, left: 312 }, 180);
    expect(left).toBeGreaterThan(312 + 90);
    expect(left + right).toBeLessThan(568);
    expect(bottom).toBeGreaterThan(80);
    expect(top + bottom).toBeLessThan(320);
  });

  it("keeps a valid MapLibre viewport during a resize with stale insets", () => {
    const { left, right, top, bottom } = priceFitPadding(200, 320, { top: 150, bottom: 258 }, 192);
    expect(top + bottom).toBeLessThan(320);
    expect(left + right).toBeLessThan(200);
  });
});
