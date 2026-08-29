import type { HTMLAttributes, ReactNode } from "react";
import clsx from "clsx";
import "./Component.css";

type ModalProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
  open: boolean;
};

export function Modal({ children, className, open, ...props }: ModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div className="atea-modal">
      <div className={clsx("atea-modal__panel", className)} {...props}>
        {children}
      </div>
    </div>
  );
}
