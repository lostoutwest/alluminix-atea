import type { HTMLAttributes, ReactNode } from "react";
import clsx from "clsx";
import "./Component.css";

type BottomNavigationProps = HTMLAttributes<HTMLElement> & {
  children: ReactNode;
};

export function BottomNavigation({
  children,
  className,
  ...props
}: BottomNavigationProps) {
  return (
    <nav className={clsx("atea-bottom-navigation", className)} {...props}>
      {children}
    </nav>
  );
}
