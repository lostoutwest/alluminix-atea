import { useState } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import AuthLayout from "../AuthLayout";
import { useAuth } from "../context/useAuth";
import Button from "@/shared/components/Button";
import GlassCard from "@/shared/components/GlassCard";
import Logo from "@/shared/components/Logo";
import PageTransition from "@/shared/components/PageTransition";
import TextField from "@/shared/components/TextField";
import { haptic } from "@/shared/haptics";

export default function LoginScreen() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [mode, setMode] = useState<"homeowner" | "installer">("homeowner");
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [remember, setRemember] = useState(true);

  return (
    <AuthLayout>
      <PageTransition>
        <GlassCard>
          <div
            style={{
              width: 360,
            }}
          >
            <div
              style={{
                display: "grid",
                placeItems: "center",
              }}
            >
              <Logo />

              <div style={{ display: "flex", gap: 8, marginBottom: 18 }}>
                {(["homeowner", "installer"] as const).map((option) => (
                  <button
                    key={option}
                    onClick={() => setMode(option)}
                    style={{
                      flex: 1,
                      border: `1px solid ${mode === option ? "#5bacea" : "#355066"}`,
                      borderRadius: 12,
                      padding: "10px 8px",
                      color: mode === option ? "#041017" : "#A7B5C3",
                      background: mode === option ? "#5bacea" : "transparent",
                      cursor: "pointer",
                      textTransform: "capitalize",
                    }}
                    type="button"
                  >
                    {option === "homeowner" ? "My Home" : "Installer"}
                  </button>
                ))}
              </div>

              <h2
                style={{
                  color: "white",
                  marginTop: 18,
                }}
              >
                Welcome
              </h2>

              <p
                style={{
                  color: "#A7B5C3",
                  marginTop: 6,
                  marginBottom: 30,
                }}
              >
                Sign in to continue
              </p>
            </div>

            <motion.div
              animate={{ opacity: 1, y: 0 }}
              initial={{ opacity: 0, y: 18 }}
              transition={{ delay: 0.3 }}
            >
              {mode === "homeowner" ? (
                <>
                  <TextField
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="Email"
                    type="email"
                    value={email}
                  />

                  <div style={{ height: 16 }} />

                  <TextField placeholder="Password" type="password" />
                </>
              ) : (
                <TextField
                  onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="Installer PIN"
                  type="password"
                  value={pin}
                />
              )}

              <label
                style={{
                  display: "flex",
                  gap: 8,
                  marginTop: 16,
                  marginBottom: 24,
                  color: "#A7B5C3",
                  alignItems: "center",
                }}
              >
                {mode === "homeowner" && (
                  <>
                    <input
                      checked={remember}
                      onChange={(event) => setRemember(event.target.checked)}
                      type="checkbox"
                    />
                    Remember me
                  </>
                )}
              </label>

              <Button
                disabled={mode === "installer" && pin.length < 4}
                onClick={() => {
                  void haptic("light");
                  if (mode === "installer") {
                    login("installer@atea.app", remember, "installer");
                    navigate("/installer/signoff");
                    return;
                  }

                  login(email || "demo@atea.app", remember, "homeowner");
                  navigate("/dashboard");
                }}
              >
                {mode === "installer" ? "Open installer workspace" : "Continue"}
              </Button>
            </motion.div>
          </div>
        </GlassCard>
      </PageTransition>
    </AuthLayout>
  );
}
