import { describe, expect, it } from "vitest";
import { isInEnschede } from "@/lib/enschede";

describe("isInEnschede", () => {
  it("keeps Enschede centre and Glanerbrug inside", () => {
    expect(isInEnschede(6.9012, 52.2169)).toBe(true);
    expect(isInEnschede(6.971, 52.216)).toBe(true);
  });

  it("keeps Hengelo, Amsterdam and missing radio-at-home points outside", () => {
    expect(isInEnschede(6.7945, 52.2618)).toBe(false);
    expect(isInEnschede(4.89, 52.37)).toBe(false);
  });
});
