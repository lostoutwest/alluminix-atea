import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import AnimatedNumber from "@/shared/components/AnimatedNumber/AnimatedNumber";
import { haptic } from "@/shared/haptics";
import type { RoofState } from "../types";
import "./RoofDial.css";

type RoofDialProps = {
  position: number;
  moving: boolean;
  direction: RoofState["direction"];
  onPositionChange: (position: number) => void;
};

const louvreSlats = Array.from({ length: 6 }, (_, index) => index);

export default function RoofDial({
  position,
  moving,
  direction,
  onPositionChange,
}: RoofDialProps) {
  const dialRef = useRef<HTMLDivElement>(null);
  const animatedPosition = useMotionValue(position);
  const displayPosition = useTransform(animatedPosition, Math.round);
  const [display, setDisplay] = useState(position);
  const lastHapticPosition = useRef(position);
  const slatRotation = -10 + position * 0.62;
  const indicatorRotation = position * 3.6;

  useEffect(() => {
    const controls = animate(animatedPosition, position, {
      duration: 0.35,
      ease: "easeOut",
    });

    return controls.stop;
  }, [animatedPosition, position]);

  useEffect(() => {
    return displayPosition.on("change", setDisplay);
  }, [displayPosition]);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const dial = dialRef.current;

    if (!dial || moving) {
      return;
    }

    const rect = dial.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const radians = Math.atan2(clientY - centerY, clientX - centerX);
    const degrees = (radians * 180) / Math.PI;
    const normalized = (degrees + 450) % 360;
    const nextPosition = Math.round((normalized / 360) * 100);

    if (Math.abs(nextPosition - lastHapticPosition.current) >= 5) {
      lastHapticPosition.current = nextPosition;
      void haptic("selection");
    }

    onPositionChange(nextPosition);
  };

  return (
    <div
      aria-label={`Roof position ${position} percent`}
      className={moving ? "roof-dial roof-dial--moving" : "roof-dial"}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        updateFromPointer(event.clientX, event.clientY);
      }}
      onPointerMove={(event) => {
        if (event.buttons === 1) {
          updateFromPointer(event.clientX, event.clientY);
        }
      }}
      ref={dialRef}
      role="slider"
      tabIndex={0}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={position}
    >
      <motion.svg
        animate={{ rotate: indicatorRotation }}
        className="roof-dial__svg"
        viewBox="0 0 240 240"
        transition={{ duration: 0.35, ease: "easeOut" }}
      >
        <circle className="roof-dial__ring" cx="120" cy="120" r="96" />
        <circle className="roof-dial__inner" cx="120" cy="120" r="74" />
        <line
          className="roof-dial__needle"
          x1="120"
          x2="120"
          y1="120"
          y2="44"
        />
        <circle className="roof-dial__needle-cap" cx="120" cy="120" r="12" />
      </motion.svg>

      <div className="roof-dial__content">
        <motion.div className="roof-dial__value">
          <AnimatedNumber value={display} suffix="%" />
        </motion.div>
        <div className="roof-dial__louvres">
          {louvreSlats.map((slat) => (
            <motion.span
              animate={{
                rotateX: slatRotation,
                opacity: 0.55 + position / 220,
              }}
              key={slat}
              transition={{ duration: 0.35, ease: "easeOut" }}
            />
          ))}
        </div>
        <strong className="roof-dial__label">
          {moving ? (direction === "opening" ? "Opening" : "Closing") : "Roof"}
        </strong>
        <p>Drag to Position</p>
      </div>
    </div>
  );
}
