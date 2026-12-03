import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { Membership } from "@/models/membership";
import { Notification } from "@/models/notification";
import { NotificationPreference } from "@/models/notification-preference";
import { redactSensitiveData } from "@/lib/audit/redactor";
import type { NotificationCategory } from "@/types/notifications-audit";

export interface DispatchNotificationInput {
  businessId: string;
  dealershipId?: string | null;
  recipientUserIds?: string[];
  targetRoles?: Array<"MOTHER_COMPANY_ADMIN" | "DEALERSHIP_ADMIN" | "SALES_REPRESENTATIVE">;
  deduplicationKey: string;
  notificationType: string;
  category: NotificationCategory;
  title: string;
  message: string;
  actionUrl?: string | null;
  actionLabel?: string | null;
  metadata?: Record<string, unknown>;
  sourceType: string;
  sourceId: string;
  sourceEventId?: string | null;
  isMandatory?: boolean;
  expiresInDays?: number;
}

export class NotificationDispatcher {
  public static async resolveRecipients(params: {
    businessId: string;
    dealershipId?: string | null;
    recipientUserIds?: string[];
    targetRoles?: Array<"MOTHER_COMPANY_ADMIN" | "DEALERSHIP_ADMIN" | "SALES_REPRESENTATIVE">;
  }): Promise<string[]> {
    const ids = new Set<string>(params.recipientUserIds || []);

    if (params.targetRoles && params.targetRoles.length > 0) {
      const roleFilter: Record<string, unknown> = {
        businessId: params.businessId,
        status: "ACTIVE",
        role: { $in: params.targetRoles },
      };
      if (params.dealershipId) {
        roleFilter.$or = [
          { dealershipId: params.dealershipId },
          { role: "MOTHER_COMPANY_ADMIN", allowedDealershipIds: params.dealershipId },
        ];
      }
      const memberships = await Membership.find(roleFilter).select("userId").lean();
      for (const m of memberships) {
        if (m.userId) ids.add(String(m.userId));
      }
    }

    return Array.from(ids);
  }

  public static async dispatch(input: DispatchNotificationInput): Promise<number> {
    try {
      await connectDB();
      const recipients = await this.resolveRecipients({
        businessId: input.businessId,
        dealershipId: input.dealershipId,
        recipientUserIds: input.recipientUserIds,
        targetRoles: input.targetRoles,
      });
      if (recipients.length === 0) return 0;

      const prefs = await NotificationPreference.find({
        businessId: input.businessId,
        userId: { $in: recipients },
      }).lean();
      const prefMap = new Map(prefs.map((p) => [p.userId, p]));

      const now = new Date();
      const expiresAt = input.expiresInDays
        ? new Date(now.getTime() + input.expiresInDays * 86400 * 1000)
        : new Date(now.getTime() + 60 * 86400 * 1000);
      const safeMeta = input.metadata
        ? (redactSensitiveData(input.metadata) as Record<string, unknown>)
        : {};

      let createdCount = 0;
      for (const recipientUserId of recipients) {
        const pref = prefMap.get(recipientUserId);
        if (!input.isMandatory && pref) {
          if (!pref.inAppEnabled) continue;
          if (!pref.enabledCategories.includes(input.category)) continue;
          if (pref.mutedEventTypes?.includes(input.notificationType)) continue;
        }

        const dedupKey = `${input.deduplicationKey}:${recipientUserId}`;
        const res = await Notification.updateOne(
          { recipientUserId, deduplicationKey: dedupKey },
          {
            $setOnInsert: {
              notificationId: `ntf-${crypto.randomUUID()}`,
              notificationNumber: `NTF-${now.toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`,
              businessId: input.businessId,
              dealershipId: input.dealershipId ?? null,
              recipientUserId,
              deduplicationKey: dedupKey,
              notificationType: input.notificationType,
              category: input.category,
              title: input.title,
              message: input.message,
              actionUrl: input.actionUrl ?? null,
              actionLabel: input.actionLabel ?? null,
              metadata: safeMeta,
              status: "UNREAD",
              isRead: false,
              deliveredAt: now,
              expiresAt,
              sourceType: input.sourceType,
              sourceId: input.sourceId,
              sourceEventId: input.sourceEventId ?? null,
            },
          },
          { upsert: true }
        );
        if (res.upsertedCount && res.upsertedCount > 0) {
          createdCount++;
        }
      }

      return createdCount;
    } catch (err) {
      console.error("NotificationDispatcher.dispatch failed safely:", err);
      return 0;
    }
  }
}
