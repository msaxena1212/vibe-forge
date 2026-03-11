import React, { useEffect, useState } from "react";
import { UserDetails } from "../../services/LoginService";
import { X, Eye } from "lucide-react";
import { toast } from "react-toastify";
import AdminSidebar from "../Admin/adminSidebar";
import { AdminHeader } from "../Admin/adminHeader";

export default function UsersList() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState(null);

  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const USERS_PER_PAGE = 8;

  const fetchUsers = async () => {
    try {
      const res = await UserDetails();
      setUsers(res.data.users || []);
    } catch {
      toast.error("Failed to load users");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  /* Search */
  const filteredUsers = users.filter((user) => {
    const q = search.toLowerCase();
    return (
      user.first_name?.toLowerCase().includes(q) ||
      user.last_name?.toLowerCase().includes(q) ||
      user.email?.toLowerCase().includes(q) ||
      user.username?.toLowerCase().includes(q)
    );
  });

  /* Pagination */
  const totalPages = Math.ceil(filteredUsers.length / USERS_PER_PAGE);

  const paginatedUsers = filteredUsers.slice(
    (currentPage - 1) * USERS_PER_PAGE,
    currentPage * USERS_PER_PAGE
  );

  return (
    <div className="min-h-screen flex bg-slate-950">
      <AdminSidebar />

      <div className="flex-1 ml-64 flex flex-col">
        <AdminHeader />

        <main className="p-6 max-w-7xl mx-auto w-full">
          {/* Header with Search */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
            <h1 className="text-3xl font-bold text-white">Users List</h1>

            <input
              type="text"
              placeholder="Search by name, email, username..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
             className="bg-slate-800 border border-slate-700 text-white
                placeholder-slate-400
                px-4 py-2 rounded-lg w-full sm:w-80
                focus:outline-none focus:ring-2 focus:ring-purple-600"
            />
          </div>

          {/* Table */}
          {loading ? (
            <p className="text-gray-400">Loading...</p>
          ) : (
            <>
              <table className="w-full bg-slate-900 rounded-xl overflow-hidden">
                <thead className="bg-slate-800 text-slate-300 text-sm">
                  <tr>
                    <th className="p-4 text-left">Name</th>
                    <th className="p-4 text-left">Email</th>
                    <th className="p-4 text-left">Last Login</th>
                    <th className="p-4 text-left">CreatedAt</th>
                    <th className="p-4 text-left">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedUsers.length > 0 ? (
                    paginatedUsers.map((user) => (
                      <tr
                        key={user.id}
                        className="border-t border-slate-800 hover:bg-slate-800/40"
                      >
                        <td className="p-4 text-slate-300">
                          {user.first_name} {user.last_name}
                        </td>
                        <td className="p-4 text-slate-400">{user.email}</td>
                        <td className="p-4 text-slate-400">{formatDate(user.last_login)}</td>
                        <td className="p-4 text-slate-400">{formatDate(user.date_joined)}</td>
                        <td className="p-4">
                          <button
                            onClick={() => setSelectedUser(user)}
                            className="px-4 py-2 bg-purple-600 hover:bg-purple-700 
                                       rounded-lg text-white text-sm 
                                       flex items-center gap-2"
                          >
                            <Eye size={16} />
                            View
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan="4"
                        className="p-6 text-center text-gray-400"
                      >
                        No users found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex justify-center items-center gap-2 mt-6">
                  <button
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((p) => p - 1)}
                    className="px-3 py-1 rounded bg-slate-800 text-white disabled:opacity-40"
                  >
                    Prev
                  </button>

                  {[...Array(totalPages)].map((_, i) => (
                    <button
                      key={i}
                      onClick={() => setCurrentPage(i + 1)}
                      className={`px-3 py-1 rounded ${
                        currentPage === i + 1
                          ? "bg-purple-600 text-white"
                          : "bg-slate-800 text-gray-300"
                      }`}
                    >
                      {i + 1}
                    </button>
                  ))}

                  <button
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage((p) => p + 1)}
                    className="px-3 py-1 rounded bg-slate-800 text-white disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* MODAL */}
      {selectedUser && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-slate-900 w-full max-w-lg rounded-xl shadow-xl">
            <div className="p-4 border-b border-slate-700 flex justify-between items-center">
              <h2 className="text-lg text-white">User Details</h2>
              <button onClick={() => setSelectedUser(null)}>
                <X className="text-gray-400" />
              </button>
            </div>

            <div className="p-6 space-y-3 text-sm">
              <Detail label="Name" value={`${selectedUser.first_name} ${selectedUser.last_name}`} />
              <Detail label="Email" value={selectedUser.email} />
              <Detail label="Role" value={selectedUser.role || "User"} />
              <Detail label="Joined On" value={formatDate(selectedUser.date_joined)} />
              <Detail label="Last Login" value={formatDate(selectedUser.last_login)} />
              <Detail label="Tokens Used Today" value={selectedUser.token_used_today} />
              <Detail label="Tokens Used This Week" value={selectedUser.tokens_used_this_week} />
              <Detail label="Tokens Used This Month" value={selectedUser.tokens_used_this_month} />
              <Detail label="Total Projects" value={selectedUser.total_projects} />
              <Detail label="Subscription Plan" value={selectedUser.subscription_plan} />
              <Detail label="Current Credits" value={selectedUser.current_credits} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* Helpers*/

const Detail = ({ label, value }) => (
  <div className="flex justify-between border-b border-slate-800 pb-2">
    <span className="text-gray-400">{label}</span>
    <span className="text-white">
      {value !== null && value !== undefined ? value : "-"}
    </span>
  </div>
);

const formatDate = (iso) => {
  if (!iso) return "-";
  return new Date(iso).toLocaleString();
};
