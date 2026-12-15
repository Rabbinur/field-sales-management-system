import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { IdempotencyRecord, IdempotencyRecordDocument } from "@/models/idempotency-record";
import { ERPIntegrationError } from "@/types/erp/errors";

export const IDEMPOTENCY_KEY_REGEX = /^field-sales:[a-zA-Z0-9_-]+:[a-zA-Z0-9_-]+:[a-zA-Z0-9_-]+$/;

export interface BeginIdempotentParams {
  key: string;
  businessId: string;
  dealershipId: string;
  payload: unknown;
  ttlSeconds?: number;
}

export interface BeginIdempotentResult<T = unknown> {
  isCached: boolean;
  cachedResponse?: T;
  record?: IdempotencyRecordDocument;
}

export function canonicalize(val: unknown): unknown {
  if (val === null || typeof val !== "object") return val;
  if (Array.isArray(val)) return val.map(canonicalize);
  const sortedObj: Record<string, unknown> = {};
  for (const key of Object.keys(val as Record<string, unknown>).sort()) {
    sortedObj[key] = canonicalize((val as Record<string, unknown>)[key]);
  }
  return sortedObj;
}

/**
 * Computes deterministic SHA-256 hash of payload
 */
export function computeCanonicalPayloadHash(payload: unknown): string {
  const canonicalString = JSON.stringify(canonicalize(payload));
  return crypto.createHash("sha256").update(canonicalString).digest("hex");
}

/**
 * Validates format: field-sales:{businessId}:{dealershipId}:{orderUUID}
 * and ensures key components match the authenticated context.
 */
export function validateIdempotencyKey(
  key: string,
  businessId: string,
  dealershipId: string
): { businessId: string; dealershipId: string; orderUuid: string } {
  if (!key || typeof key !== "string" || !IDEMPOTENCY_KEY_REGEX.test(key)) {
    throw new ERPIntegrationError({
      message: `Invalid idempotency key format '${key}'. Must follow 'field-sales:{businessId}:{dealershipId}:{orderUUID}'.`,
      category: "VALIDATION_ERROR",
      statusCode: 400,
      isTransient: false,
    });
  }

  const parts = key.split(":");
  const keyBusinessId = parts[1];
  const keyDealershipId = parts[2];
  const orderUuid = parts[3];

  if (keyBusinessId !== businessId || keyDealershipId !== dealershipId) {
    throw new ERPIntegrationError({
      message: "Idempotency key context does not match authenticated business or dealership.",
      category: "VALIDATION_ERROR",
      statusCode: 403,
      isTransient: false,
    });
  }

  return { businessId: keyBusinessId, dealershipId: keyDealershipId, orderUuid };
}

export class IdempotencyService {
  /**
   * Begins an idempotent operation.
   * If existing completed with same hash: returns cachedResponse.
   * If existing with different hash: throws 409 Conflict.
   * If existing with status IN_PROGRESS: throws 409 Conflict.
   */
  public static async beginRequest<T = unknown>(
    params: BeginIdempotentParams
  ): Promise<BeginIdempotentResult<T>> {
    await connectDB();

    validateIdempotencyKey(params.key, params.businessId, params.dealershipId);
    const requestHash = computeCanonicalPayloadHash(params.payload);
    const ttlSeconds = params.ttlSeconds || 86400 * 14; // Default 14 days
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    const existing = await IdempotencyRecord.findOne({ key: params.key });

    if (existing) {
      if (existing.requestHash !== requestHash) {
        throw new ERPIntegrationError({
          message: "Idempotency key reused with mismatched request payload.",
          category: "CONFLICT",
          statusCode: 409,
          isTransient: false,
        });
      }

      if (existing.status === "COMPLETED") {
        return {
          isCached: true,
          cachedResponse: existing.response as T,
          record: existing,
        };
      }

      if (existing.status === "IN_PROGRESS") {
        throw new ERPIntegrationError({
          message: "A concurrent request with this idempotency key is already in progress.",
          category: "CONFLICT",
          statusCode: 409,
          isTransient: false,
        });
      }

      // If previous attempt FAILED, atomically reset to IN_PROGRESS for retry
      if (typeof IdempotencyRecord.findOneAndUpdate === "function") {
        const claimed = await IdempotencyRecord.findOneAndUpdate(
          { _id: existing._id, status: "FAILED" },
          {
            $set: {
              status: "IN_PROGRESS",
              errorMessage: null,
              expiresAt,
              updatedAt: new Date(),
            },
          },
          { new: true }
        );
        if (!claimed) {
          throw new ERPIntegrationError({
            message: "A concurrent request with this idempotency key is already in progress.",
            category: "CONFLICT",
            statusCode: 409,
            isTransient: false,
          });
        }
        return { isCached: false, record: claimed };
      }

      existing.status = "IN_PROGRESS";
      existing.errorMessage = null;
      existing.expiresAt = expiresAt;
      await existing.save();
      return { isCached: false, record: existing };
    }

    try {
      const record = await IdempotencyRecord.create({
        key: params.key,
        businessId: params.businessId,
        dealershipId: params.dealershipId,
        requestHash,
        status: "IN_PROGRESS",
        expiresAt,
      });

      return {
        isCached: false,
        record,
      };
    } catch (err: unknown) {
      // Handle race condition if two identical requests arrive concurrently
      const mongoError = err as { code?: number };
      if (mongoError?.code === 11000) {
        throw new ERPIntegrationError({
          message: "Concurrent duplicate request with identical idempotency key detected.",
          category: "CONFLICT",
          statusCode: 409,
          isTransient: false,
        });
      }
      throw err;
    }
  }

  /**
   * Marks request as COMPLETED and stores cached response
   */
  public static async completeRequest(
    key: string,
    response: Record<string, unknown>
  ): Promise<void> {
    await connectDB();
    await IdempotencyRecord.updateOne(
      { key },
      {
        $set: {
          status: "COMPLETED",
          response,
          errorMessage: null,
          updatedAt: new Date(),
        },
      }
    );
  }

  /**
   * Marks request as FAILED with error message
   */
  public static async failRequest(key: string, error: Error | string): Promise<void> {
    await connectDB();
    const errorMessage = typeof error === "string" ? error : error.message;
    await IdempotencyRecord.updateOne(
      { key },
      {
        $set: {
          status: "FAILED",
          errorMessage: errorMessage.slice(0, 500),
          updatedAt: new Date(),
        },
      }
    );
  }
}
