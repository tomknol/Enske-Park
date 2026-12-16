"use client";

import { ArrowUpRight, Navigation, X } from "lucide-react";
import { useId, useRef } from "react";
import { routeLinks } from "@/lib/route-links";
import styles from "./route-picker.module.css";

type RoutePickerProps = {
  lon: number;
  lat: number;
  label: string;
};

export function RoutePicker({ lon, lat, label }: RoutePickerProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const destinationId = useId();
  const links = routeLinks({ lon, lat });
  if (!links.length) return null;

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-label={`Route naar ${label}`}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <Navigation size={17} aria-hidden />
        <span>Route</span>
      </button>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby={titleId}
        aria-describedby={destinationId}
        onKeyDown={(event) => {
          // Let Escape dismiss the native dialog without clearing the map selection.
          if (event.key === "Escape") event.stopPropagation();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        onClose={() => trigger.current?.focus({ preventScroll: true })}
      >
        <div className={styles.content}>
          <div className={styles.heading}>
            <h2 id={titleId}>Route plannen</h2>
            <button
              type="button"
              className={styles.close}
              aria-label="Routes sluiten"
              onClick={() => dialog.current?.close()}
            >
              <X size={20} aria-hidden />
            </button>
          </div>
          <p id={destinationId} className={styles.destination}>{label}</p>
          {links.map(({ name, href }) => (
            <a
              key={name}
              className={styles.link}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => dialog.current?.close()}
            >
              {name}
              <ArrowUpRight size={19} aria-hidden />
            </a>
          ))}
        </div>
      </dialog>
    </>
  );
}
