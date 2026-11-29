"use client";

import { useEffect } from "react";

/** Installs the service worker on every visit, so the offline page is ready before the signal drops. */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
