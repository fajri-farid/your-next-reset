"use client";

import { useEffect } from "react";
import { registerAppServiceWorker } from "@/lib/notifications/service-worker";

/**
 * Registers `/sw.js` silently in production after initial page load so visited
 * and installed copies stay available offline without requesting notification permission.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (document.readyState === "complete") {
      void registerAppServiceWorker();
      return;
    }

    const handleLoad = () => {
      void registerAppServiceWorker();
    };
    window.addEventListener("load", handleLoad, { once: true });
    return () => window.removeEventListener("load", handleLoad);
  }, []);

  return null;
}
