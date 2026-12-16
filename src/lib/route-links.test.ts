import { describe, expect, it } from "vitest";
import { routeLinks } from "@/lib/route-links";

describe("driving directions", () => {
  it("only sends the selected destination and driving options in each provider's format", () => {
    const [google, apple] = routeLinks({ lon: 6.891746, lat: 52.22163 });
    const destination = "52.22163,6.891746";
    const googleUrl = new URL(google.href);
    expect(googleUrl.origin + googleUrl.pathname).toBe("https://www.google.com/maps/dir/");
    expect(Object.fromEntries(googleUrl.searchParams)).toEqual({
      api: "1", destination, travelmode: "driving",
    });
    const appleUrl = new URL(apple.href);
    expect(appleUrl.origin + appleUrl.pathname).toBe("https://maps.apple.com/directions");
    expect(Object.fromEntries(appleUrl.searchParams)).toEqual({ destination, mode: "driving" });
  });

  it.each([
    { lon: Number.NaN, lat: 52 },
    { lon: 6, lat: Infinity },
    { lon: 181, lat: 52 },
    { lon: 6, lat: -91 },
  ])("omits routes for invalid coordinates $lon, $lat", (point) => {
    expect(routeLinks(point)).toEqual([]);
  });
});
