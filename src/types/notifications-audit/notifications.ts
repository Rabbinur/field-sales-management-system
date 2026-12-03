export type NotificationCategory =
  | "ORDERS"
  | "PRE_ORDERS"
  | "CUSTOM_ORDERS"
  | "FIELD_OPERATIONS"
  | "ERP"
  | "RECONCILIATION"
  | "TARGETS"
  | "SYSTEM"
  | "SECURITY";

export type NotificationStatus = "UNREAD" | "READ" | "ARCHIVED" | "EXPIRED";

export interface NotificationDTO {
  notificationId: string;
  notificationNumber: string;
  businessId: string;
  dealershipId?: string | null;
  recipientUserId: string;
  deduplicationKey: string;
  notificationType: string;
  category: NotificationCategory;
  title: string;
  message: string;
  actionUrl?: string | null;
  actionLabel?: string | null;
  metadata?: Record<string, unknown>;
  status: NotificationStatus;
  isRead: boolean;
  readAt?: string | null;
  deliveredAt: string;
  archivedAt?: string | null;
  expiresAt?: string | null;
  sourceType: string;
  sourceId: string;
  sourceEventId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationPreferenceDTO {
  businessId: string;
  userId: string;
  inAppEnabled: boolean;
  enabledCategories: NotificationCategory[];
  mutedEventTypes: string[];
  updatedAt: string;
}
