const TIMEZONE_OFFSETS_MINUTES: Record<string, number> = {
  "Asia/Dhaka": 360,
  UTC: 0,
  "Asia/Kolkata": 330,
  "Asia/Singapore": 480,
};

export function getTimezoneOffsetMinutes(timezone = "Asia/Dhaka"): number {
  return TIMEZONE_OFFSETS_MINUTES[timezone] ?? 360;
}

/**
 * Converts a business-local calendar date range [startDate, endDate] (YYYY-MM-DD)
 * into inclusive UTC Date bounds [startUtc, endUtc].
 */
export function toUtcDateRange(
  startDate: string,
  endDate: string,
  timezone = "Asia/Dhaka"
): { startUtc: Date; endUtc: Date } {
  const offsetMs = getTimezoneOffsetMinutes(timezone) * 60_000;
  const startMidnightUtc = Date.parse(`${startDate}T00:00:00.000Z`);
  const endNightUtc = Date.parse(`${endDate}T23:59:59.999Z`);
  return {
    startUtc: new Date(startMidnightUtc - offsetMs),
    endUtc: new Date(endNightUtc - offsetMs),
  };
}

export function validatePeriodRange(startDate: string, endDate: string): void {
  if (startDate > endDate) {
    throw new Error("periodStart cannot be after periodEnd.");
  }
}

export function periodsOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function getPreviousPeriodDates(
  startDate: string,
  endDate: string
): { prevStart: string; prevEnd: string } {
  const startMs = Date.parse(`${startDate}T00:00:00.000Z`);
  const endMs = Date.parse(`${endDate}T00:00:00.000Z`);
  const spanDays = Math.max(1, Math.round((endMs - startMs) / 86400_000) + 1);
  const prevEndDate = new Date(startMs - 86400_000);
  const prevStartDate = new Date(prevEndDate.getTime() - (spanDays - 1) * 86400_000);
  return {
    prevStart: prevStartDate.toISOString().slice(0, 10),
    prevEnd: prevEndDate.toISOString().slice(0, 10),
  };
}

export function getDefaultMonthRange(timezone = "Asia/Dhaka"): { startDate: string; endDate: string } {
  const offsetMs = getTimezoneOffsetMinutes(timezone) * 60_000;
  const localNow = new Date(Date.now() + offsetMs);
  const year = localNow.getUTCFullYear();
  const month = String(localNow.getUTCMonth() + 1).padStart(2, "0");
  const today = localNow.toISOString().slice(0, 10);
  return {
    startDate: `${year}-${month}-01`,
    endDate: today,
  };
}
