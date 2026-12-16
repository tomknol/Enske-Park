"use client";

import { useState } from "react";
import type { UserZoneMatch } from "@/lib/zones";

function zoneKey(match: UserZoneMatch): string {
  return `${match.kind}:${match.zoneRaw ?? ""}`;
}

type Sample = {
  raw: UserZoneMatch;
  stable: UserZoneMatch;
  pending: string | null;
};

/** Accept the first GPS fix immediately. Require a second fix to cross an uncertain boundary. */
export function useStableUserZone(raw: UserZoneMatch, ready: boolean): UserZoneMatch {
  const [sample, setSample] = useState<Sample | null>(null);
  if (!ready) {
    if (sample) setSample(null);
    return raw;
  }
  if (sample?.raw === raw) return sample.stable;

  const previous = sample?.stable;
  const key = zoneKey(raw);
  if (previous && zoneKey(previous) !== key && sample?.pending !== key &&
      (raw.nearBoundary || previous.nearBoundary)) {
    const stable = { ...previous, nearBoundary: true };
    setSample({ raw, stable, pending: key });
    return stable;
  }
  setSample({ raw, stable: raw, pending: null });
  return raw;
}
