import { describe, expect, it } from "vitest";
import {
  computeAchievementPercentage,
  computeAverageOrderValue,
  computeGrowthPercentage,
  computeRemainingTarget,
  roundFinancial,
} from "@/lib/targets/calculations";
import {
  getPreviousPeriodDates,
  periodsOverlap,
  toUtcDateRange,
  validatePeriodRange,
} from "@/lib/targets/period-utils";
import {
  assertTargetEditable,
  assertValidTargetTransition,
} from "@/lib/targets/target-lifecycle";

describe("Phase 12: Target Calculations, Periods & Lifecycle", () => {
  it("handles achievement, remaining, AOV, and growth safely including zero denominators", () => {
    expect(computeAchievementPercentage(250, 1000)).toBe(25);
    expect(computeAchievementPercentage(100, 0)).toBe(0);
    expect(computeAchievementPercentage(-50, 1000)).toBe(0);

    expect(computeRemainingTarget(1000, 250)).toBe(750);
    expect(computeRemainingTarget(1000, 1500)).toBe(0);

    expect(computeAverageOrderValue(1000, 4)).toBe(250);
    expect(computeAverageOrderValue(1000, 0)).toBe(0);

    expect(computeGrowthPercentage(150, 100)).toBe(50);
    expect(computeGrowthPercentage(150, 0)).toBeNull();
    expect(roundFinancial(10.005)).toBe(10.01);
  });

  it("converts business-timezone calendar dates to exact UTC bounds", () => {
    // Asia/Dhaka is UTC+6, so 2026-12-01 00:00:00 Dhaka = 2026-11-30 18:00:00Z
    const { startUtc, endUtc } = toUtcDateRange("2026-12-01", "2026-12-01", "Asia/Dhaka");
    expect(startUtc.toISOString()).toBe("2026-11-30T18:00:00.000Z");
    expect(endUtc.toISOString()).toBe("2026-12-01T17:59:59.999Z");

    expect(periodsOverlap("2026-12-01", "2026-12-31", "2026-12-15", "2027-01-10")).toBe(true);
    expect(periodsOverlap("2026-11-01", "2026-11-30", "2026-12-01", "2026-12-31")).toBe(false);

    const prev = getPreviousPeriodDates("2026-12-01", "2026-12-10");
    expect(prev).toEqual({ prevStart: "2026-11-21", prevEnd: "2026-11-30" });
    expect(() => validatePeriodRange("2026-12-10", "2026-12-01")).toThrow();
  });

  it("enforces valid target lifecycle transitions and terminal immutability", () => {
    expect(() => assertValidTargetTransition("DRAFT", "ACTIVE")).not.toThrow();
    expect(() => assertValidTargetTransition("ACTIVE", "PAUSED")).not.toThrow();
    expect(() => assertValidTargetTransition("PAUSED", "ACTIVE")).not.toThrow();
    expect(() => assertValidTargetTransition("CANCELLED", "ACTIVE")).toThrow();
    expect(() => assertValidTargetTransition("COMPLETED", "PAUSED")).toThrow();

    expect(() => assertTargetEditable("ACTIVE")).not.toThrow();
    expect(() => assertTargetEditable("EXPIRED")).toThrow();
    expect(() => assertTargetEditable("CANCELLED")).toThrow();
  });
});
