"use client";

import Image from "next/image";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { toZonedTime } from "date-fns-tz";
import { Crosshair, Minus, Plus } from "lucide-react";
import {
  MapSearchControl,
  type GeocodeResult,
} from "@/components/map-search-control";
import { ParkingEstimator } from "@/components/parking-estimator";
import { KodeWorksCredit } from "@/components/kode-works-credit";
import type { PriceMarker } from "@/components/parking-map";
import { compareParking, priceLabel, type Stay } from "@/lib/parking-comparison";
import { ParkingContextPanel } from "@/components/parking-context-panel";
import { useGeolocation } from "@/hooks/use-geolocation";
import { useStableUserZone } from "@/hooks/use-stable-user-zone";
import { stadserfBoundaryData as stadserfBoundary } from "@/data/stadserf-boundary-data";
import {
  nextGarageExpiry,
  presentGarageOccupancy,
  refreshGarages,
  type GarageMarkerData,
} from "@/lib/garages";
import { isRelevantGermanHoliday } from "@/lib/holidays-de";
import { ENSCHEDE_GARAGES } from "@/lib/npr-garages";
import {
  hoverReplacesContext,
  withCurrentGarage,
  type HoveredMapFeature,
  type MapPanelContext,
} from "@/lib/panel-context";
import { resolveParkingAtLocation } from "@/lib/parking-status";
import { isPointInStadserf, isStadserfAccessOpen } from "@/lib/stadserf";
import { activeZoneLabelKey, zoneCollectionKey } from "@/lib/zone-labels";
import { locateUserInZones, type ZoneCollections } from "@/lib/zones";
const ParkingMap = dynamic(
  () => import("@/components/parking-map").then((m) => m.ParkingMap),
  {
    ssr: false,
    loading: () => <div className="map-shell absolute inset-0" aria-hidden />,
  },
);

const initialGarages: GarageMarkerData[] = ENSCHEDE_GARAGES.map((garage) => ({
  id: garage.id,
  label: garage.label,
  shortLabel: garage.shortLabel,
  lat: garage.fallbackLatitude,
  lon: garage.fallbackLongitude,
  capacity: garage.municipalCapacity,
  vacant: null,
  live: false,
  level: "unknown",
  lastUpdated: null,
}));

export function EnskeParkApp({ appVersion }: { appVersion: string }) {
  const { state: geoState, retry: retryGeo } = useGeolocation();
  const [zones, setZones] = useState<ZoneCollections | null>(null);
  const [zonesLoading, setZonesLoading] = useState(true);
  const [zonesError, setZonesError] = useState(false);
  const [garages, setGarages] = useState(initialGarages);

  const [followUser, setFollowUser] = useState(true);
  const [recenterToken, setRecenterToken] = useState(0);
  const [selection, setMapContext] = useState<MapPanelContext | null>(null);
  const baseContext = useMemo<MapPanelContext | null>(() => {
    if (selection?.type !== "destination") return selection;
    if (isPointInStadserf(selection.lon, selection.lat)) return { type: "stadserf" };
    // A search can finish before the zone download or while retrying it.
    const { kind, zoneRaw } = locateUserInZones(selection.lon, selection.lat, null, zones);
    return { ...selection, kind, zoneRaw };
  }, [selection, zones]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [estimatorOpen, setEstimatorOpen] = useState(false);
  const [stay, setStay] = useState<Stay>(120);
  const [chosenGarage, setChosenGarage] = useState<string | null>(null);
  const [flyTo, setFlyTo] = useState<{ lon: number; lat: number; token: number } | null>(
    null,
  );

  const [hoveredZone, setHoveredZone] = useState<HoveredMapFeature | null>(null);
  const [hoverClearToken, setHoverClearToken] = useState(0);
  const [clock, setClock] = useState<Date | null>(null);
  const [hasZoomControls, setHasZoomControls] = useState(false);
  const [zoomStep, setZoomStep] = useState<{ dir: 1 | -1; token: number } | null>(
    null,
  );

  const loadZones = useCallback(async () => {
    setZonesLoading(true);
    setZonesError(false);
    try {
      const res = await fetch("/api/zones", { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error("zones");
      const data = await res.json();
      if (data?.paid?.type !== "FeatureCollection" || !Array.isArray(data.paid.features) ||
          !data.paid.features.length || data.permit?.type !== "FeatureCollection" ||
          !Array.isArray(data.permit.features)) throw new Error("zones");
      setZones({ paid: data.paid, permit: data.permit });
    } catch {
      setZonesError(true);
      setZones(null);
    } finally {
      setZonesLoading(false);
    }
  }, []);

  const garageRequestRef = useRef(0);

  const loadGarages = useCallback(async () => {
    const requestId = ++garageRequestRef.current;
    let rows: unknown[] = [];
    try {
      const res = await fetch("/api/garages", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.garages)) rows = data.garages;
      }
    } catch {
      // An empty update removes live claims while keeping the garage markers.
    }
    if (requestId !== garageRequestRef.current) return;
    const now = Date.now();
    setGarages((current) => refreshGarages(current, rows, now));
  }, []);

  const checkGarageFreshness = useCallback(() => {
    const now = Date.now();
    setGarages((current) => current.map((garage) => presentGarageOccupancy(garage, now)));
  }, []);

  useEffect(() => {
    const expiry = nextGarageExpiry(garages);
    if (expiry == null) return;
    const id = window.setTimeout(checkGarageFreshness, Math.max(0, expiry - Date.now()));
    return () => window.clearTimeout(id);
  }, [garages, checkGarageFreshness]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadZones(), 0);
    return () => window.clearTimeout(t);
  }, [loadZones]);

  useEffect(() => {
    const media = window.matchMedia("(pointer: fine)");
    const sync = () => setHasZoomControls(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    let interval = 0;
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      void loadGarages();
    };
    const boot = window.setTimeout(refresh, 0);
    interval = window.setInterval(refresh, 60_000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        checkGarageFreshness();
        refresh();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(boot);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [loadGarages, checkGarageFreshness]);

  const position = geoState.status === "ready" ? geoState.position : null;
  const geoPending = geoState.status === "pending";

  const rawUserZone = useMemo(() => {
    if (!position || !zones) {
      return {
        kind: "outside" as const,
        zoneRaw: null,
        featureId: null,
        nearBoundary: false,
      };
    }
    return locateUserInZones(
      position.lon,
      position.lat,
      position.accuracy,
      zones,
    );
  }, [position, zones]);

  const userZone = useStableUserZone(rawUserZone, Boolean(position && zones));

  const userInStadserf = Boolean(
    position && isPointInStadserf(position.lon, position.lat),
  );

  // Recalculate per minute, even when the countdown above the map ticks every second.
  const minute = clock ? Math.floor(clock.getTime() / 60_000) : null;
  const comparison = useMemo(() => minute == null ? null : compareParking({
    context: withCurrentGarage(baseContext, garages),
    live: position && !userInStadserf && zones ? { ...userZone, ...position } : null,
    garages,
    from: new Date(minute * 60_000),
    stay,
    chosenGarage,
  }), [minute, baseContext, garages, position, userInStadserf, zones, userZone, stay, chosenGarage]);

  const alternative = comparison?.nearby?.id === chosenGarage ? comparison.nearby : null;
  const mapContext: MapPanelContext | null = useMemo(
    () => alternative ? { type: "garage", garage: alternative.garage } : baseContext,
    [alternative, baseContext],
  );
  const comparing = Boolean(estimatorOpen && comparison);
  const handlePriceSelect = useCallback((id: string) => {
    setChosenGarage(id === comparison?.nearby?.id ? id : null);
  }, [comparison]);

  const priceMarkers = useMemo<PriceMarker[]>(() => {
    if (!comparing || !comparison || searchOpen) return [];
    return [comparison.primary, comparison.nearby].flatMap((option) => {
      if (!option || option.cents == null) return [];
      const { id, kind, lon, lat, label, cents } = option;
      return [{ id, kind, lon, lat, label, price: priceLabel(cents),
        selected: id === (alternative ?? comparison.primary).id }];
    });
  }, [comparing, comparison, searchOpen, alternative]);
  const priceFitKey = priceMarkers.length && comparison
    ? [baseContext ? [comparison.primary.lon, comparison.primary.lat] : "gps",
      comparison.primary.id, comparison.nearby?.id].join("|")
    : null;

  const topRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [panelInsets, setPanelInsets] = useState({ top: 136, bottom: 220, left: 0 });
  useLayoutEffect(() => {
    const top = topRef.current;
    const inner = top?.querySelector<HTMLElement>(".park-panel-inner");
    const bottom = bottomRef.current;
    if (!top || !inner || !bottom) return;
    const measure = () => {
      const above = inner.offsetHeight + parseFloat(getComputedStyle(top).paddingTop) + 2;
      const below = bottom.offsetHeight;
      const left = top.offsetWidth < window.innerWidth ? top.offsetWidth : 0;
      setPanelInsets((prev) => prev.top === above && prev.bottom === below && prev.left === left
        ? prev : { top: above, bottom: below, left });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(inner);
    observer.observe(bottom);
    window.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const currentZoneLabelKey = useMemo(
    () => activeZoneLabelKey(userZone.kind, userZone.zoneRaw),
    [userZone.kind, userZone.zoneRaw],
  );

  const selectedZoneKey = useMemo(() => {
    if (mapContext?.type === "zone") {
      return zoneCollectionKey(mapContext.kind, mapContext.zoneRaw);
    }
    if (mapContext?.type === "destination" && mapContext.kind !== "outside") {
      return zoneCollectionKey(mapContext.kind, mapContext.zoneRaw);
    }
    if (mapContext?.type === "point" && mapContext.kind !== "outside") {
      return zoneCollectionKey(mapContext.kind, mapContext.zoneRaw);
    }
    return null;
  }, [mapContext]);

  const snapshot = useMemo(
    () =>
      resolveParkingAtLocation(
        userZone.kind,
        userZone.zoneRaw,
        clock ?? undefined,
        position,
      ),
    [userZone.kind, userZone.zoneRaw, clock, position],
  );

  const panelPoint = useMemo(() => {
    if (hoverReplacesContext(hoveredZone, mapContext)) return null;
    if (mapContext?.type === "destination") {
      return { lon: mapContext.lon, lat: mapContext.lat };
    }
    if (mapContext?.type === "point") {
      return { lon: mapContext.lon, lat: mapContext.lat };
    }
    if (mapContext?.type === "zone" && mapContext.lon != null && mapContext.lat != null) {
      return { lon: mapContext.lon, lat: mapContext.lat };
    }
    if (!mapContext && position) return { lon: position.lon, lat: position.lat };
    return null;
  }, [hoveredZone, mapContext, position]);

  const needsLiveCountdown = useMemo(() => {
    const now = clock ?? new Date();
    const hoverPreview = hoverReplacesContext(hoveredZone, mapContext) ? hoveredZone : null;
    const stadserfVisible =
      mapContext?.type === "stadserf" ||
      mapContext?.type === "stadserf-access" ||
      hoverPreview?.kind === "stadserf" ||
      hoverPreview?.kind === "stadserf-access" ||
      (mapContext == null && hoverPreview == null && userInStadserf);
    if (stadserfVisible && isStadserfAccessOpen(now)) return true;

    const hasCountdown = (kind: "paid" | "permit" | "outside", zoneRaw: string | null) => {
      if (kind !== "paid") return false;
      const snap = resolveParkingAtLocation(kind, zoneRaw, clock ?? undefined);
      return snap.paidStartsAt != null && !snap.isPaidNow;
    };
    if (mapContext == null && hasCountdown(userZone.kind, userZone.zoneRaw)) return true;
    if (
      hoverPreview &&
      (hoverPreview.kind === "paid" || hoverPreview.kind === "permit") &&
      hasCountdown(hoverPreview.kind, hoverPreview.zoneRaw)
    ) {
      return true;
    }
    if (mapContext?.type === "zone") {
      return hasCountdown(mapContext.kind, mapContext.zoneRaw);
    }
    if (mapContext?.type === "destination") {
      return hasCountdown(mapContext.kind, mapContext.zoneRaw);
    }
    if (mapContext?.type === "point") {
      return hasCountdown(mapContext.kind, mapContext.zoneRaw);
    }
    return false;
  }, [userZone.kind, userZone.zoneRaw, hoveredZone, mapContext, clock, userInStadserf]);

  useEffect(() => {
    const tick = () => setClock(new Date());
    const initial = window.setTimeout(tick, 0);
    const intervalMs = needsLiveCountdown ? 1000 : 30_000;
    const id = window.setInterval(tick, intervalMs);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(id);
    };
  }, [needsLiveCountdown]);

  const amsterdamToday = toZonedTime(clock ?? new Date(0), "Europe/Amsterdam");
  const germanHoliday = isRelevantGermanHoliday(amsterdamToday);

  const liveGarages = garages.filter((g) => g.live);
  const nearlyFullCount = liveGarages.filter(
    (g) => g.level === "full" || g.level === "busy",
  ).length;
  const busyUpgrade = germanHoliday && nearlyFullCount >= 2;

  const clearContext = useCallback(() => {
    setMapContext(null);
    setChosenGarage(null);
    setHoveredZone(null);
    setEstimatorOpen(false);
    setSearchOpen(false);
    setHoverClearToken((token) => token + 1);
  }, []);

  const handleUserMovedMap = useCallback(() => setFollowUser(false), []);

  const beginSelection = useCallback(() => {
    setFollowUser(false);
    setSearchOpen(false);
    setHoveredZone(null);
    setChosenGarage(null);
    setEstimatorOpen(true);
  }, []);

  const handleZoneSelect = useCallback(
    (payload: {
      kind: "paid" | "permit";
      zoneRaw: string | null;
      gebiedCod: string | null;
      lon?: number;
      lat?: number;
    }) => {
      beginSelection();
      setMapContext({
        type: "zone",
        kind: payload.kind,
        zoneRaw: payload.zoneRaw,
        lon: payload.lon,
        lat: payload.lat,
      });
    },
    [beginSelection],
  );

  const handleGarageSelect = useCallback((garage: GarageMarkerData) => {
    beginSelection();
    setMapContext({ type: "garage", garage });
  }, [beginSelection]);

  const handleStadserfSelect = useCallback(() => {
    beginSelection();
    setMapContext({ type: "stadserf" });
  }, [beginSelection]);

  const handleStadserfAccessSelect = useCallback((id: string) => {
    beginSelection();
    setMapContext({ type: "stadserf-access", id });
  }, [beginSelection]);

  const handleMapBackgroundClick = useCallback(
    (payload: { lon: number; lat: number }) => {
      beginSelection();
      if (!zones) return;
      const match = locateUserInZones(
        payload.lon,
        payload.lat,
        null,
        zones,
      );
      if (match.kind === "paid" || match.kind === "permit") {
        setMapContext({
          type: "zone",
          kind: match.kind,
          zoneRaw: match.zoneRaw,
          lon: payload.lon,
          lat: payload.lat,
        });
        return;
      }
      setMapContext({
        type: "point",
        lon: payload.lon,
        lat: payload.lat,
        kind: "outside",
        zoneRaw: null,
      });
    },
    [beginSelection, zones],
  );

  const handleZoneHoverChange = useCallback((hover: HoveredMapFeature | null) => {
    setHoveredZone(hover);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (searchOpen) {
        setSearchOpen(false);
        return;
      }
      if (mapContext == null && !comparing) return;
      event.preventDefault();
      clearContext();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [clearContext, comparing, mapContext, searchOpen]);

  const handleSearchSelect = useCallback(
    (result: GeocodeResult) => {
      beginSelection();
      setFlyTo({ lon: result.lon, lat: result.lat, token: Date.now() });
      setMapContext({
        type: "destination",
        label: result.label,
        lon: result.lon,
        lat: result.lat,
        kind: "outside",
        zoneRaw: null,
      });
    },
    [beginSelection],
  );

  const destinationPin = useMemo(() => selection?.type === "destination"
    ? { lon: selection.lon, lat: selection.lat }
    : null, [selection]);

  return (
    <div
      className="relative h-[100dvh] w-full overflow-hidden bg-[var(--background)]"
      data-comparison={comparing && !searchOpen}
      style={{ "--cost-height": `${panelInsets.bottom}px` } as CSSProperties}
    >
      <div className="map-vignette pointer-events-none absolute inset-0 z-[1]" aria-hidden />
      <ParkingMap
        zones={zones}
        position={position}
        followUser={followUser}
        onUserMovedMap={handleUserMovedMap}
        onZoneSelect={handleZoneSelect}
        onGarageSelect={handleGarageSelect}
        onStadserfSelect={handleStadserfSelect}
        onStadserfAccessSelect={handleStadserfAccessSelect}
        garages={garages}
        stadserfBoundary={stadserfBoundary}
        destination={destinationPin}
        priceMarkers={priceMarkers}
        priceFitKey={priceFitKey && `${priceFitKey}|${panelInsets.left}`}
        onPriceSelect={handlePriceSelect}
        panelInsets={panelInsets}
        flyTo={flyTo}
        onMapBackgroundClick={handleMapBackgroundClick}
        recenterToken={recenterToken}
        zoomStep={zoomStep}
        activeZoneLabelKey={currentZoneLabelKey}
        selectedZoneKey={selectedZoneKey}
        hoverClearToken={hoverClearToken}
        stadserfSelected={
          mapContext?.type === "stadserf" || mapContext?.type === "stadserf-access"
        }
        stadserfCurrent={userInStadserf}
        selectedAccessId={
          mapContext?.type === "stadserf-access" ? mapContext.id : null
        }
        selectedGarageId={mapContext?.type === "garage" ? mapContext.garage.id : null}
        selectionActive={searchOpen || comparing || (mapContext != null && mapContext.type !== "live")}
        onZoneHoverChange={handleZoneHoverChange}
      />

      <div
        ref={topRef}
        className="park-status-dock pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center"
        hidden={searchOpen}
        style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}
      >
        <ParkingContextPanel
          appVersion={appVersion}
          snapshot={snapshot}
          locationKind={userZone.kind}
          nearBoundary={userZone.nearBoundary}
          zonesLoading={zonesLoading}
          zonesError={zonesError}
          geoPending={geoPending}
          geoDenied={geoState.status === "denied"}
          geoUnavailableMessage={
            geoState.status === "unavailable" ? geoState.message : null
          }
          onRetryGeo={() => {
            setFollowUser(true);
            retryGeo();
          }}
          germanHoliday={germanHoliday}
          busyUpgrade={busyUpgrade}
          mapContext={withCurrentGarage(mapContext, garages)}
          hoveredZone={withCurrentGarage(hoveredZone, garages)}
          userInStadserf={userInStadserf}
          onRetryZones={loadZones}
          onClearContext={clearContext}
          clock={clock ?? undefined}
          panelLon={panelPoint?.lon ?? null}
          panelLat={panelPoint?.lat ?? null}
        />
      </div>

      <div
        ref={bottomRef}
        className="park-cost-dock pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center"
        hidden={!comparison || searchOpen}
      >
        {comparison && (
          <ParkingEstimator
            comparison={comparison}
            live={baseContext == null && !alternative}
            garageSelected={Boolean(alternative)}
            stay={stay}
            onStay={setStay}
            open={estimatorOpen}
            onOpen={(open) => {
              setHoveredZone(null);
              setEstimatorOpen(open);
            }}
            onSelect={handlePriceSelect}
          />
        )}
      </div>

      <footer
        className="map-attribution pointer-events-none absolute z-[25]"
        data-costs={Boolean(comparison && !searchOpen)}
        aria-label="Kaartbronnen en ontwikkeling"
      >
        {!searchOpen && mapContext?.type !== "info" && <KodeWorksCredit />}
        <p className="map-attribution-text">
          <a
            className="map-attribution-link"
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
          >
            © OpenStreetMap
          </a>
          {" · "}
          <a
            className="map-attribution-link"
            href="https://openfreemap.org"
            target="_blank"
            rel="noopener noreferrer"
          >
            OpenFreeMap
          </a>
        </p>
      </footer>

      <div
        className="map-controls map-control-dock absolute z-20 items-end"
        data-search={searchOpen}
        style={{
          right: "max(12px, env(safe-area-inset-right))",
        }}
      >
        <MapSearchControl
          open={searchOpen}
          onOpenChange={setSearchOpen}
          onSelect={handleSearchSelect}
          garages={garages}
          clock={clock ?? undefined}
          onGarageSelect={(garage) => {
            handleGarageSelect(garage);
            if (garage.lon != null && garage.lat != null) {
              setFlyTo({ lon: garage.lon, lat: garage.lat, token: Date.now() });
            }
          }}
        />
        <button
          type="button"
          className={`map-float-btn${followUser && position ? " map-float-btn--active" : ""}`}
          aria-label="Naar mijn locatie"
          disabled={geoPending}
          onClick={() => {
            clearContext();
            if (!position) retryGeo();
            setFollowUser(true);
            setRecenterToken((t) => t + 1);
          }}
        >
          <Crosshair className="h-[1.125rem] w-[1.125rem]" strokeWidth={2} aria-hidden />
        </button>
        {hasZoomControls && (
          <div className="map-zoom-dock flex w-[var(--control-size)] flex-col overflow-hidden">
            <button
              type="button"
              className="map-float-btn map-float-btn--zoom"
              aria-label="Inzoomen"
              onClick={() => setZoomStep({ dir: 1, token: Date.now() })}
            >
              <Plus className="h-[1.125rem] w-[1.125rem]" strokeWidth={2} aria-hidden />
            </button>
            <button
              type="button"
              className="map-float-btn map-float-btn--zoom"
              aria-label="Uitzoomen"
              onClick={() => setZoomStep({ dir: -1, token: Date.now() })}
            >
              <Minus className="h-[1.125rem] w-[1.125rem]" strokeWidth={2} aria-hidden />
            </button>
          </div>
        )}
        {mapContext == null && !searchOpen && (
          <button
            type="button"
            className="map-float-btn"
            aria-label="Over Enske Park"
            onClick={() => { clearContext(); setMapContext({ type: "info" }); }}
          >
            <Image
              src="/icon.png"
              alt=""
              width={22}
              height={22}
              className="map-float-app-icon"
            />
          </button>
        )}
      </div>
    </div>
  );
}
