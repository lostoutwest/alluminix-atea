import type { HTMLAttributes, ReactNode } from "react";
import clsx from "clsx";
import "./Component.css";

type HeaderProps = HTMLAttributes<HTMLElement> & {
  actions?: ReactNode;
  title: string;
};

export function Header({ actions, className, title, ...props }: HeaderProps) {
  return (
    <header className={clsx("atea-header", className)} {...props}>
      <h1>{title}</h1>
      {actions ? <div className="atea-header__actions">{actions}</div> : null}
    </header>
  );
}
