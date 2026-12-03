import { baseApi } from "@/lib/api/base-api";
import type { NotificationDTO, NotificationPreferenceDTO } from "@/types/notifications-audit";

export interface NotificationListParams {
  status?: string;
  category?: string;
  page?: number;
  limit?: number;
}

export const notificationsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getNotifications: builder.query<
      {
        success: boolean;
        notifications: NotificationDTO[];
        unreadCount: number;
        pagination: { page: number; limit: number; total: number; totalPages: number };
      },
      NotificationListParams | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.status) sp.set("status", params.status);
        if (params?.category) sp.set("category", params.category);
        if (params?.page) sp.set("page", String(params.page));
        if (params?.limit) sp.set("limit", String(params.limit));
        const qs = sp.toString();
        return qs ? `/notifications?${qs}` : "/notifications";
      },
      providesTags: ["Notification"],
    }),
    getUnreadNotificationCount: builder.query<{ success: boolean; unreadCount: number }, void>({
      query: () => "/notifications/unread-count",
      providesTags: ["NotificationCount"],
    }),
    markNotificationRead: builder.mutation<{ success: boolean; notification: NotificationDTO }, string>({
      query: (id) => ({ url: `/notifications/${encodeURIComponent(id)}/read`, method: "PATCH" }),
      invalidatesTags: ["Notification", "NotificationCount"],
    }),
    markNotificationUnread: builder.mutation<{ success: boolean; notification: NotificationDTO }, string>({
      query: (id) => ({ url: `/notifications/${encodeURIComponent(id)}/unread`, method: "PATCH" }),
      invalidatesTags: ["Notification", "NotificationCount"],
    }),
    archiveNotification: builder.mutation<{ success: boolean; notification: NotificationDTO }, string>({
      query: (id) => ({ url: `/notifications/${encodeURIComponent(id)}/archive`, method: "PATCH" }),
      invalidatesTags: ["Notification", "NotificationCount"],
    }),
    markAllNotificationsRead: builder.mutation<{ success: boolean; modifiedCount: number }, void>({
      query: () => ({ url: "/notifications/mark-all-read", method: "POST" }),
      invalidatesTags: ["Notification", "NotificationCount"],
    }),
    getNotificationPreferences: builder.query<{ success: boolean; preferences: NotificationPreferenceDTO }, void>({
      query: () => "/notifications/preferences",
      providesTags: ["NotificationPreference"],
    }),
    updateNotificationPreferences: builder.mutation<
      { success: boolean; preferences: NotificationPreferenceDTO },
      Record<string, unknown>
    >({
      query: (body) => ({ url: "/notifications/preferences", method: "PATCH", body }),
      invalidatesTags: ["NotificationPreference"],
    }),
  }),
});

export const {
  useGetNotificationsQuery,
  useGetUnreadNotificationCountQuery,
  useMarkNotificationReadMutation,
  useMarkNotificationUnreadMutation,
  useArchiveNotificationMutation,
  useMarkAllNotificationsReadMutation,
  useGetNotificationPreferencesQuery,
  useUpdateNotificationPreferencesMutation,
} = notificationsApi;
