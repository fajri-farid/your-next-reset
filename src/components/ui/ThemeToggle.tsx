"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

const STORAGE_KEY = "color-scheme";
type ColorScheme = "light" | "dark";

function getSystemScheme(): ColorScheme {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function getStoredScheme(): ColorScheme | null {
  if (typeof window === "undefined") return null;
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    return val === "light" || val === "dark" ? val : null;
  } catch {
    return null;
  }
}

function applyMetaColorScheme(value: ColorScheme | "light dark") {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", value);
  }
}

function applyFaviconColorScheme(scheme: ColorScheme) {
  const favicon = document.head.querySelector<HTMLLinkElement>('link[rel="icon"]');
  const href = scheme === "light" ? "/icons/favicon-light.ico" : "/favicon.ico";

  // Keep Next.js's fingerprint on the fallback icon until the theme changes.
  if (favicon && favicon.getAttribute("href")?.split("?")[0] !== href) {
    favicon.href = href;
  }
}

interface ThemeToggleProps {
  label: string;
}

/** Applies the page's resolved color scheme to the theme control and tab icon. */
export function ThemeToggle({ label }: ThemeToggleProps) {
  const [resolvedScheme, setResolvedScheme] = useState<ColorScheme>("dark");

  useEffect(() => {
    const sync = () => {
      const stored = getStoredScheme();
      const effective = stored ?? getSystemScheme();
      applyMetaColorScheme(stored ?? "light dark");
      applyFaviconColorScheme(effective);
      setResolvedScheme(effective);
    };

    const frame = requestAnimationFrame(sync);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onMediaChange = () => {
      if (!getStoredScheme()) {
        const effective = media.matches ? "dark" : "light";
        applyFaviconColorScheme(effective);
        setResolvedScheme(effective);
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) sync();
    };

    media.addEventListener("change", onMediaChange);
    window.addEventListener("storage", onStorage);
    return () => {
      cancelAnimationFrame(frame);
      media.removeEventListener("change", onMediaChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const handleToggle = () => {
    const system = getSystemScheme();
    const target: ColorScheme =
      resolvedScheme === "dark" ? "light" : "dark";

    try {
      if (target === system) {
        window.localStorage.removeItem(STORAGE_KEY);
        applyMetaColorScheme("light dark");
      } else {
        window.localStorage.setItem(STORAGE_KEY, target);
        applyMetaColorScheme(target);
      }
    } catch {
      applyMetaColorScheme(target);
    }

    applyFaviconColorScheme(target);
    setResolvedScheme(target);
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={label}
      title={label}
      className="grid size-10 sm:size-8 shrink-0 place-items-center rounded-lg border border-border bg-surface-muted text-ink-muted transition-colors hover:text-ink"
    >
      {resolvedScheme === "dark" ? (
        <Sun className="size-4" aria-hidden="true" />
      ) : (
        <Moon className="size-4" aria-hidden="true" />
      )}
    </button>
  );
}
