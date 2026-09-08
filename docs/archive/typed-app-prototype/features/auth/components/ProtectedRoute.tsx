import type { ReactElement } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";

export default function ProtectedRoute({
  children,
  role,
}: {
  children: ReactElement;
  role?: "homeowner" | "installer";
}) {
  const { user } = useAuth();

  if (!user) {
    return <Navigate replace to="/login" />;
  }

  if (role && user.role !== role) {
    return <Navigate replace to={user.role === "installer" ? "/installer/signoff" : "/dashboard"} />;
  }

  return children;
}
