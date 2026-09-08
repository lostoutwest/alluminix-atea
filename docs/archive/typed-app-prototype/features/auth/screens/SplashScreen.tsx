import { useEffect } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import AuthLayout from "../AuthLayout";
import { useAuth } from "../context/useAuth";
import Logo from "@/shared/components/Logo";
import LoadingSpinner from "@/shared/components/LoadingSpinner";
import PageTransition from "@/shared/components/PageTransition";

export default function SplashScreen() {
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      navigate(user ? "/dashboard" : "/login");
    }, 2200);

    return () => window.clearTimeout(timer);
  }, [navigate, user]);

  return (
    <AuthLayout>
      <PageTransition>
        <div
          style={{
            width: 340,
            textAlign: "center",
          }}
        >
          <motion.div
            animate={{ scale: 1, opacity: 1 }}
            initial={{ scale: 0.7, opacity: 0 }}
            transition={{
              duration: 0.8,
            }}
          >
            <Logo size={96} />
          </motion.div>

          <motion.h1
            animate={{ opacity: 1, y: 0 }}
            initial={{ opacity: 0, y: 12 }}
            style={{
              marginTop: 28,
              color: "white",
            }}
            transition={{ delay: 0.4 }}
          >
            ATEA
          </motion.h1>

          <motion.p
            animate={{ opacity: 1 }}
            initial={{ opacity: 0 }}
            style={{
              color: "#8aacbf",
              marginTop: 8,
              marginBottom: 36,
            }}
            transition={{ delay: 0.7 }}
          >
            Outdoor Automation
          </motion.p>

          <LoadingSpinner />
        </div>
      </PageTransition>
    </AuthLayout>
  );
}
