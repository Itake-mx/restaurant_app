import { Navigate, Outlet } from "react-router-dom";
import { useAppStore } from "../store/app.store";

// Nested below the existing SUPER_ADMIN guard. Not a restaurant feature.
export default function SystemScopeGuard() {
  const restaurant = useAppStore((state) => state.activeRestaurant);
  return restaurant ? <Navigate to="/dashboard/orders" replace /> : <Outlet />;
}
