import { connectToDatabase } from "@/lib/db/mongodb";
import { NotificationPreference } from "@/models/notification-preference";
import { ForbiddenError } from "@/lib/auth/errors";
import type { AuthContext } from "@/types/auth";
import type { NotificationCategory, NotificationPreferenceDTO } from "@/types/notifications-audit";

export const ALL_NOTIFICATION_CATEGORIES: NotificationCategory[] = [
  "ORDERS",
  "PRE_ORDERS",
  "CUSTOM_ORDERS",
  "FIELD_OPERATIONS",
  "ERP",
  "RECONCILIATION",
  "TARGETS",
  "SYSTEM",
  "SECURITY",
];

export class NotificationPreferencesService {
  public static async getPreferences(auth: AuthContext): Promise<NotificationPreferenceDTO> {
    await connectToDatabase();
    const businessId = auth.membership.businessId || "PLATFORM";
    const doc = await NotificationPreference.findOne({
      businessId,
      userId: auth.user.id,
    }).lean();

    if (!doc) {
      return {
        businessId,
        userId: auth.user.id,
        inAppEnabled: true,
        enabledCategories: ALL_NOTIFICATION_CATEGORIES,
        mutedEventTypes: [],
        updatedAt: new Date().toISOString(),
      };
    }

    return {
      businessId: doc.businessId,
      userId: doc.userId,
      inAppEnabled: doc.inAppEnabled,
      enabledCategories: doc.enabledCategories,
      mutedEventTypes: doc.mutedEventTypes || [],
      updatedAt: doc.updatedAt.toISOString(),
    };
  }

  public static async updatePreferences(
    auth: AuthContext,
    input: {
      inAppEnabled?: boolean;
      enabledCategories?: NotificationCategory[];
      mutedEventTypes?: string[];
    }
  ): Promise<NotificationPreferenceDTO> {
    await connectToDatabase();
    const businessId = auth.membership.businessId;
    if (!businessId && auth.role !== "SOFTWARE_SUPER_ADMIN") {
      throw new ForbiddenError("Missing business context.");
    }
    const targetBiz = businessId || "PLATFORM";

    const update: Record<string, unknown> = {};
    if (input.inAppEnabled !== undefined) update.inAppEnabled = input.inAppEnabled;
    if (input.enabledCategories !== undefined) {
      // Security & critical system categories always remain enabled
      const merged = new Set<NotificationCategory>([...input.enabledCategories, "SECURITY"]);
      update.enabledCategories = Array.from(merged);
    }
    if (input.mutedEventTypes !== undefined) {
      update.mutedEventTypes = input.mutedEventTypes;
    }

    const doc = await NotificationPreference.findOneAndUpdate(
      { businessId: targetBiz, userId: auth.user.id },
      { $set: update, $setOnInsert: { businessId: targetBiz, userId: auth.user.id } },
      { upsert: true, new: true }
    );

    return {
      businessId: doc.businessId,
      userId: doc.userId,
      inAppEnabled: doc.inAppEnabled,
      enabledCategories: doc.enabledCategories,
      mutedEventTypes: doc.mutedEventTypes || [],
      updatedAt: doc.updatedAt.toISOString(),
    };
  }
}
