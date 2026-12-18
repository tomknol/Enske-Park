import { expect, test } from "@playwright/test";

const start = new Date("2026-10-12T10:00:00Z");
const vanHeek = { latitude: 52.216916, longitude: 6.901198, accuracy: 5 };

test.use({ permissions: ["geolocation"], geolocation: vanHeek });

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: start });
  await page.route("**/api/garages", (route) => route.fulfill({ json: { garages: [] } }));
  await page.route("https://tiles.openfreemap.org/styles/dark", (route) =>
    route.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      json: {
        version: 8,
        sources: {},
        layers: [{ id: "background", type: "background" }],
      },
    }),
  );
  await page.route("**/api/zones", (route) =>
    route.fulfill({
      json: {
        permit: { type: "FeatureCollection", features: [] },
        paid: {
          type: "FeatureCollection",
          features: [{
            type: "Feature",
            id: 1,
            properties: { layer: "paid", ZONE: "1", GEBIED_COD: "153-V1" },
            geometry: {
              type: "Polygon",
              coordinates: [[
                [6.889, 52.213], [6.907, 52.213], [6.907, 52.225],
                [6.889, 52.225], [6.889, 52.213],
              ]],
            },
          }],
        },
      },
    }),
  );
});

test("a failed zone request offers a retry without claiming free parking", async ({ page }) => {
  await page.route("**/api/zones", (route) => route.fulfill({ status: 503 }), { times: 1 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Parkeerzones niet geladen" })).toBeVisible();
  await expect(page.getByText("Nu gratis", { exact: true })).toBeHidden();

  await page.getByRole("button", { name: "Opnieuw laden" }).click();
  await expect(page.getByText("Zone 1", { exact: true })).toBeVisible();
  await expect(page.getByText("€ 3,85 / uur", { exact: true })).toBeVisible();
});

test("the first GPS fix with 35 m accuracy shows the paid zone and a warning", async ({ page, context }) => {
  await context.setGeolocation({ ...vanHeek, accuracy: 35 });
  await page.goto("/");
  await expect(page.getByText("Zone 1", { exact: true })).toBeVisible();
  await expect(page.getByText("Dicht bij zonegrens")).toBeVisible();
});

test("the 2027 rate opens a three-hour estimate warning about higher street rates", async ({ page }) => {
  await page.clock.setSystemTime(new Date("2027-01-04T15:00:00Z"));
  await page.goto("/");
  await expect(page.getByText("€ 3,90 / uur")).toBeVisible();
  await page.getByRole("button", { name: "Parkeerkosten berekenen" }).click();
  await expect(page.getByRole("button", { name: "Parkeerkosten inklappen" })).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: "3 uur", exact: true }).click();
  await expect(page.getByLabel("Geschat totaal")).toHaveText("€ 11,70");
  await expect(page.getByText("Op sommige straten na 2 uur € 5,80/u")).toBeVisible();
});

test("GPS updates the parking status when leaving a paid zone", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.getByText("Zone 1", { exact: true })).toBeVisible();
  await expect(page.getByText("€ 3,85 / uur", { exact: true })).toBeVisible();

  await context.setGeolocation({ ...vanHeek, longitude: 6.912 });
  await expect(page.getByText("Geen betaalzone", { exact: true })).toBeVisible();
  await expect(page.getByText("Volgens gemeentelijke zonekaart")).toBeVisible();
  await expect(page.getByRole("region", { name: "Parkeerkosten" })).toBeHidden();
});

test("an open garage panel follows the live count and drops it before the next poll", async ({
  page,
  hasTouch,
}) => {
  let reading = { freeSpaces: 12, updatedAt: start.getTime() - 215_000 };
  await page.route("**/api/garages", (route) =>
    route.fulfill({
      json: {
        garages: [{
          id: "1a39c8e9-91f9-40d9-bdf3-ce1f6e438a14",
          label: "H.J. van Heekgarage",
          shortLabel: "Van Heek",
          latitude: vanHeek.latitude,
          longitude: vanHeek.longitude,
          capacity: 1700,
          live: true,
          ...reading,
        }],
      },
    }),
  );
  await page.goto("/");
  await expect(page.getByText("Zone 1", { exact: true })).toBeVisible();

  // GPS centers the canvas on the garage. Wait for the WebGL hit layer to be ready.
  const map = page.getByLabel("Kaart Enschede");
  await expect(map).toHaveAttribute("aria-busy", "false");
  const canvas = map.locator("canvas");
  if (hasTouch) await canvas.tap();
  else await canvas.click();
  await expect(page.getByTitle("Garage Van Heek", { exact: true })).toBeVisible();
  const close = page.getByRole("button", { name: "Selectie sluiten" });
  await expect(close).toBeVisible();
  await expect(page.getByText("12 plekken vrij", { exact: true })).toBeVisible();

  // The refreshed count expires 40 seconds after the first one-minute poll.
  reading = { freeSpaces: 0, updatedAt: start.getTime() - 200_000 };
  await page.clock.fastForward(60_000);
  await expect(page.getByText("Vol", { exact: true })).toBeVisible();

  await page.clock.fastForward(41_000);
  await expect(page.getByText("€ 3,35 / uur", { exact: true })).toBeVisible();
  await expect(page.getByText("Vol", { exact: true })).toBeHidden();
  await expect(page.getByText("Bezetting onbekend", {exact: true})).toBeVisible();
  await expect(close).toBeVisible();
});

test.describe("parking without GPS", () => {
  test.use({ permissions: [] });

  test("opens Kode Works separately and keeps the map sources accessible", async ({ page, context }) => {
    const url = "https://kode-works.vercel.app/";
    const name = "developed by Kode Works (opens in a new tab)";
    await context.route(url, (route) => route.fulfill({ contentType: "text/html", body: "<title>Kode Works</title>" }));
    await page.goto("/");
    const credit = page.getByRole("link", { name, exact: true });
    await expect(credit).toHaveText("developed by Kode Works");
    await expect(credit).toHaveAttribute("href", url);
    await expect(credit).toHaveAttribute("rel", /noopener/);
    await expect(credit).toBeInViewport({ ratio: 1 });
    await expect(credit).toHaveCSS("min-height", "44px");
    await credit.focus();
    const opened = page.waitForEvent("popup");
    await credit.press("Enter");
    const website = await opened;
    await expect(website).toHaveURL(url);
    await website.close();

    await page.getByRole("button", { name: "Over Enske Park" }).click();
    const info = page.getByRole("region", { name: "Parkeerstatus" });
    const infoCredit = info.getByRole("link", { name, exact: true });
    await expect(infoCredit).toBeVisible();
    await expect(infoCredit).toHaveText("developed by Kode Works");
    await expect(info.getByText(/^v\d+\.\d+\.\d+$/)).toBeVisible();
    await expect(credit).toHaveCount(1);
    await expect(page.getByRole("link", { name: /OpenStreetMap/ })).toBeVisible();
    await expect(page.getByRole("link", { name: "OpenFreeMap" })).toBeVisible();
  });

  test("finds a garage locally, with special conditions and no false occupancy", async ({ page }) => {
    const queries: string[] = [];
    await page.route("**/api/geocode**", (route) => {
      queries.push(route.request().url());
      return route.fulfill({ json: { results: [] } });
    });
    await page.goto("/");
    await expect(page.getByText("Kies een zone of zoek op adres.")).toBeVisible();
    const search = page.getByRole("button", { name: "Zoek adres in Enschede" });
    await search.click();
    const input = page.getByRole("searchbox", { name: "Adres of garage" });
    await expect(input).toBeFocused();
    const list = page.getByRole("list", { name: "Zoekresultaten" });
    await expect(list.getByRole("button")).toHaveCount(6);
    await expect(list.getByText("Alleen za–zo")).toBeVisible();
    await expect(list.getByText("Eerste 2 uur gratis")).toBeVisible();
    await input.fill("irene");
    await expect(list.getByRole("button")).toHaveCount(1);
    await input.press("ArrowDown");
    const result = list.getByRole("button", { name: /Irene/ });
    await expect(result).toBeFocused();
    await result.press("Enter");
    const panel = page.getByRole("region", { name: "Parkeerstatus" });
    await expect(panel.getByTitle("Garage Irene", { exact: true })).toBeVisible();
    await expect(panel.getByText(/Bezetting onbekend/)).toBeVisible();
    await search.click();
    await input.press("Escape");
    await expect(search).toBeFocused();
    await expect(panel.getByTitle("Garage Irene", { exact: true })).toBeVisible();
    expect(queries).toHaveLength(0);
  });

  test("search recovers from an error and distinguishes Stationsplein from the Stadserf", async ({ page }) => {
    await page.clock.setSystemTime(new Date("2027-01-04T10:00:00Z"));
    let requests = 0;
    await page.route("**/api/geocode**", (route) => {
      if (++requests === 1) return route.fulfill({ status: 502 });
      const label = new URL(route.request().url()).searchParams.get("q");
      const point = label === "Stationsplein"
        ? { lon: 6.8918, lat: 52.22261 }
        : { lon: 6.8945, lat: 52.2212 };
      return route.fulfill({ json: { results: [{ ...point, label, fullLabel: label }] } });
    });
    await page.goto("/");
    const search = page.getByRole("button", { name: "Zoek adres in Enschede" });
    const input = page.getByRole("searchbox");
    await search.click();
    await input.fill("Stationsplein");
    await expect(page.getByText(/Zoek dit adres met Enter/)).toBeVisible();
    expect(requests).toBe(0);
    await input.press("Enter");
    await expect(page.getByText(/Adres zoeken lukt nu niet/)).toBeVisible();
    await page.getByRole("button", { name: "Zoeken", exact: true }).click();
    await page.getByRole("button", { name: "Stationsplein" }).click();
    await expect(page.getByText("Na 2 uur € 5,80/u")).toBeVisible();
    await page.getByRole("button", { name: "3 uur", exact: true }).click();
    await expect(page.getByLabel("Geschat totaal")).toHaveText("€ 13,60");
    await search.click();
    await input.fill("Binnenstad");
    await input.press("Enter");
    await page.getByRole("button", { name: "Binnenstad" }).click();
    await expect(page.getByRole("region", { name: "Parkeerkosten" })).toBeHidden();
    await expect(page.getByRole("button", { name: /Route naar/ })).toHaveCount(0);
    await expect(page.getByText("STADSERF", { exact: true })).toBeVisible();
    await expect(page.getByText(/€ 19,15/)).toBeVisible();
    await expect(page.getByText("Zone 1", { exact: true })).toHaveCount(0);
  });
});

test("compares the same stay on the street and at Station and offers directions to either", async ({ page }) => {
  await page.route("**/api/geocode**", (route) => route.fulfill({
    json: { results: [{ label: "Stationsplein", lon: 6.8918, lat: 52.22261 }] },
  }));
  await page.goto("/");
  await page.getByRole("button", { name: "Zoek adres in Enschede" }).click();
  const input = page.getByRole("searchbox");
  await input.fill("Stationsplein");
  await input.press("Enter");
  await page.getByRole("button", { name: "Stationsplein" }).click();
  await expect(page.getByText("Elke 30 minuten opnieuw aanmelden")).toBeVisible();
  const costs = page.getByRole("region", { name: "Parkeerkosten" });
  const total = costs.getByLabel("Geschat totaal");
  await expect(total).toHaveText("€ 7,70");
  await expect(costs.getByText(/€ 1,00 goedkoper/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Straat € 7,70", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Route naar Stationsplein" }).click();
  const dialog = page.getByRole("dialog", { name: "Route plannen" });
  await expect(dialog.getByRole("link", { name: "Google Maps" })).toHaveAttribute("href", /destination=52\.22261%2C6\.8918&travelmode=driving/);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(costs).toBeVisible();

  await costs.getByRole("button", { name: "1 uur", exact: true }).click();
  await expect(total).toHaveText("€ 3,85");
  const station = page.getByRole("button", { name: "Garage Station € 3,35", exact: true });
  await station.click();
  await expect(station).toHaveAttribute("aria-pressed", "true");
  await expect(total).toHaveText("€ 3,35");
  await expect(costs.getByRole("button", { name: "1 uur", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Route naar Garage Station" }).click();
  await expect(dialog.getByRole("link", { name: "Apple Kaarten" })).toHaveAttribute("href", /destination=52\.22163%2C6\.891746&mode=driving/);
  await dialog.getByRole("button", { name: "Routes sluiten" }).click();
  await costs.getByRole("button", { name: /Op straat/ }).click();
  await expect(total).toHaveText("€ 3,85");
  await expect(page.getByTitle("Stationsplein", { exact: true })).toBeVisible();
  await costs.getByRole("combobox").selectOption("until18");
  await expect(total).toHaveText("€ 23,10");
  await costs.getByRole("button", { name: "Parkeerkosten inklappen" }).click();
  await expect(page.getByRole("button", { name: /^Straat €/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Selectie sluiten" }).click();
  await expect(page.getByText("Je locatie", { exact: true })).toBeVisible();
});

test("street and garage prices stay tappable on compact screens after rotating", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route("**/api/geocode**", (route) => route.fulfill({
    json: { results: [{ label: "Stationsplein", lon: 6.8918, lat: 52.22261 }] },
  }));
  await page.goto("/");
  await page.getByRole("button", { name: "Zoek adres in Enschede" }).click();
  await page.getByRole("searchbox").fill("Stationsplein");
  await page.getByRole("searchbox").press("Enter");
  await page.getByRole("button", { name: "Stationsplein" }).click();

  const garage = page.getByRole("button", { name: "Garage Station € 6,70", exact: true });
  const street = page.getByRole("button", { name: "Straat € 7,70", exact: true });
  for (const viewport of [{ width: 320, height: 568 }, { width: 812, height: 375 }]) {
    await page.setViewportSize(viewport);
    await garage.click();
    await expect(garage).toHaveAttribute("aria-pressed", "true");
    for (const button of [street, garage]) {
      await expect(button).toBeInViewport({ ratio: 1 });
      await expect.poll(() => button.evaluate((element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        // Catch partial overlap too, e.g. if the search button obscures only the price.
        return [left + 10, right - 10].every((x) =>
          [top + 10, bottom - 10].every((y) => element.contains(document.elementFromPoint(x, y))));
      })).toBe(true);
    }
    await street.click();
    await expect(street).toHaveAttribute("aria-pressed", "true");
  }
});
