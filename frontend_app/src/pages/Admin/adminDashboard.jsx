import React, {useState, useEffect} from "react";
import {AdminHeader} from "../Admin/adminHeader";
import AdminSidebar from "../Admin/adminSidebar";
import { Users, Ticket, Activity } from "lucide-react";
import { UserDetails } from "../../services/LoginService";
import { useNavigate } from "react-router-dom";
export default function AdminDashboard() {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [user, setUser] = useState(null);
    const [recentUsers, setRecentUsers] = useState([]);

    useEffect(() => {
        fetchUser();
    }, []);

    const fetchUser = async () => {
        try {
        const res = await UserDetails();
        setUser(res.data);
        setRecentUsers(res.data.users || []);
        } catch (error) {
        console.error("User API error:", error);
        } finally {
        setLoading(false);
        }
    };

    const recentThreeUsers = [...recentUsers]
    .sort(
        (a, b) => new Date(b.date_joined) - new Date(a.date_joined)
    )
    .slice(0, 3);

  const stats = [
    {
      title: "Total Users",
      value: user?.total_users ?? "0",
      icon: Users,
      color: "text-purple-400",
      path: "/admin/users",
    },
    {
      title: "Active Users",
      value: user?.total_users ?? "0",
      icon: Users,
      color: "text-pink-400",
      path: "/admin/users",
    },
    {
      title: "Pending Tickets",
      value: user?.total_issues ?? "0",
      icon: Ticket,
      color: "text-emerald-400",
    },
    {
      title: "Solved Tickets",
      value: user?.solved_tickets ?? "0",
      icon: Ticket,
      color: "text-blue-400",
    },
  ];
  
  return (
      <div className="min-h-screen flex bg-slate-950 text-white ">
     
      <AdminSidebar />

      {/* Main Section */}
   <div className="flex-1 flex flex-col ml-64 bg-slate-950">
        {/* Header */}
        <AdminHeader />

        {/* Content */}
       
        <main className="p-6 pt-10 space-y-8 max-w-7xl w-full mx-auto">
          {/* Page Title */}
          <div>
            <h1 className="text-2xl font-bold">Dashboard</h1>
            <p className="text-gray-400 text-sm">
              Welcome to Zyno Genie Admin Panel
            </p>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
            {stats.map((stat, index) => (
              <div
                key={index}
                onClick={() => stat.path && navigate(stat.path)}
                className={`bg-white/5 border border-white/10 rounded-2xl p-6 
                  flex items-center justify-between transition
                  ${stat.path ? "cursor-pointer hover:bg-white/10" : ""}
                `}
              >
                <div>
                  <p className="text-sm text-gray-400">{stat.title}</p>
                  <h2 className="text-2xl font-semibold mt-1">{stat.value}</h2>
                </div>
                <stat.icon className={`w-9 h-9 ${stat.color}`} />
              </div>
            ))}
          </div>


          {/* Content Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Recent Users */}
            <div className="xl:col-span-2 bg-white/5 border border-white/10 rounded-2xl p-6">
              <h3 className="text-lg font-semibold mb-4">Recent Users</h3>
             <div className="space-y-3">
                {recentThreeUsers.length > 0 ? (
                    recentThreeUsers.map((u, i) => (
                    <div
                        key={i}
                        className="flex items-center justify-between bg-white/5 p-4 rounded-lg"
                    >
                        <div>
                        <p className="font-medium">{u.email}</p>
                        <p className="text-xs text-gray-400">
                            Joined on {new Date(u.date_joined).toLocaleDateString()}
                        </p>
                        </div>
                    </div>
                    ))
                ) : (
                    <p className="text-sm text-gray-400">No recent users</p>
                )}
                </div>
                </div>

            {/* Latest Tickets */}
            <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
              <h3 className="text-lg font-semibold mb-4">Latest Tickets</h3>
              <div className="space-y-3">
                {["Login issue", "Billing query", "Feature request"].map(
                  (ticket, i) => (
                    <div
                      key={i}
                      className="p-4 rounded-lg bg-white/5"
                    >
                      <p className="font-medium">{ticket}</p>
                      <span className="text-xs text-yellow-400">Pending</span>
                    </div>
                  )
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
