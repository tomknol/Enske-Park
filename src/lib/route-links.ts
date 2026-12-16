/** Both providers expect latitude first. Let the navigation app determine the origin. */
export function routeLinks({ lon, lat }: { lon: number; lat: number }) {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 90) {
    return [];
  }

  const destination = `${lat},${lon}`;
  const google = new URLSearchParams({ api: "1", destination, travelmode: "driving" });
  const apple = new URLSearchParams({ destination, mode: "driving" });
  return [
    { name: "Google Maps", href: `https://www.google.com/maps/dir/?${google}` },
    { name: "Apple Kaarten", href: `https://maps.apple.com/directions?${apple}` },
  ];
}
