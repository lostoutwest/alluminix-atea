import type { HTMLAttributes } from "react";
import clsx from "clsx";
import "./Component.css";

type CircularDialProps = HTMLAttributes<HTMLDivElement> & {
  label: string;
  value: number;
};

export function CircularDial({
  className,
  label,
  value,
  ...props
}: CircularDialProps) {
  return (
    <div className={clsx("atea-circular-dial", className)} {...props}>
      <span className="atea-circular-dial__value">{value}</span>
      <span className="atea-circular-dial__label">{label}</span>
    </div>
  );
}
