export function roundFinancial(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function computeAchievementPercentage(achievedValue: number, targetValue: number): number {
  if (!Number.isFinite(targetValue) || targetValue <= 0) return 0;
  if (!Number.isFinite(achievedValue) || achievedValue <= 0) return 0;
  return roundFinancial((achievedValue / targetValue) * 100);
}

export function computeRemainingTarget(targetValue: number, achievedValue: number): number {
  if (!Number.isFinite(targetValue) || targetValue <= 0) return 0;
  const safeAchieved = Number.isFinite(achievedValue) && achievedValue > 0 ? achievedValue : 0;
  return roundFinancial(Math.max(targetValue - safeAchieved, 0));
}

export function computeAverageOrderValue(eligibleSalesValue: number, eligibleOrderCount: number): number {
  if (!Number.isFinite(eligibleOrderCount) || eligibleOrderCount <= 0) return 0;
  if (!Number.isFinite(eligibleSalesValue) || eligibleSalesValue <= 0) return 0;
  return roundFinancial(eligibleSalesValue / eligibleOrderCount);
}

export function computeGrowthPercentage(currentValue: number, previousValue: number): number | null {
  if (!Number.isFinite(previousValue) || previousValue <= 0) {
    return null;
  }
  const safeCurrent = Number.isFinite(currentValue) ? currentValue : 0;
  return roundFinancial(((safeCurrent - previousValue) / previousValue) * 100);
}
