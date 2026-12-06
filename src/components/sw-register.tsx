"use client";

import { useEffect } from "react";

// Registered on every visit so the offline page is cached before the signal drops
export function ServiceWorkerRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
