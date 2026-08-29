import type { ReactNode } from "react";
import GlassCard from "@/shared/components/GlassCard";

export default function DashboardCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <GlassCard>
      <h3
        style={{
          color: "#8aacbf",
          marginBottom: 14,
        }}
      >
        {title}
      </h3>

      {children}
    </GlassCard>
  );
}
