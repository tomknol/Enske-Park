"use client";

import { MapPin, Search, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { garagePanelCopy, garageSearchNote, type GarageMarkerData } from "@/lib/garages";

export type GeocodeResult = {
  label: string;
  fullLabel: string;
  lat: number;
  lon: number;
};

type MapSearchControlProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (result: GeocodeResult) => void;
  garages: readonly GarageMarkerData[];
  clock?: Date;
  onGarageSelect: (garage: GarageMarkerData) => void;
};

export function MapSearchControl({ open, onOpenChange, ...props }: MapSearchControlProps) {
  const trigger = useRef<HTMLButtonElement>(null);

  if (!open) {
    return (
      <button
        ref={trigger}
        type="button"
        className="map-float-btn"
        aria-label="Zoek adres in Enschede"
        onClick={() => onOpenChange(true)}
      >
        <Search className="h-[1.125rem] w-[1.125rem]" strokeWidth={2} aria-hidden />
      </button>
    );
  }

  return (
    <SearchPanel
      {...props}
      onClose={() => {
        onOpenChange(false);
        requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
      }}
    />
  );
}

type SearchPanelProps = Omit<MapSearchControlProps, "open" | "onOpenChange"> & {
  onClose: () => void;
};

function SearchPanel({ garages, clock, onGarageSelect, onSelect, onClose }: SearchPanelProps) {
  const [query, setQuery] = useState("");
  const [addresses, setAddresses] = useState<GeocodeResult[] | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, []);

  const term = query.trim().replace(/\s+/g, " ").toLowerCase();
  const matches = garages.filter((garage) =>
    [garage.shortLabel, garage.label].some((name) => name.toLowerCase().includes(term)),
  );

  // Only an explicit submission may contact the address service.
  async function searchAddress() {
    if (pending.current) return;
    if (term.length < 2 || !/[\p{L}\p{N}]/u.test(term)) {
      setMessage("Vul minimaal 2 tekens van een adres in.");
      return;
    }
    if (addresses !== null) {
      if (addresses.length) list.current?.querySelector("button")?.focus();
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    setMessage("Adres zoeken…");
    try {
      const params = new URLSearchParams({ q: query.trim() });
      const response = await fetch(`/api/geocode?${params}`, {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
      });
      if (controller.signal.aborted) return;
      if (response.status === 429) {
        setMessage("Wacht even en probeer opnieuw.");
        return;
      }
      if (!response.ok) throw new Error("geocode");
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!Array.isArray(data?.results)) throw new Error("geocode");
      setAddresses(data.results);
      setMessage(data.results.length ? "" : "Geen adres gevonden in Enschede.");
    } catch {
      if (!controller.signal.aborted) setMessage("Adres zoeken lukt nu niet. Probeer opnieuw.");
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setLoading(false);
      }
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const buttons = Array.from(list.current?.querySelectorAll("button") ?? []);
    if (!buttons.length) return;
    event.preventDefault();
    const index = buttons.findIndex((button) => button === event.target);
    const next = event.key === "ArrowDown" ? index + 1 : (index < 0 ? buttons.length : index) - 1;
    (buttons[next] ?? input.current)?.focus();
  }

  const hint = term && !matches.length && !addresses
    ? "Zoek dit adres met Enter of het vergrootglas."
    : "";
  const count = matches.length + (addresses?.length ?? 0);

  return (
    <div className="map-search pointer-events-auto" onKeyDown={onKeyDown}>
      <form
        className="map-search-bar"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          void searchAddress();
        }}
      >
        <input
          ref={input}
          type="search"
          className="map-search-input"
          aria-label="Adres of garage"
          placeholder="Adres of garage"
          autoFocus
          autoComplete="off"
          enterKeyHint="search"
          maxLength={120}
          value={query}
          onChange={(event) => {
            pending.current?.abort();
            pending.current = null;
            setLoading(false);
            setAddresses(null);
            setMessage("");
            setQuery(event.target.value);
          }}
        />
        <button type="submit" className="map-search-submit" aria-label="Zoeken" disabled={loading}>
          <Search size={18} aria-hidden />
        </button>
        <button type="button" className="map-search-close" aria-label="Zoeken sluiten" onClick={onClose}>
          <X size={18} aria-hidden />
        </button>
      </form>
      <div className="map-search-results">
        <p className={message || hint ? "map-search-status" : "sr-only"} role="status">
          {message || hint || (count === 1 ? "1 resultaat" : `${count} resultaten`)}
        </p>
        <ul className="map-search-list" ref={list} aria-label="Zoekresultaten">
          {addresses?.map((address) => (
            <li key={`${address.lon},${address.lat},${address.fullLabel}`}>
              <button
                type="button"
                className="map-search-result"
                onClick={() => {
                  onSelect(address);
                  onClose();
                }}
              >
                <MapPin className="map-search-pin" size={18} aria-hidden />
                <span className="map-search-name">{address.label}</span>
              </button>
            </li>
          ))}
          {matches.map((garage) => (
            <li key={garage.id}>
              <button
                type="button"
                className="map-search-result"
                onClick={() => {
                  onGarageSelect(garage);
                  onClose();
                }}
              >
                <span className="map-search-parking" aria-hidden>P</span>
                <span className="map-search-name">
                  {garage.shortLabel}
                  <small>{garageSearchNote(garage.id, clock)}</small>
                </span>
                <span className="map-search-value">{garagePanelCopy(garage, clock).right}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
