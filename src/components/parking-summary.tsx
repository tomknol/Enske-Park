import { ChevronDown, Clock3, MapPin, SquareParking } from "lucide-react";
import { RoutePicker } from "@/components/route-picker";
import { garagePanelDetails, type GarageMarkerData } from "@/lib/garages";
import { currentGarageHourlyEur, garageTariffForId } from "@/lib/garage-tariffs";
import { formatGeneralPaidHours, statusPanelColumns, type ParkingLocationPoint, type ParkingSnapshot } from "@/lib/parking-status";
import { formatEuro } from "@/lib/tariffs";
import styles from "./parking-summary.module.css";

function SummaryHeader({ location, zone, point, garage }: {
  location: string;
  zone?: string;
  point?: ParkingLocationPoint | null;
  garage?: boolean;
}) {
  const Icon = garage ? SquareParking : MapPin;
  return (
    <div className={styles.header}>
      <Icon aria-hidden size={17} />
      <p className={styles.location} title={location}>{location.split(" · ")[0]}</p>
      {zone && <span className={styles.zone}>{zone}</span>}
      {point && <RoutePicker {...point} label={location} />}
    </div>
  );
}

export function StreetSummary({ snapshot, clock, location, point, notes }: {
  snapshot: ParkingSnapshot;
  clock?: Date;
  location: string;
  point?: ParkingLocationPoint | null;
  notes: string[];
}) {
  const { zone, isPaidNow, kind, streetRuleLabel, hourlyEur } = snapshot;
  const paidZone = kind === "paid" && zone;
  const { fact, tone } = statusPanelColumns(snapshot, clock);
  const title = paidZone
    ? isPaidNow ? `Betalen ${snapshot.changeWhenLabel.replace(":", ".")}` : "Nu gratis"
    : snapshot.outOfCity ? "Buiten Enschede"
    : kind === "permit" ? "Alleen vergunninghouders"
    : kind === "paid" ? "Tarief onbekend" : "Geen betaalzone";
  const rule = streetRuleLabel?.replace(/^(\d+) min per aanmelding$/, "Elke $1 minuten opnieuw aanmelden");
  return (
    <div className={styles.summary} data-tone={tone}>
      <SummaryHeader location={location} zone={zone ? `Zone ${zone}` : undefined} point={point} />
      <div className={styles.main}>
        <h2>{title}</h2>
        {isPaidNow && <span>{snapshot.headline}</span>}
        {kind === "permit" && <span>24/7</span>}
        {paidZone && !isPaidNow && <span>{fact}</span>}
      </div>
      {!paidZone && kind !== "permit" && <p className={styles.caption}>{snapshot.subline}</p>}
      {paidZone && !isPaidNow && (
        <p className={styles.caption}>{snapshot.nextChangeLabel?.replace(":", ".")} · € {formatEuro(hourlyEur ?? 0)} / uur</p>
      )}
      {rule && isPaidNow && <p className={styles.rule}><Clock3 size={16} aria-hidden />{rule}</p>}
      {notes.length > 0 && <p className={styles.rule}>{notes.join(" · ")}</p>}
      {paidZone && (
        <details className={styles.details}>
          <summary aria-label="Betaaltijden bekijken">
            <ChevronDown size={18} aria-hidden />
          </summary>
          <p>Reguliere betaaltijden</p>
          <p>{formatGeneralPaidHours(paidZone)}</p>
          {rule && !isPaidNow && <p>{rule}</p>}
        </details>
      )}
    </div>
  );
}

export function GarageSummary({ garage, clock, preview = false }: {
  garage: GarageMarkerData;
  clock?: Date;
  preview?: boolean;
}) {
  const { lon, lat, live, vacant } = garage;
  const tariff = garageTariffForId(garage.id, clock);
  const rate = tariff ? formatEuro(currentGarageHourlyEur(tariff, clock)) : null;
  const details = garagePanelDetails(garage, clock);
  const closed = live && garage.isOpen === false;
  const available = !closed && live && vacant != null;
  return (
    <div className={styles.summary} data-edge="garage">
      <SummaryHeader
        location={`Garage ${garage.shortLabel}`}
        point={!preview && lon != null && lat != null ? { lon, lat } : null}
        garage
      />
      <div className={styles.main} aria-live="polite" aria-atomic="true">
        <h2 data-level={closed ? "full" : garage.level}>
          {closed ? "Gesloten" : !available ? "Bezetting onbekend" : vacant === 0 ? "Vol"
            : `${vacant.toLocaleString("nl-NL")} ${vacant === 1 ? "plek" : "plekken"} vrij`}
        </h2>
        {rate && <span>€ {rate} / uur</span>}
      </div>
      {details.length > 0 && <p className={styles.caption}>{details.join(" · ")}</p>}
    </div>
  );
}
