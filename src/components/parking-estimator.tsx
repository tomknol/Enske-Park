"use client";

import { formatInTimeZone } from "date-fns-tz";
import { ChevronDown, ChevronRight, MapPin, SquareParking } from "lucide-react";
import { priceLabel, type ParkingComparison, type Stay } from "@/lib/parking-comparison";
import styles from "./parking-estimator.module.css";

const presets = [
  { value: 30, label: "30 min" },
  { value: 60, label: "1 uur" },
  { value: 120, label: "2 uur" },
  { value: 180, label: "3 uur" },
] as const;

function difference(cents: number | null, other: number) {
  if (cents === null) return "Alternatief";
  if (cents === other) return "Zelfde prijs";
  return `${priceLabel(Math.abs(cents - other))} ${other < cents ? "goedkoper" : "duurder"}`;
}

const time = (date: Date) => formatInTimeZone(date, "Europe/Amsterdam", "HH.mm");

export function ParkingEstimator({
  comparison: { primary, nearby, from, until },
  garageSelected, stay, onStay, open, onOpen, onSelect, live,
}: {
  comparison: ParkingComparison;
  live: boolean;
  garageSelected: boolean;
  stay: Stay;
  onStay: (stay: Stay) => void;
  open: boolean;
  onOpen: (open: boolean) => void;
  onSelect: (id: string) => void;
}) {
  const active = garageSelected && nearby ? nearby : primary;
  const alternative = garageSelected ? primary : nearby;
  const Icon = alternative?.kind === "street" ? MapPin : SquareParking;
  const tomorrow = formatInTimeZone(from, "Europe/Amsterdam", "d") !== formatInTimeZone(until, "Europe/Amsterdam", "d");
  const interval = `${time(from)} – ${tomorrow ? "morgen " : ""}${time(until)}`;
  // The status panel already explains current street restrictions and free garage hours.
  const note = (active.kind === "street" && active.ruleVisible) ||
    (active.kind === "garage" && active.note?.startsWith("Eerste ")) ? null : active.note;

  return (
    <section className={styles.sheet} aria-label="Parkeerkosten">
      <div className={styles.header}>
        <div>
          <h2>{open ? "Geschatte kosten" : live ? "Kosten op je locatie" : "Parkeerkosten"}</h2>
          {open ? (
            <label className={styles.time}>
              {interval} <ChevronDown size={14} aria-hidden />
              <select
                aria-label="Parkeerduur of eindtijd"
                value={stay}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  onStay(value === "until18" ? value : Number(value) as Stay);
                }}
              >
                {presets.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                <option value="until18">{time(from) >= "18.00" ? "Morgen om 18.00" : "Tot 18.00"}</option>
              </select>
            </label>
          ) : <p>{interval}</p>}
        </div>
        <button
          type="button"
          className={styles.toggle}
          aria-label={open ? "Parkeerkosten inklappen" : "Parkeerkosten berekenen"}
          aria-expanded={open}
          onClick={() => onOpen(!open)}
        >
          <output aria-label="Geschat totaal">{active.cents == null ? "—" : priceLabel(active.cents)}</output>
          <ChevronDown size={19} aria-hidden />
        </button>
      </div>
      {open && (
        <>
          <div className={styles.presets} role="group" aria-label="Parkeerduur">
            {presets.map(({ value, label }) => (
              <button type="button" key={value} aria-pressed={stay === value} onClick={() => onStay(value)}>
                {label}
              </button>
            ))}
          </div>
          {note && <p className={styles.note}>{note}</p>}
          {alternative && alternative.cents != null && nearby && (
            <button type="button" className={styles.alternative} onClick={() => onSelect(alternative.id)}>
              <span className={styles.icon}><Icon size={20} aria-hidden /></span>
              <span>
                <strong>{alternative.kind === "street" ? "Op straat" : `Garage ${alternative.label}`}</strong>
                <span className={styles.saving}>
                  {difference(active.cents, alternative.cents)}
                  <span title="Afstand hemelsbreed"> · {Math.round(nearby.meters)} m</span>
                </span>
              </span>
              <strong className={styles.price}>{priceLabel(alternative.cents)}</strong>
              <ChevronRight size={17} aria-hidden />
            </button>
          )}
          {active.kind === "garage" && active.cents != null && (
            <p className={styles.hint}>De garage rekent af in stappen van € 0,50.</p>
          )}
        </>
      )}
    </section>
  );
}
