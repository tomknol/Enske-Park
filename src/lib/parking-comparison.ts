import distance from "@turf/distance";
import { estimateGarageCost } from "@/lib/garage-estimate";
import type { GarageMarkerData } from "@/lib/garages";
import type { MapPanelContext } from "@/lib/panel-context";
import { defaultEstimateUntil, estimateParkingCost, estimateUntilClock } from "@/lib/parking-cost-estimator";
import { formatEuro, normalizeZoneId } from "@/lib/tariffs";
import { resolveParkingAtLocation } from "@/lib/parking-status";

export type Stay = 30 | 60 | 120 | 180 | "until18";
type Point = { lon: number; lat: number };
type Street = Point & { kind: "paid" | "permit" | "outside"; zoneRaw: string | null };
type Price = Point & {
  id: string;
  label: string;
  cents: number | null;
  note: string | null;
};
export type ParkingOption = Price & (
  | { kind: "street"; ruleVisible: boolean }
  | { kind: "garage"; garage: GarageMarkerData }
);
export type ParkingComparison = {
  from: Date;
  until: Date;
  primary: ParkingOption;
  nearby: (ParkingOption & { kind: "garage"; meters: number }) | null;
};

export function priceLabel(cents: number) {
  return `€ ${formatEuro(cents / 100)}`;
}

function garagePrice(garage: GarageMarkerData, from: Date, until: Date) {
  const { id, shortLabel, lon, lat } = garage;
  if (lon == null || lat == null) return null;
  const estimate = estimateGarageCost(id, from, until);
  if (!estimate) return null;
  const closed = garage.live && garage.isOpen === false;
  return {
    id, kind: "garage" as const, label: shortLabel, garage, lon, lat,
    cents: !closed && estimate.available ? Math.round(estimate.totalEur * 100) : null,
    note: closed ? "Nu gesloten" : estimate.note,
  };
}

export function compareParking({
  context, live, garages, from, stay, chosenGarage,
}: {
  context: MapPanelContext | null;
  live: Street | null;
  garages: readonly GarageMarkerData[];
  from: Date;
  stay: Stay;
  chosenGarage: string | null;
}): ParkingComparison | null {
  const until = stay === "until18" ? estimateUntilClock(from, 18) : defaultEstimateUntil(from, stay / 60);
  if (context?.type === "garage") {
    const primary = garagePrice(context.garage, from, until);
    return primary && { from, until, primary, nearby: null };
  }

  const street = !context || context.type === "live" ? live : context;
  if (!street || !("kind" in street) || street.kind !== "paid") return null;
  const { lon, lat } = street;
  const zone = normalizeZoneId(street.zoneRaw);
  if (!zone || lon == null || lat == null) return null;
  const cost = estimateParkingCost({ zone, lon, lat, from, until });
  const current = cost.durationWarning
    ? resolveParkingAtLocation("paid", street.zoneRaw, from, { lon, lat }) : null;
  const primary: ParkingOption = {
    kind: "street", id: "street", label: "Straat", lon, lat,
    cents: Math.round((cost.totalEur + Number.EPSILON) * 100),
    note: cost.durationWarning,
    ruleVisible: Boolean(current?.isPaidNow && current.streetRuleLabel),
  };

  let nearby: ParkingComparison["nearby"] = null;
  for (const garage of garages) {
    if (garage.lon == null || garage.lat == null) continue;
    const meters = distance([lon, lat], [garage.lon, garage.lat], { units: "meters" });
    if (meters > 750) continue;
    const option = garagePrice(garage, from, until);
    if (!option) continue;
    // Keep an explicit choice visible when its status changes, until the user switches back.
    if (chosenGarage === garage.id) {
      nearby = { ...option, meters };
      break;
    }
    if (option.cents == null || (garage.live && garage.vacant === 0)) continue;
    if (nearby?.cents == null || option.cents < nearby.cents ||
        (option.cents === nearby.cents && meters < nearby.meters)) {
      nearby = { ...option, meters };
    }
  }
  return { from, until, primary, nearby };
}
