
import React, { useEffect, useState } from "react";
import {
  CreditCard,
  CheckCircle,
  Clock,
  XCircle,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";

import { Header } from "../components/Header";
import { getAllUserPurchase } from "../../services/LoginService";
import { toast } from "react-toastify";
import AdminSidebar from "../Admin/adminSidebar";

export default function UserPlan() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const perPage = 5;

  useEffect(() => {
    fetchPayments();
  }, []);

  const fetchPayments = async () => {
    try {
      setLoading(true);
      const res = await getAllUserPurchase();

      const sorted = (res?.data || []).sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at)
      );

      setPayments(sorted);
    } catch (error) {
      console.error("Payment Fetch Error:", error);
      toast.error("Failed to load user plans");
    } finally {
      setLoading(false);
    }
  };

  /* ---------- FILTER ---------- */

  const filteredPayments = payments.filter((payment) =>
    `${payment.username || ""} ${payment.user || ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  /* ---------- PAGINATION ---------- */

  const indexOfLast = currentPage * perPage;
  const indexOfFirst = indexOfLast - perPage;

  const currentPayments = filteredPayments.slice(
    indexOfFirst,
    indexOfLast
  );

  const totalPages = Math.ceil(filteredPayments.length / perPage);

  /* ---------- HELPERS ---------- */

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case "success":
        return "text-green-400 bg-green-400/10 border-green-400/20";
      case "created":
        return "text-yellow-400 bg-yellow-400/10 border-yellow-400/20";
      case "failed":
        return "text-red-400 bg-red-400/10 border-red-400/20";
      default:
        return "text-gray-400 bg-gray-400/10 border-gray-400/20";
    }
  };

  const getStatusIcon = (status) => {
    switch (status?.toLowerCase()) {
      case "success":
        return <CheckCircle className="w-4 h-4" />;
      case "created":
        return <Clock className="w-4 h-4" />;
      case "failed":
        return <XCircle className="w-4 h-4" />;
      default:
        return <RefreshCw className="w-4 h-4" />;
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return "";
    return new Date(dateString).toLocaleString();
  };

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 text-white">
      
      <AdminSidebar />

      <div className="flex-1 ml-64">
        <Header />

        <div className="p-6">
          {/* Title */}
          <h1 className="text-2xl font-bold mb-6 flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-purple-400" />
            User Plan Purchases
          </h1>

          {/* Search */}
          <div className="mb-6 relative w-full md:w-96">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search by username or email..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-10 pr-4 py-2 rounded-lg bg-white/5 border border-white/10 
                         focus:outline-none focus:ring-2 focus:ring-purple-500 text-sm"
            />
          </div>

          {/* Loading */}
          {loading ? (
            <div className="text-center py-20">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto text-purple-400" />
            </div>
          ) : currentPayments.length === 0 ? (
            <div className="text-center py-20 text-gray-400">
              No purchases found
            </div>
          ) : (
            <div className="space-y-4">
              {currentPayments.map((payment) => (
                <div
                  key={payment.id}
                  className="bg-white/5 border border-white/10 rounded-xl p-6 hover:bg-white/10 transition-all"
                >
                  {/* Header */}
                  <div className="flex justify-between items-start mb-4">
                    <div>

                      {/* Username + Email SAME LINE */}
                      <div className="flex items-center gap-3 flex-wrap">
                        <h2 className="text-lg font-semibold">
                          {payment.username || payment.user || "Unknown User"}
                        </h2>
                        
                        <span className="text-lg font-semibold">
                          {payment.user}
                        </span>
                      </div>

                      {/* Plan Below */}
                      <p className="text-sm text-purple-300 mt-1">
                        {payment.plan?.name || "N/A"} (
                        {payment.plan?.code || "N/A"})
                      </p>

                    </div>

                    <span
                      className={`px-3 py-1 rounded-full text-xs font-medium border flex items-center gap-1 ${getStatusColor(
                        payment.status
                      )}`}
                    >
                      {getStatusIcon(payment.status)}
                      {payment.status}
                    </span>
                  </div>

                  {/* Details */}
                  <div className="grid md:grid-cols-3 gap-4 text-sm text-gray-300">
                    <div>
                      <p className="text-gray-400">Amount</p>
                      <p className="font-semibold text-white">
                        ₹ {payment.amount_inr}
                      </p>
                    </div>

                    <div>
                      <p className="text-gray-400">Payment Method</p>
                      <p>{payment.payment_method || "—"}</p>
                    </div>

                    <div>
                      <p className="text-gray-400">Credits</p>
                      <p>{payment.plan?.credits || 0}</p>
                    </div>

                    <div>
                      <p className="text-gray-400">Order ID</p>
                      <p className="truncate">
                        {payment.razorpay_order_id || "—"}
                      </p>
                    </div>

                    <div>
                      <p className="text-gray-400">Payment ID</p>
                      <p className="truncate">
                        {payment.razorpay_payment_id || "—"}
                      </p>
                    </div>

                    <div>
                      <p className="text-gray-400">Purchased On</p>
                      <p>{formatDate(payment.created_at)}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {filteredPayments.length > perPage && (
            <div className="flex justify-between items-center mt-6">
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => p - 1)}
                className="px-4 py-2 bg-white/5 rounded-lg disabled:opacity-30 flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                Previous
              </button>

              <span className="text-sm text-gray-400">
                Page {currentPage} / {totalPages}
              </span>

              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => p + 1)}
                className="px-4 py-2 bg-white/5 rounded-lg disabled:opacity-30 flex items-center gap-1"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
