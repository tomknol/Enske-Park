import { NextResponse } from "next/server";
import { ENSCHEDE_BOUNDS, isInEnschede } from "@/lib/enschede";

const NOMINATIM = process.env.NOMINATIM_SEARCH_URL || "https://nominatim.openstreetmap.org/search";
const CACHE_SECONDS = 86_400;
const MAX_ENTRIES = 128;
const MAX_RESULTS = 6;

// Share pending searches and cap outbound requests per server process.
// Multiple replicas need a shared rate limiter or a dedicated provider.
const searches = new Map<string, { expiresAt: number; results: ReturnType<typeof lookup> }>();
let nextRequestAt = 0;

async function lookup(query: string) {
  const { minLon, maxLat, maxLon, minLat } = ENSCHEDE_BOUNDS;
  const params = new URLSearchParams({
    q: /\benschede\b/i.test(query) ? query : `${query}, Enschede, Netherlands`,
    format: "json",
    limit: String(MAX_RESULTS),
    countrycodes: "nl",
    viewbox: `${minLon},${maxLat},${maxLon},${minLat}`,
    bounded: "1",
  });
  const response = await fetch(`${NOMINATIM}?${params}`, {
    headers: {
      Accept: "application/json",
      "User-Agent": "EnskePark/1.1 (https://www.enskepark.nl)",
    },
    signal: AbortSignal.timeout(6_000),
    next: { revalidate: CACHE_SECONDS },
  });
  if (response.status === 429) {
    const seconds = Number(response.headers.get("Retry-After"));
    const delay = Number.isFinite(seconds) && seconds > 0 ? seconds : 60;
    nextRequestAt = Math.max(nextRequestAt, Date.now() + delay * 1000);
    return null;
  }
  if (!response.ok) throw new Error("Address lookup failed");

  const hits: unknown = await response.json();
  if (!Array.isArray(hits)) throw new Error("Invalid address response");

  const seen = new Set<string>();
  return hits.slice(0, MAX_RESULTS).flatMap((hit) => {
    const fullLabel = typeof hit?.display_name === "string" ? hit.display_name.trim() : "";
    const lat = Number(hit?.lat);
    const lon = Number(hit?.lon);
    if (!fullLabel || !isInEnschede(lon, lat)) return [];
    const name = fullLabel.split(", Enschede")[0] || fullLabel;
    const postcode = fullLabel.match(/\b[1-9]\d{3}\s?[A-Z]{2}\b/)?.[0];
    const label = postcode && !name.includes(postcode) ? `${name} · ${postcode}` : name;
    if (seen.has(label)) return [];
    seen.add(label);
    return [{ label, fullLabel, lat, lon }];
  });
}

function rateLimited() {
  const seconds = Math.max(1, Math.ceil((nextRequestAt - Date.now()) / 1000));
  return NextResponse.json({ results: [] }, { status: 429, headers: { "Retry-After": String(seconds) } });
}

export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("q") ?? "";
  const query = raw.trim().normalize("NFC").replace(/\s+/g, " ");
  if (query.length < 2 || query.length > 120 || !/[\p{L}\p{N}]/u.test(query)) {
    return NextResponse.json({ results: [] }, { status: 400 });
  }

  const key = query.toLowerCase();
  const now = Date.now();
  let search = searches.get(key);
  if (!search || search.expiresAt <= now) {
    if (now < nextRequestAt) return rateLimited();
    nextRequestAt = now + 1000;
    for (const [name, entry] of searches) {
      if (entry.expiresAt <= now || searches.size >= MAX_ENTRIES) searches.delete(name);
    }
    search = { expiresAt: now + CACHE_SECONDS * 1000, results: lookup(query) };
    searches.set(key, search);
  }

  try {
    const results = await search.results;
    if (results === null) {
      searches.delete(key);
      return rateLimited();
    }
    return NextResponse.json({ results });
  } catch (error) {
    searches.delete(key);
    const status = error instanceof Error && error.name === "TimeoutError" ? 504 : 502;
    return NextResponse.json({ results: [] }, { status });
  }
}
