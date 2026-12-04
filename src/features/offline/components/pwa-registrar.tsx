"use client";

import * as React from "react";

export const SR_PRECACHE_ROUTES = [
  "/sr/home",
  "/sr/orders",
  "/sr/outlets",
  "/sr/collections",
  "/sr/visits",
  "/sr/sync",
  "/sr/routes",
  "/sr/profile",
];

export function postPrecacheSrRoutes() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) return;

  navigator.serviceWorker.ready
    .then((reg) => {
      const target = reg.active || navigator.serviceWorker.controller;
      if (target) {
        target.postMessage({ type: "PRECACHE_SR_ROUTES", routes: SR_PRECACHE_ROUTES });
      }
    })
    .catch(() => {
      // Ignore precache signaling errors
    });
}

export function PwaRegistrar() {
  React.useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((reg) => {
        if (reg.waiting) {
          reg.waiting.postMessage({ type: "SKIP_WAITING" });
        }
        postPrecacheSrRoutes();
      })
      .catch(() => {
        // Service worker registration failure should not block app usage
      });
  }, []);

  return null;
}
