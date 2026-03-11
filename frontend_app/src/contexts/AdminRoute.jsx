import React from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "./AuthContext";

export default function AdminRoute({ children }) {
  const { isLoggedIn, user } = useAuth();

  // Not logged in
  if (!isLoggedIn || !user) {
    return <Navigate to="/login" replace />;
  }

  // Logged in but not admin
  if (!user.is_staff) {
    return <Navigate to="/dashboard" replace />;
  }

  // Admin allowed
  return children;
}
