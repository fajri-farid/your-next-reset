"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AlertTriangle, CheckCircle2, Flame, Info, X } from "lucide-react";

export type ToastVariant = "ready" | "soon" | "limit" | "info";

export interface ToastInput {
  variant: ToastVariant;
  title: string;
  body?: string;
}

interface ToastItem extends ToastInput {
  id: string;
}

interface ToastContextValue {
  pushToast: (toast: ToastInput) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_STYLES: Record<ToastVariant, string> = {
  ready: "border-status-ready/40",
  soon: "border-status-soon/45",
  limit: "border-status-limit/45",
  info: "border-status-active/40",
};

function ToastIcon({ variant }: { variant: ToastVariant }) {
  if (variant === "ready") {
    return <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-status-ready" aria-hidden="true" />;
  }
  if (variant === "soon") {
    return <AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-soon" aria-hidden="true" />;
  }
  if (variant === "limit") {
    return <Flame className="mt-0.5 size-4 shrink-0 text-status-limit" aria-hidden="true" />;
  }
  return <Info className="mt-0.5 size-4 shrink-0 text-status-active" aria-hidden="true" />;
}

/**
 * Top-layer notification provider backed by native `popover="manual"` and an
 * `aria-live="polite"` announcement region for screen readers.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [liveMessage, setLiveMessage] = useState("");
  const layerRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const counterRef = useRef(0);

  const dismissToast = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing) {
      clearTimeout(existing);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const scheduleAutoDismiss = useCallback(
    (id: string) => {
      const arm = () => {
        const timer = setTimeout(() => {
          const el = document.querySelector(`[data-toast-id="${id}"]`);
          if (el && (el.contains(document.activeElement) || el.matches(":hover"))) {
            arm();
            return;
          }
          dismissToast(id);
        }, 4800);
        timersRef.current.set(id, timer);
      };
      arm();
    },
    [dismissToast],
  );

  const pushToast = useCallback(
    (toast: ToastInput) => {
      const id = `nr-toast-${++counterRef.current}`;
      setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
      scheduleAutoDismiss(id);

      const spoken = toast.body ? `${toast.title}. ${toast.body}` : toast.title;
      const docWithNotify = document as Document & {
        ariaNotify?: (text: string) => void;
      };
      if (typeof docWithNotify.ariaNotify === "function") {
        docWithNotify.ariaNotify(spoken);
      }
      setLiveMessage("");
      requestAnimationFrame(() => setLiveMessage(spoken));
    },
    [scheduleAutoDismiss],
  );

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const supportsPopover =
      typeof HTMLElement !== "undefined" &&
      Object.hasOwn(HTMLElement.prototype, "popover");

    if (toasts.length > 0) {
      if (supportsPopover) {
        if (!layer.matches(":popover-open")) {
          try {
            layer.showPopover();
          } catch {
            layer.classList.add(":popover-open");
          }
        }
      } else {
        layer.classList.add(":popover-open");
      }
    } else if (supportsPopover) {
      if (layer.matches(":popover-open")) {
        try {
          layer.hidePopover();
        } catch {
          layer.classList.remove(":popover-open");
        }
      }
    } else {
      layer.classList.remove(":popover-open");
    }
  }, [toasts.length]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <p className="sr-only">Notifications</p>
      <div aria-live="polite" className="sr-only">
        {liveMessage}
      </div>
      <div
        ref={layerRef}
        className="nr-toast-layer"
        role="region"
        aria-label="Notifications"
        {...({ popover: "manual" } as Record<string, string>)}
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            data-toast-id={toast.id}
            className={`flex items-start gap-2.5 rounded-lg border bg-surface px-3.5 py-3 text-ink shadow-2xl ${VARIANT_STYLES[toast.variant]}`}
          >
            <ToastIcon variant={toast.variant} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-snug">{toast.title}</p>
              {toast.body ? (
                <p className="mt-0.5 text-xs text-ink-muted">{toast.body}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Close notification"
              className="rounded-md p-1 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return ctx;
}
