export const OFFLINE_SESSION_STORAGE_KEY = "fsm_offline_session_v1";
export const DEFAULT_OFFLINE_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const ALLOWED_OFFLINE_ROLES = new Set([
  "SALES_REPRESENTATIVE",
  "DEALERSHIP_ADMIN",
  "MOTHER_COMPANY_ADMIN",
]);

export interface OfflineSessionUserInput {
  id: string;
  businessId: string;
  dealershipId?: string;
  role: string;
  name: string;
  email: string;
}

export interface OfflineSessionRecord {
  userId: string;
  businessId: string;
  dealershipId: string;
  role: string;
  name: string;
  email: string;
  authenticatedAt: string;
  offlineExpiresAt: string;
  fingerprint: string;
}

export type OfflineSessionValidationResult =
  | { valid: true; session: OfflineSessionRecord }
  | {
      valid: false;
      reason:
        | "MISSING"
        | "EXPIRED"
        | "USER_MISMATCH"
        | "ORG_MISMATCH"
        | "UNAUTHORIZED_ROLE"
        | "TAMPERED";
      message: string;
    };

function computeSessionFingerprint(payload: Omit<OfflineSessionRecord, "fingerprint">): string {
  const raw = [
    payload.userId,
    payload.businessId,
    payload.dealershipId,
    payload.role,
    payload.authenticatedAt,
    payload.offlineExpiresAt,
  ].join("|");

  // Deterministic non-cryptographic integrity tag (no secrets stored client-side)
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < raw.length; i++) {
    const c = raw.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

export function buildOfflineSessionRecord(
  user: OfflineSessionUserInput,
  nowMs: number = Date.now(),
  ttlMs: number = DEFAULT_OFFLINE_SESSION_TTL_MS
): OfflineSessionRecord {
  const base: Omit<OfflineSessionRecord, "fingerprint"> = {
    userId: user.id,
    businessId: user.businessId || "default",
    dealershipId: user.dealershipId || "",
    role: user.role,
    name: user.name,
    email: user.email,
    authenticatedAt: new Date(nowMs).toISOString(),
    offlineExpiresAt: new Date(nowMs + ttlMs).toISOString(),
  };
  return {
    ...base,
    fingerprint: computeSessionFingerprint(base),
  };
}

export function saveOfflineSession(
  user: OfflineSessionUserInput,
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  nowMs: number = Date.now(),
  ttlMs: number = DEFAULT_OFFLINE_SESSION_TTL_MS
): OfflineSessionRecord | null {
  const target = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!target) return null;
  if (!user.id || !ALLOWED_OFFLINE_ROLES.has(user.role)) return null;

  const record = buildOfflineSessionRecord(user, nowMs, ttlMs);
  try {
    target.setItem(OFFLINE_SESSION_STORAGE_KEY, JSON.stringify(record));
  } catch {
    return null;
  }
  return record;
}

export function readOfflineSession(
  storage?: Pick<Storage, "getItem">
): OfflineSessionRecord | null {
  const target = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!target) return null;
  try {
    const raw = target.getItem(OFFLINE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as OfflineSessionRecord;
  } catch {
    return null;
  }
}

export function validateOfflineSession(
  expectedUserId: string,
  expectedBusinessId: string,
  options?: {
    storage?: Pick<Storage, "getItem">;
    nowMs?: number;
  }
): OfflineSessionValidationResult {
  const record = readOfflineSession(options?.storage);
  if (!record) {
    return {
      valid: false,
      reason: "MISSING",
      message: "No offline session found. Connect to the internet and sign in.",
    };
  }

  const expectedFingerprint = computeSessionFingerprint({
    userId: record.userId,
    businessId: record.businessId,
    dealershipId: record.dealershipId,
    role: record.role,
    name: record.name,
    email: record.email,
    authenticatedAt: record.authenticatedAt,
    offlineExpiresAt: record.offlineExpiresAt,
  });

  if (record.fingerprint !== expectedFingerprint) {
    return {
      valid: false,
      reason: "TAMPERED",
      message: "Offline session integrity check failed. Online authentication is required.",
    };
  }

  if (record.userId !== expectedUserId) {
    return {
      valid: false,
      reason: "USER_MISMATCH",
      message: "Cached session belongs to a different user. Online authentication is required.",
    };
  }

  if (expectedBusinessId && record.businessId !== expectedBusinessId) {
    return {
      valid: false,
      reason: "ORG_MISMATCH",
      message: "Organization scope mismatch. Online authentication is required.",
    };
  }

  if (!ALLOWED_OFFLINE_ROLES.has(record.role)) {
    return {
      valid: false,
      reason: "UNAUTHORIZED_ROLE",
      message: "Your role is not authorized for offline field workspace access.",
    };
  }

  const nowMs = options?.nowMs ?? Date.now();
  const expiresAtMs = Date.parse(record.offlineExpiresAt);
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= nowMs) {
    return {
      valid: false,
      reason: "EXPIRED",
      message: "Your offline session has expired. Connect to the internet to sign in again.",
    };
  }

  return { valid: true, session: record };
}

export function clearOfflineSession(
  storage?: Pick<Storage, "removeItem">
): void {
  const target = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!target) return;
  try {
    target.removeItem(OFFLINE_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
}
