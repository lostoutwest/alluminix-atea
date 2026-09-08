import { createBrowserRouter } from "react-router-dom";
import AutomationScreen from "@/features/automation/screens/AutomationScreen";
import { InstallerSignoffScreen, LoginScreen, SplashScreen } from "@/features/auth";
import ProtectedRoute from "@/features/auth/components/ProtectedRoute";
import DashboardScreen from "@/features/dashboard/screens/DashboardScreen";
import RoofScreen from "@/features/roof/screens/RoofScreen";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <SplashScreen />,
  },
  {
    path: "/login",
    element: <LoginScreen />,
  },
  {
    path: "/dashboard",
    element: (
      <ProtectedRoute>
        <DashboardScreen />
      </ProtectedRoute>
    ),
  },
  {
    path: "/roof",
    element: (
      <ProtectedRoute>
        <RoofScreen />
      </ProtectedRoute>
    ),
  },
  {
    path: "/automation",
    element: (
      <ProtectedRoute>
        <AutomationScreen />
      </ProtectedRoute>
    ),
  },
  {
    path: "/installer/signoff",
    element: (
      <ProtectedRoute role="installer">
        <InstallerSignoffScreen />
      </ProtectedRoute>
    ),
  },
]);
