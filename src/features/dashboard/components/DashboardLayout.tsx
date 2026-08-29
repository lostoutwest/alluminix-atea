import type { ReactNode } from "react";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        minHeight: "100vh",
        padding: 28,
        background: "linear-gradient(180deg,#152333,#0f1c2a)",
      }}
    >
      {children}
    </div>
  );
}
