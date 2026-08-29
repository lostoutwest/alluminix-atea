import type { HTMLAttributes } from "react";
import clsx from "clsx";
import "./Component.css";

export function Loading({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={clsx("atea-loading", className)} role="status" {...props}>
      <span />
    </div>
  );
}
