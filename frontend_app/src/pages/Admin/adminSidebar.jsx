import React from "react";
import { NavLink } from "react-router-dom";
import { MagicWandIcon } from "../components/Icons";
import {
 LayoutDashboard,
  Users,
  MessageCircleQuestion,
  CreditCard,
  ListChecks,
  HelpCircle,
  ShieldCheck,
} from "lucide-react";

const allNavigation = [
 {
    name: "Dashboard",
    href: "/admin/dashboard",
    icon: LayoutDashboard,
  },
  {
    name: "Users",
    href: "/admin/users",
    icon: Users,
  },
  {
    name: "User Query",
    href: "/admin/user-issues",
    icon: MessageCircleQuestion,
  },
  {
    name: "Plans",
    href: "/admin/plans",
    icon: CreditCard,
  },
  {
    name: "Plans Features",
    href: "/admin/plan-features",
    icon: ListChecks,
  },
  {
    name: "FAQ",
    href: "/admin/faq",
    icon: HelpCircle,
  },
  {
    name: "Privacy Policy",
    href: "/admin/privacy-policy",
    icon: ShieldCheck,
  },
  {
    name: "Term & Condition",
    href: "/admin/terms",
    icon: ShieldCheck,
  },
  {
    name: "Platform Rule",
    href: "/admin/rules",
    icon: ShieldCheck,
  },
    {
    name: "User Plans", 
    href: "/admin/userPlan",
    icon: CreditCard,
  },
];

export default function AdminSidebar({ role = "admin", loading = false }) {
  const navigation = allNavigation.filter(
    (item) => !item.roles || item.roles.includes(role)
  );

  return (
    <aside className="fixed left-0 top-0 h-screen w-64 bg-gray-900 ">
      <div className="flex h-16 items-center px-6  border-gray-800">
          {/* LEFT SIDE – LOGO */}
        <div className="flex items-center gap-3">
          <div className="relative">
            <MagicWandIcon className="text-white relative z-10" />
          </div>
        </div>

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
