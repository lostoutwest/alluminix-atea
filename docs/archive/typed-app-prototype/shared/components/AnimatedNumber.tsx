import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { useEffect } from "react";

type AnimatedNumberProps = {
  value: number;
  suffix?: string;
  prefix?: string;
};

export default function AnimatedNumber({
  value,
  suffix = "",
  prefix = "",
}: AnimatedNumberProps) {
  const motionValue = useMotionValue(value);
  const displayValue = useTransform(
    motionValue,
    (current) => `${prefix}${Math.round(current)}${suffix}`,
  );

  useEffect(() => {
    const controls = animate(motionValue, value, {
      type: "spring",
      stiffness: 140,
      damping: 18,
    });

    return controls.stop;
  }, [motionValue, value]);

  return <motion.span>{displayValue}</motion.span>;
}
