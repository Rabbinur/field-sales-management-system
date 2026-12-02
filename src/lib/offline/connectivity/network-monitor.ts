import type { ConnectivityStatus } from "@/types/offline";

export async function checkServerReachability(timeoutMs = 4000): Promise<ConnectivityStatus> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return "OFFLINE";
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch("/api/sync/status", {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      signal: controller.signal,
    });
    if (res.ok) return "ONLINE";
    if (res.status === 401 || res.status === 403) return "ONLINE";
    return "DEGRADED";
  } catch {
    return typeof navigator !== "undefined" && navigator.onLine ? "DEGRADED" : "OFFLINE";
  } finally {
    clearTimeout(timer);
  }
}

export function subscribeConnectivityEvents(onOnline: () => void, onOffline: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const handleVisibility = () => {
    if (document.visibilityState === "visible" && navigator.onLine) {
      onOnline();
    }
  };

  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);
  document.addEventListener("visibilitychange", handleVisibility);

  return () => {
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
    document.removeEventListener("visibilitychange", handleVisibility);
  };
}
