import { ValidationError } from "@/lib/auth/errors";
import type { TargetStatus } from "@/types/targets-analytics";

export const TERMINAL_TARGET_STATUSES: TargetStatus[] = ["COMPLETED", "CANCELLED", "EXPIRED"];

const ALLOWED_TRANSITIONS: Record<TargetStatus, TargetStatus[]> = {
  DRAFT: ["ACTIVE", "CANCELLED"],
  ACTIVE: ["PAUSED", "COMPLETED", "CANCELLED", "EXPIRED"],
  PAUSED: ["ACTIVE", "COMPLETED", "CANCELLED", "EXPIRED"],
  COMPLETED: [],
  CANCELLED: [],
  EXPIRED: [],
};

export function assertValidTargetTransition(from: TargetStatus, to: TargetStatus): void {
  const allowed = ALLOWED_TRANSITIONS[from] || [];
  if (!allowed.includes(to)) {
    throw new ValidationError(`Invalid target status transition from '${from}' to '${to}'.`);
  }
}

export function assertTargetEditable(status: TargetStatus): void {
  if (TERMINAL_TARGET_STATUSES.includes(status)) {
    throw new ValidationError(`Target in terminal status '${status}' cannot be modified.`);
  }
}
