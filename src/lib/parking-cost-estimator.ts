import { addDays, addMinutes, isSameDay, set, startOfDay } from "date-fns";
import { streetRuleFor } from "@/lib/duration-restrictions";
import { isNlFullyFreeParkingDay } from "@/lib/holidays-nl";
import {
  amsterdamDate,
  formatClockTime,
  fromAmsterdamDate,
  isWithinPaidWindow,
  nextPaidEnd,
  paidWindowEndOnDay,
  paidWindowStartOnDay,
} from "@/lib/parking-schedule";
import { formatEuro, hourlyRateEur, type PaidZoneId } from "@/lib/tariffs";

export type CostEstimateInput = {
  zone: PaidZoneId;
  from?: Date;
  until: Date;
  lon?: number | null;
  lat?: number | null;
};

export type CostEstimateResult = {
  totalEur: number;
  paidMinutes: number;
  label: string;
  durationWarning: string | null;
  isApproximate: boolean;
};

const MS_MIN = 60_000;

export function estimateParkingCost(input: CostEstimateInput): CostEstimateResult {
  const from = amsterdamDate(input.from ?? new Date());
  const until = amsterdamDate(input.until);
  const { zone, lon, lat } = input;
  let paidMinutes = 0;
  let progressiveMinutes = 0;
  let totalEur = 0;
  let durationWarning: string | null = null;

  // Price each paid window under its own year's rules, even across New Year.
  for (let day = startOfDay(from); day < until; day = addDays(day, 1)) {
    if (isNlFullyFreeParkingDay(day)) continue;
    const start = Math.max(from.getTime(), paidWindowStartOnDay(zone, day).getTime());
    const end = Math.min(until.getTime(), paidWindowEndOnDay(zone, day).getTime());
    if (end <= start) continue;

    const minutes = (end - start) / MS_MIN;
    const year = day.getFullYear();
    const rate = hourlyRateEur(zone, year);
    paidMinutes += minutes;
    totalEur += (minutes / 60) * rate;

    const rule = streetRuleFor(zone, year, lon, lat);
    if (rule?.kind === "registration" && minutes > rule.maxMinutes) {
      durationWarning = `Na ${rule.maxMinutes} minuten opnieuw aanmelden`;
    }
    if (rule?.kind === "progressive") {
      const baseMinutesLeft = Math.max(0, rule.afterMinutes - progressiveMinutes);
      const extraMinutes = Math.max(0, minutes - baseMinutesLeft);
      progressiveMinutes += minutes;
      if (!extraMinutes) continue;
      if (rule.mapped) {
        totalEur += (extraMinutes / 60) * (rule.hourlyEur - rate);
      } else {
        durationWarning = `Op sommige straten na ${rule.afterMinutes / 60} uur € ${formatEuro(rule.hourlyEur)}/u`;
      }
    }
  }

  return {
    totalEur,
    paidMinutes,
    label: `± € ${formatEuro(totalEur)}`,
    durationWarning,
    isApproximate: true,
  };
}

export function defaultEstimateUntil(from: Date, hours: number): Date {
  return addMinutes(from, hours * 60);
}

export function estimateUntilClock(from: Date, hour: number, minute = 0): Date {
  const base = amsterdamDate(from);
  let target = set(base, { hours: hour, minutes: minute, seconds: 0, milliseconds: 0 });
  if (target <= base) target = addDays(target, 1);
  return fromAmsterdamDate(target);
}

/** Whether `until` is still within today's paid window from `from`. */
export function isUntilWithinSamePaidWindow(
  zone: PaidZoneId,
  from: Date,
  until: Date,
): boolean {
  const start = amsterdamDate(from);
  if (!isWithinPaidWindow(zone, start)) return false;
  return until >= from && until <= fromAmsterdamDate(nextPaidEnd(zone, start));
}

export function describeEstimateUntil(until: Date, from: Date): string {
  const end = amsterdamDate(until);
  const time = formatClockTime(end.getHours(), end.getMinutes());
  return isSameDay(end, amsterdamDate(from)) ? `Tot ${time}` : `Tot ${time} (andere dag)`;
}
