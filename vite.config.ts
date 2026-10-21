import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const environment = loadEnv(mode, process.cwd(), "VITE_");
  const pin = process.env.VITE_INSTALLER_ACCESS_PIN ?? environment.VITE_INSTALLER_ACCESS_PIN;
  if (command === "build" && !/^\d{6}$/.test(pin ?? "")) {
    throw new Error("Build stopped: configure a six-digit VITE_INSTALLER_ACCESS_PIN. No installer APK should be distributed without it.");
  }
  return ({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    watch: {
      ignored: ["**/outputs/**", "**/android/**", "**/ios/**", "**/firmware/**"],
    },
  },
});
});
