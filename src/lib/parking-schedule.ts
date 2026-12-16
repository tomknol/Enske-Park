import { addDays, set } from "date-fns";
import { fromZonedTime, toZonedTime } from "date-fns-tz";
import {
  isNlFullyFreeParkingDay,
  usesNlSundayParkingSchedule,
} from "@/lib/holidays-nl";
import { paidScheduleForZone, type PaidZoneId } from "@/lib/tariffs";

const TZ = "Europe/Amsterdam";

export type TimeSlot = {
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
};

export function amsterdamDate(input = new Date()): Date {
  return toZonedTime(input, TZ);
}

/** Convert an Amsterdam wall-clock value back to an instant for elapsed time calculations. */
export function fromAmsterdamDate(date: Date): Date {
  return fromZonedTime(date, TZ);
}

function minutesOfDay(hour: number, minute: number): number {
  return hour * 60 + minute;
}

export function effectivePaidSlot(zone: PaidZoneId, date: Date): TimeSlot {
  const schedule = paidScheduleForZone(zone);
  return usesNlSundayParkingSchedule(date) ? schedule.sunday : schedule.weekday;
}

export function isWithinPaidWindow(zone: PaidZoneId, at: Date): boolean {
  if (isNlFullyFreeParkingDay(at)) return false;
  const slot = effectivePaidSlot(zone, at);
  const nowMin = minutesOfDay(at.getHours(), at.getMinutes());
  const start = minutesOfDay(slot.startHour, slot.startMinute);
  const end = minutesOfDay(slot.endHour, slot.endMinute);
  return nowMin >= start && nowMin < end;
}

export function paidWindowEndOnDay(zone: PaidZoneId, day: Date): Date {
  const slot = effectivePaidSlot(zone, day);
  return set(day, {
    hours: slot.endHour,
    minutes: slot.endMinute,
    seconds: 0,
    milliseconds: 0,
  });
}

export function paidWindowStartOnDay(zone: PaidZoneId, day: Date): Date {
  const slot = effectivePaidSlot(zone, day);
  return set(day, {
    hours: slot.startHour,
    minutes: slot.startMinute,
    seconds: 0,
    milliseconds: 0,
  });
}

/** Next paid start in Amsterdam wall time, or `from` if already paying. */
export function nextPaidStart(zone: PaidZoneId, from: Date): Date {
  let day = from >= paidWindowEndOnDay(zone, from) ? addDays(from, 1) : from;
  while (isNlFullyFreeParkingDay(day)) day = addDays(day, 1);
  const start = paidWindowStartOnDay(zone, day);
  return from < start ? start : from;
}

export function nextPaidEnd(zone: PaidZoneId, from: Date): Date {
  return paidWindowEndOnDay(zone, from);
}

export function formatClockTime(h: number, m: number): string {
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
