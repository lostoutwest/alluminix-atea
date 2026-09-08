import { useContext } from "react";
import { RoofContext } from "../context/RoofContext";

export default function useRoof() {
  const context = useContext(RoofContext);

  if (!context) {
    throw new Error("useRoof must be used inside RoofProvider");
  }

  return context;
}
