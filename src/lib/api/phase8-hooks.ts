"use client";
/* ══════════════════════════════════════════════════════════════
   phase8-hooks.ts — Phase 8 real-data hooks

   • useUserDashboard()        GET /users/me/dashboard
     Real KPI numbers, BS-month document series, category split and
     plan quota for the user dashboard (replaces the last prototype
     dictionary values).
   • useMyNotifications()      GET /notifications  (in-app inbox)
   • useMarkNotificationRead() POST /notifications/:id/read
   • useMarkAllNotificationsRead() POST /notifications/read-all
   ══════════════════════════════════════════════════════════════ */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";

export interface DashboardMonthlyPoint {
  bs_year: number;
  bs_month: number;
  count: number;
  label: { ne: string; en: string };
}

export interface DashboardCategoryPoint {
  id: string;
  label: { en: string; ne: string };
  count: number;
}

export interface UserDashboard {
  documents_total: number;
  pending_submissions: number;
  companies_active: number;
  quota: {
    unlimited: boolean;
    used: number;
    limit: number | null;
    window: "daily" | "monthly" | "unlimited";
    percent: number;
    /* Phase 2 — quota display extras: remaining docs, exhausted flag
       and when the next quota window opens (Nepal midnight for the
       Free tier; subscription renewal for Daily / Monthly). */
    remaining?: number | null;
    exhausted?: boolean;
    reset_at?: string | null;
    plan_slug: string | null;
    plan_name: { en: string; ne: string } | null;
  };
  monthly: DashboardMonthlyPoint[];
  category_split: DashboardCategoryPoint[];
}

export function useUserDashboard() {
  return useQuery({
    queryKey: ["user", "dashboard"],
    queryFn: async () => (await api.get<UserDashboard>("/users/me/dashboard")).data,
    staleTime: 30_000,
    retry: 1,
  });
}

export interface InboxNotification {
  id: string;
  channel: string;
  type: string;
  title: { en: string; ne: string };
  body: { en: string; ne: string };
  data: Record<string, unknown>;
  read_at: string | null;
  sent_at: string | null;
  created_at: string;
  delivery_status: string;
}

export interface NotificationInbox {
  items: InboxNotification[];
  unread: number;
}

export function useMyNotifications(perPage = 20) {
  return useQuery({
    queryKey: ["notifications", "inbox", perPage],
    queryFn: async () =>
      (await api.get<NotificationInbox>("/notifications", { per_page: perPage })).data,
    staleTime: 15_000,
    retry: 1,
  });
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.post(`/notifications/${id}/read`);
      return id;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await api.post("/notifications/read-all");
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

/** Compact relative time: "2h", "5h", "1d" (matches the topbar style). */
export function notifAgo(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "";
  const m = Math.floor(ms / 60_000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  return `${d}d`;
}
