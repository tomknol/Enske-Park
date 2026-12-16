import booleanPointInPolygon from "@turf/boolean-point-in-polygon";
import { point } from "@turf/helpers";
import { durationRestrictionsData as restrictions } from "@/data/duration-restrictions-data";
import { formatEuro, progressiveTariff, type PaidZoneId } from "@/lib/tariffs";

export type DurationRestrictionProps = {
  id: string;
  name: string;
  zone: PaidZoneId;
  maxMinutes: number;
  progressiveFromYear: number;
  source?: string;
  sourceUrl?: string;
  progressiveSourceUrl?: string;
  geometryNote?: string;
  geometryUrl?: string;
};

/** Street-specific terms only apply inside a mapped polygon in the correct zone. */
export function streetRuleFor(
  zone: PaidZoneId,
  year: number,
  lon?: number | null,
  lat?: number | null,
) {
  const pt = lon != null && lat != null ? point([lon, lat]) : null;
  const street = pt && restrictions.features.find(
    (feature) => feature.properties.zone === zone && booleanPointInPolygon(pt, feature),
  )?.properties;
  if (street && year < street.progressiveFromYear) {
    return {
      kind: "registration" as const,
      maxMinutes: street.maxMinutes,
      label: `${street.maxMinutes} min per aanmelding`,
    };
  }

  const tariff = progressiveTariff(zone, year);
  if (!tariff) return null;

  // Other progressive streets lack verified geometry. Show only a caveat there.
  return {
    kind: "progressive" as const,
    mapped: Boolean(street),
    ...tariff,
    label: street
      ? `Na ${tariff.afterMinutes / 60} uur € ${formatEuro(tariff.hourlyEur)}/u`
      : undefined,
  };
}
