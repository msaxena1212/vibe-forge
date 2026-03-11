import React, { useEffect, useState } from "react";
import { User, Mail, Shield } from "lucide-react";
import {GetUserDetails} from "../services/LoginService";
import Sidebar from "./components/Sidebar";
import { Header } from "./components/Header";

export default function Account() {
  const [user, setUser] = useState({
    name: "",
    email: "",
    role: "",
  });

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const res = await GetUserDetails();
        console.log(res.data,"user data")
        setUser(res.data);
      } catch (err) {
        console.error("Failed to load user details", err);
      }
    };

    fetchUser();
  }, []);

  return (
    <div className="max-w-3xl mx-auto p-6" >
        <Sidebar />
      <h1 className="text-2xl font-semibold mb-6">Account Details</h1>

      <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-6">
        {/* Profile */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-1">
            <p className="flex items-center gap-2 text-sm font-medium text-gray-600">
              <User size={16} /> Full Name
            </p>
            <p className="text-gray-800">{user.first_name} {user.last_name}</p>
          </div>

          <div className="space-y-1">
            <p className="flex items-center gap-2 text-sm font-medium text-gray-600">
              <Mail size={16} /> Email
            </p>
            <p className="text-gray-800">{user.email}</p>
          </div>
        </div>

        {/* Security */}
        <div className="flex items-start gap-3 rounded-xl bg-gray-50 p-4">
          <Shield size={18} className="mt-1 text-gray-600" />
          <div className="text-sm">
            <p className="font-medium">Role & Permissions</p>
            <p className="text-gray-500">{user.role || "Standard User"}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
