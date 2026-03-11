import React from "react";
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Settings,
  Bell,
  Shield,
  User,
} from "lucide-react";

const allNavigation = [
    {
    name: "General",
    href: "/settings",
   icon: LayoutDashboard
  },
  {
    name: "Notifications",
    href: "/notifications",
    icon: Bell,
  },
  {
    name: "Security",
    href: "/reset-password",
    icon: Shield,
  },
  {
    name: "Account",
    href: "/account",
    icon: User,
  },
];

export default function Sidebar({ role = "admin", loading = false }) {
  const navigation = allNavigation.filter(
    (item) => !item.roles || item.roles.includes(role)
  );

  return (
    <aside className="fixed left-0 top-0 h-screen w-64 bg-gray-900 border-r border-gray-800">
      {/* Header */}
      <div className="flex h-16 items-center px-6 border-b border-gray-800">
        <h1 className="text-xl font-bold text-white">Zyno Genie</h1>
      </div>

      {/* Navigation */}
      <nav className="flex flex-col gap-1 p-4">
        {loading ? (
          <div className="text-center text-gray-400 py-4">Loading...</div>
        ) : (
          navigation.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.name}
                to={item.href}
                end={item.href === "/"}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-purple-600 text-white"
                      : "text-gray-300 hover:bg-gray-800"
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                {item.name}
              </NavLink>
            );
          })
        )}
      </nav>
    </aside>
  );
}
