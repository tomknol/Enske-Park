"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { KodeWorksCredit } from "@/components/kode-works-credit";
import { StreetSummary, GarageSummary } from "@/components/parking-summary";
import type { LocationKind, ParkingSnapshot, StatusPanelContext } from "@/lib/parking-status";
import { resolveParkingAtLocation } from "@/lib/parking-status";
import {
  hoverReplacesContext,
  type HoveredMapFeature,
  type MapPanelContext,
} from "@/lib/panel-context";
import {
  getStadserfAccessPoint,
  stadserfAccessDirectionLabel,
  stadserfAccessHoverDirection,
  type StadserfAccessPoint,
} from "@/lib/stadserf-access";
import {
  isStadserfAccessOpen,
  resolveStadserfStatus,
  stadserfAccessHoverFact,
  stadserfAccessWindowCopy,
  stadserfSelectedDetails,
} from "@/lib/stadserf";
import { useIslandHeight } from "@/hooks/use-island-height";
import { MOTION, motionMs, prefersReducedMotion } from "@/lib/motion";
import { hoverMotionId, panelMotionKey } from "@/lib/panel-motion";

type ParkingContextPanelProps = {
  appVersion: string;
  snapshot: ParkingSnapshot;
  locationKind: LocationKind | "outside";
  nearBoundary: boolean;
  zonesLoading: boolean;
  zonesError: boolean;
  geoPending: boolean;
  geoDenied: boolean;
  geoUnavailableMessage: string | null;
  onRetryGeo: () => void;
  onRetryZones: () => void;
  germanHoliday: boolean;
  busyUpgrade: boolean;
  mapContext: MapPanelContext | null;
  hoveredZone: HoveredMapFeature | null;
  userInStadserf: boolean;
  onClearContext: () => void;
  clock?: Date;
  panelLon: number | null;
  panelLat: number | null;
};

type PanelTone = "paid" | "free" | "permit" | "neutral" | "stadserf";

type PanelEdge = "free" | "premium" | "paid" | "permit" | "stadserf" | "garage" | "neutral";

type ModuleCells = {
  left: string;
  center: string;
  right: string;
  rightMode?: "rate" | "free" | "permit" | "access" | "exemption" | "empty";
  secondary: string;
  tone?: PanelTone;
  edge?: PanelEdge;
};

function edgeFromTone(tone: PanelTone): PanelEdge {
  if (tone === "stadserf") return "stadserf";
  if (tone === "permit") return "permit";
  if (tone === "free") return "free";
  if (tone === "paid") return "paid";
  return "neutral";
}

function extraNotes(
  context: StatusPanelContext,
  nearBoundary: boolean,
  germanHoliday: boolean,
  busyUpgrade: boolean,
): string[] {
  const extras: string[] = [];
  if (context === "live" && nearBoundary) extras.push("Dicht bij zonegrens");
  if (busyUpgrade) extras.push("Extra druk in centrum");
  else if (germanHoliday) extras.push("Duitse feestdag — drukker");
  return extras;
}

function priceCellClass(
  mode: "rate" | "free" | "permit" | "access" | "exemption" | "empty",
): string {
  if (mode === "rate" || mode === "empty") return "park-module-price tabular-nums";
  if (mode === "free") return "park-module-price park-module-price--free tabular-nums";
  if (mode === "access") return "park-module-price park-module-price--access tabular-nums";
  if (mode === "exemption") {
    return "park-module-price park-module-price--exemption tabular-nums";
  }
  return "park-module-price park-module-price--permit tabular-nums";
}

function StatusModule({
  left,
  center,
  right,
  rightMode = "rate",
  secondary,
  tone = "neutral",
  edge,
  onClear,
  children,
}: ModuleCells & {
  onClear?: () => void;
  children?: ReactNode;
}) {
  return (
    <div
      data-tone={tone}
      data-edge={edge ?? edgeFromTone(tone)}
    >
      {onClear && <PanelClose onClear={onClear} />}
      <div className="park-module-row" aria-live={edge === "garage" ? "polite" : undefined} aria-atomic="true">
        <div className="park-module-col park-module-col--left">
          <span className="park-module-time tabular-nums">{left}</span>
        </div>
        <div className="park-module-col park-module-col--center">
          <span className="park-module-zone">{center}</span>
        </div>
        <div className="park-module-col park-module-col--right">
          <span className={priceCellClass(rightMode)}>{right}</span>
        </div>
      </div>
      <p className="park-module-secondary">{secondary}</p>
      {children}
    </div>
  );
}

function panelSignature(props: ParkingContextPanelProps): string {
  const clock = props.clock ?? new Date();
  const accessOpen = isStadserfAccessOpen(clock);
  if (props.zonesError && !props.mapContext && !props.hoveredZone) {
    return panelMotionKey({
      error: true,
      hover: null,
      context: null,
      paid: null,
      accessOpen: null,
      geo: "ok",
    });
  }

  const hovered = hoverReplacesContext(props.hoveredZone, props.mapContext)
    ? props.hoveredZone
    : null;
  if (hovered) {
    const hover = hovered;
    const zoneHover = hover.kind === "paid" || hover.kind === "permit";
    const snap = zoneHover
      ? resolveParkingAtLocation(hover.kind, hover.zoneRaw, clock)
      : null;
    const timed =
      hover.kind === "stadserf" || hover.kind === "stadserf-access";
    return panelMotionKey({
      error: false,
      hover: hoverMotionId(hover),
      context: null,
      paid: snap ? snap.isPaidNow : null,
      accessOpen: timed ? accessOpen : null,
      geo: "ok",
    });
  }

  const context = props.mapContext;
  if (context?.type === "info") {
    return panelMotionKey({
      error: false,
      hover: null,
      context: "info",
      paid: null,
      accessOpen: null,
      geo: "ok",
    });
  }
  if (context?.type === "garage") {
    return panelMotionKey({
      error: false,
      hover: null,
      context: `garage:${context.garage.id}`,
      paid: null,
      accessOpen: null,
      geo: "ok",
    });
  }
  if (context?.type === "stadserf" || (props.userInStadserf && context == null && !props.geoDenied && !props.geoUnavailableMessage)) {
    return panelMotionKey({
      error: false,
      hover: null,
      context: "stadserf",
      paid: null,
      accessOpen,
      geo: "ok",
    });
  }
  if (context?.type === "stadserf-access") {
    return panelMotionKey({
      error: false,
      hover: null,
      context: `access:${context.id}`,
      paid: null,
      accessOpen,
      geo: "ok",
    });
  }
  if (context?.type === "zone" || context?.type === "point" || context?.type === "destination") {
    const point =
      context.type === "point" || context.type === "destination"
        ? { lon: context.lon, lat: context.lat }
        : context.lon != null && context.lat != null
          ? { lon: context.lon, lat: context.lat }
          : null;
    const snap = resolveParkingAtLocation(context.kind, context.zoneRaw, clock, point);
    const id =
      context.type === "zone"
        ? `zone:${context.kind}:${context.zoneRaw ?? ""}`
        : context.type === "destination"
          ? `destination:${context.lon},${context.lat}`
          : `point:${context.lon},${context.lat}`;
    return panelMotionKey({
      error: false,
      hover: null,
      context: id,
      paid: snap.isPaidNow,
      accessOpen: null,
      geo: "ok",
    });
  }

  if (props.geoDenied || props.geoUnavailableMessage) {
    return panelMotionKey({
      error: false,
      hover: null,
      context: null,
      paid: null,
      accessOpen: null,
      geo: props.geoDenied ? "denied" : "unavailable",
    });
  }
  if (props.geoPending || props.zonesLoading) {
    return panelMotionKey({
      error: false,
      hover: null,
      context: null,
      paid: null,
      accessOpen: null,
      geo: "pending",
    });
  }

  return panelMotionKey({
    error: false,
    hover: null,
    context: `live:${props.snapshot.zone ?? props.locationKind}`,
    paid: props.snapshot.isPaidNow,
    accessOpen: null,
    geo: "ok",
  });
}

function PanelCrossfade({
  signature,
  children,
}: {
  signature: string;
  children: ReactNode;
}) {
  const liveRef = useRef(children);
  const [active, setActive] = useState(signature);
  const [outgoing, setOutgoing] = useState<{ key: string; node: ReactNode } | null>(
    null,
  );
  const fadeId = useRef(0);

  useLayoutEffect(() => {
    if (active === signature) return;
    const reduced = prefersReducedMotion();
    setOutgoing(
      reduced ? null : { key: `${active}:${fadeId.current++}`, node: liveRef.current },
    );
    setActive(signature);
  }, [active, signature]);

  useEffect(() => {
    liveRef.current = children;
  }, [children]);

  useEffect(() => {
    if (!outgoing) return;
    const timer = window.setTimeout(() => setOutgoing(null), motionMs(MOTION.panelIn));
    return () => window.clearTimeout(timer);
  }, [outgoing]);

  return (
    <div className="park-panel-content">
      {outgoing ? (
        <div className="park-panel-layer is-out" key={outgoing.key} inert aria-hidden>
          {outgoing.node}
        </div>
      ) : null}
      <div className={outgoing ? "park-panel-layer is-in" : "park-panel-layer"}>
        {children}
      </div>
    </div>
  );
}

export function ParkingContextPanel(props: ParkingContextPanelProps) {
  const { ref, height, canAnimate } = useIslandHeight();

  return (
    <div
      role="region"
      aria-label="Parkeerstatus"
      className={`park-panel park-panel--island pointer-events-auto${canAnimate ? " is-ready" : ""}`}
      style={canAnimate && height != null ? { height: height + 2 } : undefined}
    >
      <div ref={ref} className="park-panel-inner">
        <PanelCrossfade signature={panelSignature(props)}>
          <PanelContents {...props} />
        </PanelCrossfade>
      </div>
    </div>
  );
}

function PanelContents(props: ParkingContextPanelProps) {
  const [showGeoHelp, setShowGeoHelp] = useState(false);
  const {
    snapshot,
    nearBoundary,
    zonesLoading,
    zonesError,
    geoPending,
    geoDenied,
    geoUnavailableMessage,
    onRetryGeo,
    germanHoliday,
    busyUpgrade,
    mapContext,
    hoveredZone,
    userInStadserf,
    onClearContext,
    clock,
    panelLon,
    panelLat,
  } = props;

  if (hoverReplacesContext(hoveredZone, mapContext) &&
      (!(zonesLoading || zonesError) || hoveredZone.kind === "garage" ||
        hoveredZone.kind === "stadserf" || hoveredZone.kind === "stadserf-access")) {
    if (hoveredZone.kind === "garage") {
      return <GarageSummary garage={hoveredZone.garage} clock={clock} preview />;
    }
    if (hoveredZone.kind === "stadserf-access") {
      const access = getStadserfAccessPoint(hoveredZone.id);
      if (access) return <AccessHoverModule access={access} clock={clock} />;
      return <StadserfModule clock={clock} />;
    }
    if (hoveredZone.kind === "stadserf") {
      return <StadserfModule clock={clock} />;
    }
    const snap = resolveParkingAtLocation(
      hoveredZone.kind, hoveredZone.kind === "outside" ? null : hoveredZone.zoneRaw, clock,
    );
    return <StreetSummary snapshot={snap} clock={clock} location="Op de kaart"
      notes={extraNotes("hover", false, germanHoliday, busyUpgrade)} />;
  }

  if (mapContext?.type === "info") {
    return (
      <div data-tone="neutral">
        <PanelClose onClear={onClearContext} />
        <Image
          src="/icon.png"
          alt=""
          width={64}
          height={64}
          className="park-info-icon"
        />
        <p className="park-info-title">ENSKE PARK</p>
        <p className="park-info-body">
          Onofficieel hulpmiddel voor parkeren in Enschede. Dit is geen app van de
          gemeente. Borden en aanwijzingen ter plaatse zijn leidend.
        </p>
        <p className="park-info-body">
          Je locatie blijft op dit toestel. Zones komen van de gemeente Enschede,
          garagebezetting van RDW / Nationaal Parkeerregister, de kaart van
          OpenStreetMap. Bij het zoeken naar een adres gaat je zoekopdracht naar Nominatim.
          Bij het openen van een route krijgt de gekozen kaartendienst de bestemming.
        </p>
        <footer className="park-info-footer" aria-label="Ontwikkelaar en versie">
          <KodeWorksCredit />
          <small>v{props.appVersion}</small>
        </footer>
      </div>
    );
  }

  if (mapContext?.type === "garage") {
    return (
      <>
        <PanelClose onClear={onClearContext} />
        <GarageSummary garage={mapContext.garage} clock={clock} />
      </>
    );
  }

  if (mapContext?.type === "stadserf") {
    return (
      <StadserfModule clock={clock} onClear={onClearContext} showDetails />
    );
  }

  if (mapContext?.type === "stadserf-access") {
    const access = getStadserfAccessPoint(mapContext.id);
    if (!access) {
      return (
        <StadserfModule clock={clock} onClear={onClearContext} showDetails />
      );
    }
    return (
      <StadserfAccessModule
        name={access.name}
        direction={access.direction}
        clock={clock}
        onClear={onClearContext}
      />
    );
  }

  const selected = mapContext && mapContext.type !== "live" ? mapContext : null;
  if (!selected && userInStadserf && !geoDenied && !geoUnavailableMessage) {
    return <StadserfModule clock={clock} />;
  }

  if (zonesError || zonesLoading || (!selected && (geoPending || geoDenied || geoUnavailableMessage))) {
    const waiting = zonesLoading || geoPending;
    return (
      <div className="park-welcome" data-tone="neutral" data-edge="neutral">
        {selected && <PanelClose onClear={onClearContext} />}
        <Image src="/icon.png" alt="" width={40} height={40} />
        <div role="status">
          <h2>{zonesError ? "Parkeerzones niet geladen" : "Parkeren in Enschede"}</h2>
          <p>
            {zonesError ? "Garages blijven beschikbaar."
              : zonesLoading ? "Parkeerzones laden…"
              : waiting ? "Locatie bepalen…"
              : geoDenied && showGeoHelp ? "Sta locatie toe in je browser en probeer opnieuw."
              : "Kies een zone of zoek op adres."}
          </p>
        </div>
        {zonesError ? (
          <button type="button" className="park-panel-action" onClick={props.onRetryZones}>
            Opnieuw laden
          </button>
        ) : !waiting ? (
          <button
            type="button"
            className="park-panel-action"
            onClick={() => {
              setShowGeoHelp(true);
              onRetryGeo();
            }}
          >
            {geoDenied && showGeoHelp ? "Opnieuw" : "Mijn locatie"}
          </button>
        ) : null}
      </div>
    );
  }

  const point = panelLon != null && panelLat != null ? { lon: panelLon, lat: panelLat } : null;
  const current = selected
    ? resolveParkingAtLocation(selected.kind, selected.zoneRaw, clock, point)
    : snapshot;
  const location = selected?.type === "destination" ? selected.label
    : !selected ? "Je locatie"
    : selected.kind === "paid" ? "Straatparkeren" : "Gekozen locatie";
  return (
    <>
      {selected && <PanelClose onClear={onClearContext} />}
      <StreetSummary
        key={location}
        snapshot={current}
        clock={clock}
        location={location}
        point={selected ? point : null}
        notes={extraNotes(selected ? "selected" : "live", nearBoundary, germanHoliday, busyUpgrade)}
      />
    </>
  );
}

function AccessHoverModule({
  access,
  clock,
}: {
  access: StadserfAccessPoint;
  clock?: Date;
}) {
  return (
    <StatusModule
      left="TOEGANG"
      center={access.name.toUpperCase()}
      right={stadserfAccessHoverDirection(access.direction)}
      rightMode="access"
      secondary={stadserfAccessHoverFact(clock ?? new Date())}
      tone="stadserf"
    />
  );
}

function StadserfAccessModule({
  name,
  direction,
  clock,
  onClear,
}: {
  name: string;
  direction: "entry" | "exit" | "both";
  clock?: Date;
  onClear: () => void;
}) {
  const windowCopy = stadserfAccessWindowCopy(clock ?? new Date());
  return (
    <div data-tone="stadserf" data-edge="stadserf">
      <PanelClose onClear={onClear} />
      <div className="park-stadserf-access">
        <p className="park-stadserf-access-kicker">TOEGANG STADSERF</p>
        <p className="park-stadserf-access-name">{name}</p>
        <p className="park-stadserf-access-dir">
          {stadserfAccessDirectionLabel(direction)}
        </p>
        <div className="park-stadserf-access-status">
          <p className="park-stadserf-access-status-title">{windowCopy.title}</p>
          <p className="park-stadserf-access-status-detail">{windowCopy.detail}</p>
        </div>
      </div>
    </div>
  );
}

function StadserfModule({
  clock,
  onClear,
  showDetails = false,
}: {
  clock?: Date;
  onClear?: () => void;
  showDetails?: boolean;
}) {
  const status = resolveStadserfStatus(clock ?? new Date());
  const details = showDetails ? stadserfSelectedDetails(clock) : null;
  return (
    <StatusModule
      left={status.left}
      center={status.center}
      right={status.right}
      rightMode={status.rightMode}
      secondary={details && !status.accessOpen ? details.title : status.fact}
      tone={status.tone}
      onClear={onClear}
    >
      {details && (
        <div className="park-stadserf-details">
          {status.accessOpen && <p className="park-stadserf-title">{details.title}</p>}
          <ul className="park-stadserf-list">
            {details.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <a
            className="park-stadserf-link"
            href={details.actionUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {details.actionLabel}
          </a>
        </div>
      )}
    </StatusModule>
  );
}

function PanelClose({ onClear }: { onClear: () => void }) {
  return (
    <button
      type="button"
      className="park-panel-close"
      aria-label="Selectie sluiten"
      onClick={onClear}
    >
      <X className="h-4 w-4" strokeWidth={2} aria-hidden />
    </button>
  );
}
