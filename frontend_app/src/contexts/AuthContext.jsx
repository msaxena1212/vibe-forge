import { createContext, useContext, useEffect, useState } from "react";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // 🔁 Restore session on app load (new tab / refresh)
  useEffect(() => {
    try {
      const storedUser = localStorage.getItem("user");
      const loggedIn = localStorage.getItem("isLoggedIn") === "true";

      if (storedUser && loggedIn) {
        setUser(JSON.parse(storedUser));
        setIsLoggedIn(true);
      }
    } catch {
      localStorage.removeItem("user");
      localStorage.removeItem("isLoggedIn");
    } finally {
      setLoading(false);
    }
  }, []);

  // 🔄 Sync auth across tabs
  useEffect(() => {
    const handleStorageChange = (event) => {
      if (event.key === "isLoggedIn") {
        if (event.newValue === "true") {
          const userData = JSON.parse(localStorage.getItem("user"));
          setUser(userData);
          setIsLoggedIn(true);
        } else {
          setUser(null);
          setIsLoggedIn(false);
        }
      }
    };

    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, []);

  const login = (userData) => {
    if (!userData) return false;

    localStorage.setItem("isLoggedIn", "true");
    localStorage.setItem("user", JSON.stringify(userData));

    setIsLoggedIn(true);
    setUser(userData);
    return true;
  };

  const logout = () => {
    localStorage.removeItem("isLoggedIn");
    localStorage.removeItem("user");

    setIsLoggedIn(false);
    setUser(null);
  };

  if (loading) return null; // or loader

  return (
    <AuthContext.Provider value={{ isLoggedIn, user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
