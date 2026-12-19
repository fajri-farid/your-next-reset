"use client";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * Root-layout fallback rendered when `layout.tsx` itself fails.
 * Must render its own `<html>` and `<body>` elements per Next.js App Router rules.
 */
export default function GlobalError({ reset }: GlobalErrorProps) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: "24px",
          fontFamily: "system-ui, -apple-system, sans-serif",
          backgroundColor: "#090b0f",
          color: "#f1f5f9",
        }}
      >
        <main
          style={{
            width: "100%",
            maxWidth: "420px",
            borderRadius: "14px",
            border: "1px solid #263042",
            backgroundColor: "#111622",
            padding: "28px 24px",
            textAlign: "center",
          }}
        >
          <h1 style={{ margin: "0 0 10px", fontSize: "20px", fontWeight: 700 }}>
            YourNextReset could not load
          </h1>
          <p
            style={{
              margin: "0 0 20px",
              fontSize: "14px",
              lineHeight: 1.5,
              color: "#94a3b8",
            }}
          >
            Reload the page to try again. Your locally saved reset timers are
            still stored in this browser.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              cursor: "pointer",
              border: "none",
              borderRadius: "8px",
              padding: "10px 18px",
              fontSize: "14px",
              fontWeight: 600,
              backgroundColor: "#38bdf8",
              color: "#07131d",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
