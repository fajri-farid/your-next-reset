"use client";

interface SwitchRowProps {
  title: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  surfaceClassName?: string;
}

/**
 * Reusable accessible toggle row using the native HTML `<input type="checkbox" switch>`
 * control (progressively enhanced on supporting browsers, standard checkbox elsewhere).
 */
export function SwitchRow({
  title,
  description,
  checked,
  onChange,
  surfaceClassName = "bg-surface-muted",
}: SwitchRowProps) {
  return (
    <label
      className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border px-3.5 py-2.5 ${surfaceClassName}`}
    >
      <span>
        <span className="block text-xs font-semibold text-ink">{title}</span>
        <span className="block text-xs text-ink-muted">{description}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-5 w-9 shrink-0 cursor-pointer accent-accent"
        {...({ switch: "" } as Record<string, string>)}
      />
    </label>
  );
}
