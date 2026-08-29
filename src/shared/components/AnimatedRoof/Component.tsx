import type { HTMLAttributes } from "react";
import clsx from "clsx";
import "./Component.css";

export function AnimatedRoof({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("atea-animated-roof", className)} {...props} />;
}
