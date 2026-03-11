import React from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "./AuthContext";

export default function ProtectedRoute({ children }) {
  const { isLoggedIn, user } = useAuth();

  // Not logged in
  if (!isLoggedIn || !user) {
    return <Navigate to="/login" replace />;
  }

  //Admins should not access user routes
  if (user.is_staff) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  return children;
}
