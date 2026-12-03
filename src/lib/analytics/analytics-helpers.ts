import { requireRole } from "@/lib/auth/authorization";
import { resolveTenantScope } from "@/lib/auth/tenant";
import { ValidationError } from "@/lib/auth/errors";
import type { AuthContext } from "@/types/auth";
import type { AnalyticsFilterInput } from "@/types/targets-analytics";
import {
  getDefaultMonthRange,
  toUtcDateRange,
  validatePeriodRange,
} from "@/lib/targets/period-utils";

const analyticsCache = new Map<string, { expiresAt: number; data: unknown }>();
const CACHE_TTL_MS = 30_000;

export function getCachedAnalytics<T>(key: string): T | null {
  const entry = analyticsCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    analyticsCache.delete(key);
    return null;
  }
  return entry.data as T;
}

export function setCachedAnalytics(key: string, data: unknown): void {
  if (analyticsCache.size > 200) {
    analyticsCache.clear();
  }
  analyticsCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, data });
}

export function invalidateAnalyticsCache(businessId?: string): void {
  if (!businessId) {
    analyticsCache.clear();
    return;
  }
  for (const key of Array.from(analyticsCache.keys())) {
    if (key.includes(businessId)) {
      analyticsCache.delete(key);
    }
  }
}

export interface ResolvedAnalyticsScope {
  businessId: string;
  dealershipFilter: string | { $in: string[] };
  srFilter?: string;
  startDate: string;
  endDate: string;
  timezone: string;
  startUtc: Date;
  endUtc: Date;
}

export function resolveAnalyticsScope(
  auth: AuthContext,
  rawFilter: Partial<AnalyticsFilterInput>
): ResolvedAnalyticsScope {
  requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);
  const tenant = resolveTenantScope(auth, rawFilter.dealershipId);
  const timezone = rawFilter.timezone || "Asia/Dhaka";
  const defaults = getDefaultMonthRange(timezone);
  const startDate = rawFilter.startDate || defaults.startDate;
  const endDate = rawFilter.endDate || defaults.endDate;

  try {
    validatePeriodRange(startDate, endDate);
  } catch (err) {
    throw new ValidationError(err instanceof Error ? err.message : "Invalid date range.");
  }

  const { startUtc, endUtc } = toUtcDateRange(startDate, endDate, timezone);

  // SRs are strictly locked to their own records
  const srFilter =
    auth.role === "SALES_REPRESENTATIVE"
      ? auth.user.id
      : rawFilter.srId || undefined;

  return {
    businessId: tenant.businessId,
    dealershipFilter: tenant.dealershipFilter,
    srFilter,
    startDate,
    endDate,
    timezone,
    startUtc,
    endUtc,
  };
}
