import type { PropsWithChildren } from "react";
import { motion } from "framer-motion";

export default function AuthLayout({ children }: PropsWithChildren) {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        background: "radial-gradient(circle at top,#243d56 0%,#152333 70%)",
      }}
    >
      <motion.div
        animate={{ opacity: 1 }}
        initial={{ opacity: 0 }}
        transition={{ duration: 0.6 }}
      >
        {children}
      </motion.div>
    </div>
  );
}
