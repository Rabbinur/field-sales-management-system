import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { IntegrationOutbox, IntegrationOutboxDocument } from "@/models/integration-outbox";
import { OutboxEventState, OutboxSummaryDTO } from "@/types/erp/config";
import { ERPIntegrationError } from "@/types/erp/errors";
import { measureAsync } from "@/lib/observability/perf-metrics";

export interface EnqueueOutboxParams {
  idempotencyKey: string;
  businessId: string;
  dealershipId: string;
  eventType: string;
  payload: Record<string, unknown>;
  maxRetries?: number;
  correlationId?: string;
}

export interface ClaimEventsParams {
  workerId: string;
  batchSize?: number;
  leaseMs?: number;
  businessId?: string;
  dealershipId?: string;
}

export class OutboxService {
  /**
   * Enqueues an ERP event into durable MongoDB storage
   */
  public static async enqueueEvent(params: EnqueueOutboxParams): Promise<IntegrationOutboxDocument> {
    await connectDB();
    const existing = await IntegrationOutbox.findOne({
      idempotencyKey: params.idempotencyKey,
    });

    if (existing) {
      if (existing.businessId !== params.businessId) {
        throw new ERPIntegrationError({
          message: "Outbox idempotency key belongs to a different organization.",
          category: "VALIDATION_ERROR",
          statusCode: 403,
          isTransient: false,
        });
      }

      if (existing.status === "SUCCEEDED") {
        return existing;
      }

      if (existing.status === "PROCESSING") {
        throw new ERPIntegrationError({
          message: "An outbox dispatch for this idempotency key is already in progress.",
          category: "CONFLICT",
          statusCode: 409,
          isTransient: true,
        });
      }

      const reset = await IntegrationOutbox.findOneAndUpdate(
        {
          _id: existing._id,
          status: { $in: ["PENDING", "FAILED", "DEAD_LETTER"] },
        },
        {
          $set: {
            payload: params.payload,
            status: "PENDING",
            nextRetryAt: new Date(),
            leasedUntil: null,
            leaseWorkerId: null,
            correlationId: params.correlationId || existing.correlationId || crypto.randomUUID(),
          },
        },
        { new: true }
      );

      if (!reset) {
        throw new ERPIntegrationError({
          message: "Concurrent outbox retry is already in progress for this idempotency key.",
          category: "CONFLICT",
          statusCode: 409,
          isTransient: true,
        });
      }
      return reset;
    }

    const eventId = `EVT-${crypto.randomUUID()}`;

    try {
      return await IntegrationOutbox.create({
        eventId,
        idempotencyKey: params.idempotencyKey,
        businessId: params.businessId,
        dealershipId: params.dealershipId,
        eventType: params.eventType,
        payload: params.payload,
        status: "PENDING",
        retryCount: 0,
        maxRetries: params.maxRetries || 5,
        nextRetryAt: new Date(),
        correlationId: params.correlationId || crypto.randomUUID(),
      });
    } catch (err: unknown) {
      const mongoErr = err as { code?: number };
      if (mongoErr?.code === 11000) {
        throw new ERPIntegrationError({
          message: "Concurrent outbox enqueue detected for this idempotency key.",
          category: "CONFLICT",
          statusCode: 409,
          isTransient: true,
        });
      }
      throw err;
    }
  }

  /**
   * Atomically claims eligible pending/failed events using lease locking
   */
  public static async claimEvents(params: ClaimEventsParams): Promise<IntegrationOutboxDocument[]> {
    return measureAsync("outbox.claimEvents", async () => {
      await connectDB();
      const batchSize = Math.min(50, Math.max(1, params.batchSize || 10));
      const leaseMs = params.leaseMs || 30000;
      const now = new Date();
      const leaseExpiration = new Date(now.getTime() + leaseMs);

      const query: Record<string, unknown> = {
        status: { $in: ["PENDING", "FAILED"] },
        nextRetryAt: { $lte: now },
        $or: [
          { leasedUntil: null },
          { leasedUntil: { $lte: now } },
        ],
      };

      if (params.businessId) query.businessId = params.businessId;
      if (params.dealershipId) query.dealershipId = params.dealershipId;

      const claimed: IntegrationOutboxDocument[] = [];

      for (let i = 0; i < batchSize; i++) {
        const doc = await IntegrationOutbox.findOneAndUpdate(
          query,
          {
            $set: {
              status: "PROCESSING",
              leasedUntil: leaseExpiration,
              leaseWorkerId: params.workerId,
            },
          },
          { new: true, sort: { nextRetryAt: 1, createdAt: 1 } }
        );

        if (!doc) break;
        claimed.push(doc);
      }

      return claimed;
    }, { businessId: params.businessId });
  }

  /**
   * Marks an outbox event as SUCCEEDED
   */
  public static async markSucceeded(
    eventId: string,
    response: Record<string, unknown>
  ): Promise<IntegrationOutboxDocument | null> {
    await connectDB();
    return IntegrationOutbox.findOneAndUpdate(
      { eventId },
      {
        $set: {
          status: "SUCCEEDED",
          response,
          completedAt: new Date(),
          leasedUntil: null,
          leaseWorkerId: null,
        },
      },
      { new: true }
    );
  }

  /**
   * Marks an event as failed, computes exponential backoff with jitter or moves to DEAD_LETTER
   */
  public static async markFailed(
    eventId: string,
    error: unknown
  ): Promise<IntegrationOutboxDocument | null> {
    await connectDB();
    const existing = await IntegrationOutbox.findOne({ eventId });
    if (!existing) return null;

    const newRetryCount = existing.retryCount + 1;
    const message = error instanceof Error ? error.message : String(error);
    const category = error instanceof ERPIntegrationError ? error.category : "UNKNOWN_ERROR";
    const isTransient = error instanceof ERPIntegrationError ? error.isTransient : true;

    // Check if dead-letter threshold is met
    const shouldDeadLetter = !isTransient || newRetryCount >= existing.maxRetries;
    const nextStatus: OutboxEventState = shouldDeadLetter ? "DEAD_LETTER" : "FAILED";

    // Exponential backoff with full jitter: min(300s, base * 2^retries + jitter)
    const baseDelaySec = 2;
    const maxDelaySec = 300;
    const expDelay = Math.min(maxDelaySec, baseDelaySec * Math.pow(2, newRetryCount));
    const jitter = Math.random() * expDelay;
    const totalDelayMs = Math.round((expDelay + jitter) * 1000);
    const nextRetryAt = shouldDeadLetter ? new Date(0) : new Date(Date.now() + totalDelayMs);

    return IntegrationOutbox.findOneAndUpdate(
      { eventId },
      {
        $set: {
          status: nextStatus,
          retryCount: newRetryCount,
          nextRetryAt,
          leasedUntil: null,
          leaseWorkerId: null,
          lastError: {
            message: message.slice(0, 500),
            category,
            timestamp: new Date(),
          },
        },
      },
      { new: true }
    );
  }

  /**
   * Aggregates outbox metrics for the administrative dashboard
   */
  public static async getOutboxSummary(
    businessId: string,
    dealershipId?: string
  ): Promise<OutboxSummaryDTO> {
    await connectDB();
    const match: Record<string, unknown> = { businessId };
    if (dealershipId) match.dealershipId = dealershipId;

    const pipeline = [
      { $match: match },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ];

    const results = await IntegrationOutbox.aggregate(pipeline);
    const summary: OutboxSummaryDTO = {
      pending: 0,
      processing: 0,
      succeeded: 0,
      failed: 0,
      deadLetter: 0,
      total: 0,
    };

    for (const r of results) {
      const cnt = Number(r.count) || 0;
      summary.total += cnt;
      if (r._id === "PENDING") summary.pending = cnt;
      else if (r._id === "PROCESSING") summary.processing = cnt;
      else if (r._id === "SUCCEEDED") summary.succeeded = cnt;
      else if (r._id === "FAILED") summary.failed = cnt;
      else if (r._id === "DEAD_LETTER") summary.deadLetter = cnt;
    }

    return summary;
  }

  /**
   * Lists outbox events with tenant isolation
   */
  public static async listEvents(params: {
    businessId: string;
    dealershipId?: string;
    status?: OutboxEventState;
    limit?: number;
    skip?: number;
  }): Promise<{ events: IntegrationOutboxDocument[]; total: number }> {
    await connectDB();
    const query: Record<string, unknown> = { businessId: params.businessId };
    if (params.dealershipId) query.dealershipId = params.dealershipId;
    if (params.status) query.status = params.status;

    const limit = Math.min(100, Math.max(1, params.limit || 20));
    const skip = Math.max(0, params.skip || 0);

    const [events, total] = await Promise.all([
      IntegrationOutbox.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      IntegrationOutbox.countDocuments(query),
    ]);

    return { events: events as unknown as IntegrationOutboxDocument[], total };
  }
}
