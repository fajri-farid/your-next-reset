"use client";

import { useMemo } from "react";
import { encode } from "uqr";

interface QrCodeSvgProps {
  value: string;
  size?: number;
  label: string;
}

/**
 * Renders a crisp SVG QR code directly from a `uqr` matrix (no `dangerouslySetInnerHTML`)
 * framed with subtle scanner corner brackets and a high-contrast white quiet zone so phone
 * cameras lock on immediately in both light and dark themes.
 */
export function QrCodeSvg({ value, size = 148, label }: QrCodeSvgProps) {
  const { viewBoxSize, pathData } = useMemo(() => {
    const result = encode(value, { ecc: "M", border: 2 });
    const modules = result.data;
    const segments: string[] = [];

    for (let y = 0; y < modules.length; y += 1) {
      const row = modules[y];
      for (let x = 0; x < row.length; x += 1) {
        if (row[x]) {
          segments.push(`M${x},${y}h1v1h-1z`);
        }
      }
    }

    return {
      viewBoxSize: result.size,
      pathData: segments.join(""),
    };
  }, [value]);

  return (
    <div className="relative inline-flex shrink-0 rounded-2xl bg-white p-2.5 shadow-sm ring-1 ring-border">
      {/* Subtle scanner viewfinder corners for instant "scan me" affordance */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-1 -left-1 size-3.5 rounded-tl-lg border-t-2 border-l-2 border-accent"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-1 -right-1 size-3.5 rounded-tr-lg border-t-2 border-r-2 border-accent"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-1 -left-1 size-3.5 rounded-bl-lg border-b-2 border-l-2 border-accent"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-1 -bottom-1 size-3.5 rounded-br-lg border-r-2 border-b-2 border-accent"
      />

      <svg
        role="img"
        aria-label={label}
        width={size}
        height={size}
        viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
        shapeRendering="crispEdges"
        className="block rounded-lg"
      >
        <rect width={viewBoxSize} height={viewBoxSize} fill="#ffffff" />
        <path d={pathData} fill="#11151d" />
      </svg>
    </div>
  );
}
