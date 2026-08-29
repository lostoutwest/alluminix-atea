import { useState } from "react";
import { useNavigate } from "react-router-dom";
import AuthLayout from "../AuthLayout";
import { useAuth } from "../context/useAuth";
import Button from "@/shared/components/Button";
import GlassCard from "@/shared/components/GlassCard";
import PageTransition from "@/shared/components/PageTransition";
import { haptic } from "@/shared/haptics";

const CHECKS = [
  "Roof zones move through their full range",
  "Stop controls respond correctly",
  "Lighting and heater outputs have been tested",
  "Rain and wind safety responses have been verified",
];

export default function InstallerSignoffScreen() {
  const navigate = useNavigate();
  const { user, signOffInstallation, logout } = useAuth();
  const [checked, setChecked] = useState<boolean[]>(CHECKS.map(() => false));

  const complete = checked.every(Boolean);

  return (
    <AuthLayout>
      <PageTransition>
        <GlassCard>
          <div style={{ width: 440, maxWidth: "80vw" }}>
            <p style={{ color: "#5bacea", letterSpacing: "0.12em", fontSize: 12 }}>
              INSTALLER HANDOVER
            </p>
            <h2 style={{ color: "white", marginTop: 12, marginBottom: 8 }}>
              Installation sign-off
            </h2>
            <p style={{ color: "#A7B5C3", lineHeight: 1.6, marginBottom: 26 }}>
              Confirm each commissioning check before handing this Atea system to the homeowner.
            </p>

            <div style={{ display: "grid", gap: 12, marginBottom: 26 }}>
              {CHECKS.map((label, index) => (
                <label
                  key={label}
                  style={{
                    display: "flex",
                    gap: 12,
                    alignItems: "flex-start",
                    color: "#E8F3F7",
                    lineHeight: 1.4,
                    cursor: "pointer",
                  }}
                >
                  <input
                    checked={checked[index]}
                    onChange={(event) =>
                      {
                        void haptic("selection");
                        setChecked((current) =>
                          current.map((value, itemIndex) =>
                            itemIndex === index ? event.target.checked : value,
                          ),
                        );
                      }
                    }
                    type="checkbox"
                  />
                  {label}
                </label>
              ))}
            </div>

            <Button
              disabled={!complete || user?.installerSignedOff}
              onClick={() => {
                void haptic("heavy");
                signOffInstallation();
              }}
              style={{ opacity: complete && !user?.installerSignedOff ? 1 : 0.5 }}
            >
              {user?.installerSignedOff ? "Installation signed off" : "Sign off installation"}
            </Button>

            <button
              onClick={() => navigate("/dashboard")}
              style={{
                marginTop: 16,
                width: "100%",
                background: "none",
                border: 0,
                color: "#5bacea",
                cursor: "pointer",
              }}
              type="button"
            >
              Preview homeowner dashboard
            </button>

            <button
              onClick={logout}
              style={{
                marginTop: 10,
                width: "100%",
                background: "none",
                border: 0,
                color: "#A7B5C3",
                cursor: "pointer",
              }}
              type="button"
            >
              Sign out installer
            </button>
          </div>
        </GlassCard>
      </PageTransition>
    </AuthLayout>
  );
}
