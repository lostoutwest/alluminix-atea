import type { HTMLAttributes } from "react";
import clsx from "clsx";
import "./Component.css";

type StatusTone = "neutral" | "success" | "warning" | "danger";

type StatusChipProps = HTMLAttributes<HTMLSpanElement> & {
  label: string;
  tone?: StatusTone;
};

export function StatusChip({
  className,
  label,
  tone = "neutral",
  ...props
}: StatusChipProps) {
  return (
    <span
      className={clsx(
        "atea-status-chip",
        `atea-status-chip--${tone}`,
        className,
      )}
      {...props}
    >
      {label}
    </span>
  );
}
