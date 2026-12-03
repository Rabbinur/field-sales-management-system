import { connectToDatabase } from "@/lib/db/mongodb";
import { Notification, type NotificationDocument } from "@/models/notification";
import { ForbiddenError, NotFoundError } from "@/lib/auth/errors";
import type { AuthContext } from "@/types/auth";
import type { NotificationDTO } from "@/types/notifications-audit";

export function toNotificationDTO(doc: NotificationDocument): NotificationDTO {
  return {
    notificationId: doc.notificationId,
    notificationNumber: doc.notificationNumber,
    businessId: doc.businessId,
    dealershipId: doc.dealershipId ?? null,
    recipientUserId: doc.recipientUserId,
    deduplicationKey: doc.deduplicationKey,
    notificationType: doc.notificationType,
    category: doc.category,
    title: doc.title,
    message: doc.message,
    actionUrl: doc.actionUrl ?? null,
    actionLabel: doc.actionLabel ?? null,
    metadata: doc.metadata ?? {},
    status: doc.status,
    isRead: doc.isRead,
    readAt: doc.readAt ? doc.readAt.toISOString() : null,
    deliveredAt: doc.deliveredAt.toISOString(),
    archivedAt: doc.archivedAt ? doc.archivedAt.toISOString() : null,
    expiresAt: doc.expiresAt ? doc.expiresAt.toISOString() : null,
    sourceType: doc.sourceType,
    sourceId: doc.sourceId,
    sourceEventId: doc.sourceEventId ?? null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export class NotificationService {
  private static getScopeFilter(auth: AuthContext): Record<string, unknown> {
    if (!auth.membership.businessId && auth.role !== "SOFTWARE_SUPER_ADMIN") {
      throw new ForbiddenError("Missing authoritative business context.");
    }
    return {
      businessId: auth.membership.businessId || "PLATFORM",
      recipientUserId: auth.user.id,
    };
  }

  public static async listNotifications(
    auth: AuthContext,
    query: { status: string; category: string; page: number; limit: number }
  ) {
    await connectToDatabase();
    const filter: Record<string, unknown> = {
      ...this.getScopeFilter(auth),
      $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
    };

    if (query.status === "ALL") {
      filter.status = { $in: ["UNREAD", "READ"] };
    } else {
      filter.status = query.status;
    }
    if (query.category && query.category !== "ALL") {
      filter.category = query.category;
    }

    const skip = (query.page - 1) * query.limit;
    const [docs, total, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit),
      Notification.countDocuments(filter),
      Notification.countDocuments({
        ...this.getScopeFilter(auth),
        status: "UNREAD",
        isRead: false,
      }),
    ]);

    return {
      notifications: docs.map(toNotificationDTO),
      unreadCount,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  public static async getUnreadCount(auth: AuthContext): Promise<number> {
    await connectToDatabase();
    return Notification.countDocuments({
      ...this.getScopeFilter(auth),
      status: "UNREAD",
      isRead: false,
    });
  }

  public static async getNotificationById(auth: AuthContext, notificationId: string): Promise<NotificationDTO> {
    await connectToDatabase();
    const doc = await Notification.findOne({
      ...this.getScopeFilter(auth),
      notificationId,
    });
    if (!doc) throw new NotFoundError(`Notification '${notificationId}' not found.`);
    return toNotificationDTO(doc);
  }

  public static async markRead(auth: AuthContext, notificationId: string): Promise<NotificationDTO> {
    await connectToDatabase();
    const doc = await Notification.findOneAndUpdate(
      { ...this.getScopeFilter(auth), notificationId, status: { $ne: "ARCHIVED" } },
      { $set: { status: "READ", isRead: true, readAt: new Date() } },
      { new: true }
    );
    if (!doc) throw new NotFoundError(`Notification '${notificationId}' not found.`);
    return toNotificationDTO(doc);
  }

  public static async markUnread(auth: AuthContext, notificationId: string): Promise<NotificationDTO> {
    await connectToDatabase();
    const doc = await Notification.findOneAndUpdate(
      { ...this.getScopeFilter(auth), notificationId, status: { $ne: "ARCHIVED" } },
      { $set: { status: "UNREAD", isRead: false, readAt: null } },
      { new: true }
    );
    if (!doc) throw new NotFoundError(`Notification '${notificationId}' not found.`);
    return toNotificationDTO(doc);
  }

  public static async archive(auth: AuthContext, notificationId: string): Promise<NotificationDTO> {
    await connectToDatabase();
    const doc = await Notification.findOneAndUpdate(
      { ...this.getScopeFilter(auth), notificationId },
      { $set: { status: "ARCHIVED", archivedAt: new Date() } },
      { new: true }
    );
    if (!doc) throw new NotFoundError(`Notification '${notificationId}' not found.`);
    return toNotificationDTO(doc);
  }

  public static async markAllRead(auth: AuthContext): Promise<number> {
    await connectToDatabase();
    const res = await Notification.updateMany(
      { ...this.getScopeFilter(auth), status: "UNREAD", isRead: false },
      { $set: { status: "READ", isRead: true, readAt: new Date() } }
    );
    return res.modifiedCount ?? 0;
  }
}
