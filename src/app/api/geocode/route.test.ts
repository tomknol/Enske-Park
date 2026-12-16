import { afterEach, beforeEach, expect, it, vi } from "vitest";

const upstream = vi.fn<typeof fetch>();
let search: (q: string) => Promise<Response>;

beforeEach(async () => {
  vi.resetModules(); // Reset the route's cache and rate limit between cases.
  vi.useFakeTimers();
  vi.stubGlobal("fetch", upstream.mockReset());
  const { GET } = await import("./route");
  search = (q) => GET(new Request(`http://localhost/api/geocode?${new URLSearchParams({ q })}`));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("rejects invalid addresses before contacting the provider", async () => {
  for (const q of ["  ", "x", "!!", "a".repeat(121)]) {
    expect((await search(q)).status).toBe(400);
  }
  expect(upstream).not.toHaveBeenCalled();
});

it("shares normalized searches, keeps valid local results and refreshes after a day", async () => {
  const hit = { display_name: "Oude Markt, Enschede", lat: "52.22", lon: "6.89" };
  upstream.mockImplementation(async () =>
    Response.json([hit, { ...hit, lon: "5.12" }, { ...hit, lat: "52.22x" }, null]),
  );
  const responses = await Promise.all([search(" Oude  Markt "), search("oude markt")]);
  responses.push(await search("OUDE MARKT"));
  for (const response of responses) {
    expect(await response.json()).toEqual({
      results: [{ label: "Oude Markt", fullLabel: hit.display_name, lat: 52.22, lon: 6.89 }],
    });
  }
  expect(upstream).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(86_400_000);
  await search("Oude Markt");
  expect(upstream).toHaveBeenCalledTimes(2);
});

it("enforces one request per second and respects the provider's longer cooldown", async () => {
  upstream
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "10" } }))
    .mockResolvedValueOnce(Response.json([]));
  expect((await search("Markt")).status).toBe(200);
  expect((await search("Station")).status).toBe(429);
  vi.advanceTimersByTime(1000);
  const limited = await search("Station");
  expect(limited.status).toBe(429);
  expect(limited.headers.get("Retry-After")).toBe("10");
  vi.advanceTimersByTime(9000);
  expect((await search("Brink")).status).toBe(429);
  vi.advanceTimersByTime(1000);
  expect((await search("Station")).status).toBe(200);
  expect(upstream).toHaveBeenCalledTimes(3);
});

it("does not cache malformed responses or timeouts", async () => {
  upstream
    .mockResolvedValueOnce(Response.json({ error: "invalid" }))
    .mockRejectedValueOnce(new DOMException("Timeout", "TimeoutError"))
    .mockResolvedValueOnce(Response.json([]));
  expect((await search("Markt")).status).toBe(502);
  vi.advanceTimersByTime(1000);
  expect((await search("Markt")).status).toBe(504);
  vi.advanceTimersByTime(1000);
  expect((await search("Markt")).status).toBe(200);
});

it("distinguishes postcodes and removes repeated labels on the same street", async () => {
  const hit = { display_name: "Stationsplein, Enschede, 7511 JT, Nederland", lat: "52.22255", lon: "6.89215" };
  upstream.mockResolvedValueOnce(Response.json([
    hit,
    { ...hit, lon: "6.89217" },
    { ...hit, display_name: "Stationsplein, Enschede, 7511 JE, Nederland", lon: "6.89131" },
  ]));
  const { results } = await (await search("Stationsplein")).json();
  expect(results.map(({ label }: { label: string }) => label)).toEqual([
    "Stationsplein · 7511 JT", "Stationsplein · 7511 JE",
  ]);
});
