import { motion } from "framer-motion";

export default function LoadingSpinner() {
  return (
    <motion.div
      animate={{ rotate: 360 }}
      role="status"
      style={{
        width: 42,
        height: 42,
        borderRadius: "50%",
        border: "3px solid rgba(255,255,255,.15)",
        borderTop: "3px solid #5bacea",
        margin: "0 auto",
      }}
      transition={{
        repeat: Infinity,
        duration: 1,
        ease: "linear",
      }}
    />
  );
}
