import type { PropsWithChildren } from "react";
import { motion } from "framer-motion";
import type { HTMLMotionProps } from "framer-motion";
import { colors } from "@/shared/theme/colors";
import { radius } from "@/shared/theme/radius";
import { shadows } from "@/shared/theme/shadows";

type GlassCardProps = PropsWithChildren<HTMLMotionProps<"div">>;

export default function GlassCard({
  children,
  style,
  ...props
}: GlassCardProps) {
  return (
    <motion.div
      animate={{ opacity: 1, y: 0 }}
      initial={{ opacity: 0, y: 20 }}
      style={{
        background: colors.glass,
        backdropFilter: "blur(18px)",
        border: `1px solid ${colors.border}`,
        borderRadius: radius.lg,
        padding: 28,
        boxShadow: shadows.glass,
        ...style,
      }}
      {...props}
    >
      {children}
    </motion.div>
  );
}
