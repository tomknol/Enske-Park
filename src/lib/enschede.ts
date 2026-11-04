/**
 * Generous envelope around Enschede municipality.
 * Tight enough to keep Hengelo and further cities out.
 */
export const ENSCHEDE_BOUNDS = {
  minLat: 52.18,
  maxLat: 52.28,
  minLon: 6.8,
  maxLon: 7,
} as const;

export function isInEnschede(lon: number, lat: number): boolean {
  return (
    lat >= ENSCHEDE_BOUNDS.minLat &&
    lat <= ENSCHEDE_BOUNDS.maxLat &&
    lon >= ENSCHEDE_BOUNDS.minLon &&
    lon <= ENSCHEDE_BOUNDS.maxLon
  );
}
