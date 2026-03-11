import React, { useEffect, useState } from "react";
import { AlertCircle,HelpCircle,Ticket,Send,CheckCircle,Clock,RefreshCw,X,MessageSquare,
  ChevronLeft,ChevronRight,Plus} from "lucide-react";
import { Header } from "../pages/components/Header";
import { toast } from "react-toastify";
import { queryTicket, getQueryTicket, UserConversation, GetUserFAQ } from "../services/LoginService";

export default function HelpPage() {
  const [activeTab, setActiveTab] = useState("faq");
  const [tickets, setTickets] = useState([]);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [replyMessage, setReplyMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [view, setView] = useState("list");
  const [userFAQ, setUserFAQ] = useState();
const [isReopened, setIsReopened] = useState(false);

  /* Pagination */
  const [currentPage, setCurrentPage] = useState(1);
  const ticketsPerPage = 4;
  const indexOfLastTicket = currentPage * ticketsPerPage;
  const indexOfFirstTicket = indexOfLastTicket - ticketsPerPage;
  const currentTickets = tickets.slice(indexOfFirstTicket, indexOfLastTicket);
  const totalPages = Math.ceil(tickets.length / ticketsPerPage);

useEffect(() => {
  if (activeTab === "tickets") {
    setCurrentPage(1);
    setView("list");
    setSelectedTicket(null);
    fetchTickets();
  }

  if (activeTab === "faq") {
    fetchUserFAQ();
  }
}, [activeTab]);


const fetchTickets = async () => {
  try {
    const res = await getQueryTicket();
    const fetchedTickets = res.data || [];
    const sortedTickets = [...fetchedTickets].sort(
      (a, b) => new Date(b.updated_at) - new Date(a.updated_at)
    );
    setTickets(sortedTickets);
    return sortedTickets;
  } catch (error) {
    console.error("Get Tickets Error:", error);
    return [];
  }
};

const fetchUserFAQ = async () => {
  try {
    const res = await GetUserFAQ();
    const fetchedUserFAQ = res.data || [];

    // only active + ordered
    const filtered = fetchedUserFAQ
      .filter((faq) => faq.is_active)
      .sort((a, b) => a.order - b.order);

    setUserFAQ(filtered);
  } catch (error) {
    console.error("Get User FAQ Error:", error);
    toast.error("Failed to load FAQs");
  }
};

  const handleCreateTicket = async () => {
  if (!subject.trim() || !message.trim()) return;

  try {
    setLoading(true);

    await queryTicket({ subject, message });

    setSubject("");
    setMessage("");

    toast.success("Ticket created successfully!", {
      position: "top-right",
      autoClose: 3000,
    });

    await fetchTickets();
    setView("list");
  } catch (error) {
    console.error("Create Ticket Error:", error);

    toast.error("Failed to create ticket. Please try again.", {
      position: "top-right",
      autoClose: 3000,
    });
  } finally {
    setLoading(false);
  }
};

const handleReply = async (ticketId) => {
  if (!replyMessage.trim()) return;
  try {
    setLoading(true);
    await UserConversation(ticketId, {
      message: replyMessage,
    });
    setReplyMessage("");
    const updatedTickets = await fetchTickets();
    const updatedTicket = updatedTickets.find(
      (t) => t.id === ticketId
    );
    if (updatedTicket) {
      setSelectedTicket(updatedTicket); 
    }
  } catch (error) {
    console.error("Reply Error:", error);
  } finally {
    setLoading(false);
  }
};

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case "resolved":
        return "text-green-400 bg-green-400/10 border-green-400/20";
      case "pending":
        return "text-yellow-400 bg-yellow-400/10 border-yellow-400/20";
      case "re-open":
      case "reopen":
        return "text-orange-400 bg-orange-400/10 border-orange-400/20";
      case "open":
        return "text-blue-400 bg-blue-400/10 border-blue-400/20";
      default:
        return "text-gray-400 bg-gray-400/10 border-gray-400/20";
    }
  };

  const getStatusIcon = (status) => {
    switch (status?.toLowerCase()) {
      case "resolved":
        return <CheckCircle className="w-4 h-4" />;
      case "pending":
        return <Clock className="w-4 h-4" />;
      case "re-open":
      case "reopen":
        return <RefreshCw className="w-4 h-4" />;
      case "open":
        return <AlertCircle className="w-4 h-4" />;
      default:
        return <AlertCircle className="w-4 h-4" />;
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };


  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 text-white">
      <Header />

    <div className="max-w-4xl mx-auto px-4 py-2">

        {/* Success Message */}
        {showSuccess && (
          <div className="mb-6 p-4 rounded-xl bg-green-500/10 border border-green-500/20 flex items-center gap-3">
            <CheckCircle className="w-5 h-5 text-green-400" />
            <p className="text-green-400 text-sm font-medium">
              {successMessage}
            </p>
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-4 mb-8 bg-white/5 p-1.5 rounded-xl border border-white/10">
          <button
            onClick={() => setActiveTab("faq")}
            className={`flex-1 px-6 py-3 rounded-lg flex items-center justify-center gap-2 text-sm font-medium transition-all ${
              activeTab === "faq"
                ? "bg-gradient-to-r from-purple-600 to-pink-600 shadow-lg"
                : "text-gray-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <HelpCircle className="w-4 h-4" />
            FAQs
          </button>

          <button
            onClick={() => setActiveTab("tickets")}
            className={`flex-1 px-6 py-3 rounded-lg flex items-center justify-center gap-2 text-sm font-medium transition-all ${
              activeTab === "tickets"
                ? "bg-gradient-to-r from-purple-600 to-pink-600 shadow-lg"
                : "text-gray-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <Ticket className="w-4 h-4" />
            Support Tickets
            {tickets.length > 0 && (
              <span className="px-2 py-0.5 text-xs bg-white/20 rounded-full">
                {tickets.length}
              </span>
            )}
          </button>
        </div>

        {/* FAQ SECTION */}
        {activeTab === "faq" && (
          <div className="space-y-4">
            {!userFAQ || userFAQ.length === 0 ? (
              <div className="text-center py-12 text-gray-400">
                <HelpCircle className="w-14 h-14 mx-auto mb-4 opacity-50" />
                <p>No FAQs available at the moment</p>
              </div>
            ) : (
              userFAQ.map((faq) => (
                <div
                  key={faq.id}
                  className="p-6 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-all"
                >
                  <h3 className="font-semibold text-lg mb-3 flex items-center gap-2">
                    <HelpCircle className="w-5 h-5 text-purple-400" />
                    {faq.question}
                  </h3>

                  <p className="text-gray-300 leading-relaxed">
                    {faq.answer}
                  </p>
                </div>
              ))
            )}
          </div>
        )}

        {/* TICKETS SECTION - WITH SIDEBAR */}
        {activeTab === "tickets" && (
          <div className="grid lg:grid-cols-3 gap-6">
            {/* SIDEBAR - Ticket List (Always Visible) */}
            <div className="lg:col-span-1">
              <div className="bg-white/5 p-6 rounded-xl border border-white/10 sticky top-6 h-[700px] flex flex-col">
                <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
                  <Ticket className="w-5 h-5 text-purple-400" />
                  Your Tickets
                </h2>

                {/* Create New Ticket Button */}
                <button
                  onClick={() => setView("create")}
                  className="w-full mb-4 py-3 rounded-lg bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 transition-all font-medium flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  Create New Ticket
                </button>

                {/* Ticket List - Show 3 tickets */}
                <div className="flex-1 space-y-3 mb-4 overflow-y-auto">
                  {currentTickets.length === 0 ? (
                    <div className="text-center py-8 text-gray-400">
                      <Ticket className="w-12 h-12 mx-auto mb-3 opacity-50" />
                      <p className="text-sm">No tickets yet</p>
                    </div>
                  ) : (
                    currentTickets.map((ticket) => (
                      <button
                        key={ticket.id}
                        onClick={() => {
                          setSelectedTicket(ticket);
                          setView("conversation");
                        }}
                        className={`w-full text-left p-4 rounded-lg border transition-all ${
                          selectedTicket?.id === ticket.id
                            ? "bg-white/10 border-purple-400/50"
                            : "bg-white/5 border-white/10 hover:bg-white/10"
                        }`}
                      >
                        <div className="flex justify-between items-start mb-2">
                          <span className="text-xs font-mono text-gray-400">
                            {ticket.id}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-medium border flex items-center gap-1 ${getStatusColor(
                              ticket.status
                            )}`}
                          >
                            {getStatusIcon(ticket.status)}
                            {ticket.status}
                          </span>
                        </div>
                        <h3 className="font-semibold text-sm mb-1 line-clamp-1">
                          {ticket.subject}
                        </h3>
                        <p className="text-xs text-gray-400">
                          {formatDate(ticket.updated_at)}
                        </p>
                      </button>
                    ))
                  )}
                </div>

                {/* Pagination - Next/Previous Buttons */}
                {tickets.length > ticketsPerPage && (
                  <div className="flex items-center justify-between pt-4 border-t border-white/10">
                    <button
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage((p) => p - 1)}
                      className="px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed text-sm flex items-center gap-1 transition-all"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      Previous
                    </button>
                    <span className="text-xs text-gray-400">
                      {currentPage} / {totalPages}
                    </span>
                    <button
                      disabled={currentPage === totalPages}
                      onClick={() => setCurrentPage((p) => p + 1)}
                      className="px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed text-sm flex items-center gap-1 transition-all"
                    >
                      Next
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* MAIN CONTENT AREA */}
            <div className="lg:col-span-2">
              {/* DEFAULT VIEW - Select a ticket message */}
              {view === "list" && (
                <div className="bg-white/5 p-6 rounded-xl border border-white/10 h-full flex items-center justify-center">
                  <div className="text-center text-gray-400">
                    <MessageSquare className="w-16 h-16 mx-auto mb-4 opacity-50" />
                    <p className="text-lg mb-2">Select a ticket to view conversation</p>
                    <p className="text-sm">or create a new support ticket</p>
                  </div>
                </div>
              )}

              {/* CREATE TICKET VIEW */}
              {view === "create" && (
                <div className="bg-white/5 p-6 rounded-xl border border-white/10 h-full flex flex-col">
                  <div className="flex justify-between items-center mb-6">
                    <h2 className="text-xl font-semibold flex items-center gap-2">
                      <MessageSquare className="w-5 h-5 text-purple-400" />
                      Create New Ticket
                    </h2>
                    <button
                      onClick={() => {
                        setView("list");
                        setSubject("");
                        setMessage("");
                      }}
                      className="p-2 hover:bg-white/10 rounded-lg transition-all"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="flex-1 space-y-4">
                    <div>
                      <label className="block text-sm font-medium mb-2 text-gray-300">
                        Subject
                      </label>
                      <input
                        className="w-full px-4 py-3 rounded-lg bg-white/10 border border-white/10 focus:border-purple-400/50 focus:outline-none transition-all"
                        placeholder="Brief description of your issue"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                      />
                    </div>

                    <div className="flex-1">
                      <label className="block text-sm font-medium mb-2 text-gray-300">
                        Message
                      </label>
                      <textarea
                        rows="15"
                        className="w-full px-4 py-3 rounded-lg bg-white/10 border border-white/10 focus:border-purple-400/50 focus:outline-none transition-all resize-none"
                        placeholder="Describe your issue in detail..."
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                      />
                    </div>
                  </div>

                  <button
                    onClick={handleCreateTicket}
                    disabled={loading || !subject.trim() || !message.trim()}
                    className="w-full py-3 mt-4 rounded-lg bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 transition-all font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        Submitting...
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        Create Ticket
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* CONVERSATION VIEW */}
              {view === "conversation" && selectedTicket && (
                <div className="bg-white/5 p-6 rounded-xl border border-white/10 flex flex-col h-[700px]">
                  {/* Header */}
                  <div className="mb-6 pb-4 border-b border-white/10">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-xs font-mono text-gray-400">
                          {selectedTicket.id}
                        </span>
                        <h2 className="text-xl font-semibold mt-1">
                          {selectedTicket.subject}
                        </h2>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-medium border flex items-center gap-1.5 ${getStatusColor(
                          selectedTicket.status
                        )}`}
                      >
                        {getStatusIcon(selectedTicket.status)}
                        {selectedTicket.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 mt-3 text-xs text-gray-400">
                      <span>Created: {formatDate(selectedTicket.created_at)}</span>
                      {selectedTicket.updated_at && (
                        <span>Updated: {formatDate(selectedTicket.updated_at)}</span>
                      )}
                    </div>
                  </div>

                  {/* Conversation */}
                  <div className="flex-1 overflow-y-auto mb-4 space-y-4">
                    {selectedTicket.messages.map((msg, index) => (
                      <div
                        key={index}
                        className={`flex ${
                          msg.sender_role === "USER" ? "justify-end" : "justify-start"
                        }`}
                      >
                        <div
                          className={`max-w-[80%] p-4 rounded-lg border ${
                            msg.sender_role === "USER"
                              ? "bg-purple-600/20 border-purple-400/30"
                              : "bg-emerald-600/20 border-emerald-400/30"
                          }`}
                        >
                           <p className="text-sm leading-relaxed">{msg.message}</p>
                          <div className="flex items-center gap-2 mb-2">
                            <span
                              className={`text-xs font-semibold ${
                                msg.sender_role === "USER"
                                  ? "text-purple-400"
                                  : "text-emerald-400"
                              }`}
                            >
                            </span>
                            <span className="text-xs text-gray-400">
                              {formatDate(msg.created_at)}
                            </span>
                          </div>

                         
                        </div>
                      </div>
                    ))}

                    {/* Admin Reply */}
                    {selectedTicket.admin_reply && (
                      <div className="flex justify-start">
                        <div className="max-w-[80%] p-4 rounded-lg bg-emerald-600/20 border border-emerald-400/30">
                          <div className="flex items-center gap-2 mb-2">
                            <span className="text-xs font-semibold text-emerald-400">
                              Support Team
                            </span>
                            <span className="text-xs text-gray-400">
                              {formatDate(selectedTicket.updated_at)}
                            </span>
                          </div>
                          <p className="text-sm leading-relaxed">{selectedTicket.admin_reply}</p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Reply Input */}
                 {selectedTicket.status?.toLowerCase() !== "resolved" || isReopened ? (
                    <div className="flex gap-3">
                      <input
                        className="flex-1 px-4 py-3 rounded-lg bg-white/10 border border-white/10 focus:border-purple-400/50 focus:outline-none transition-all"
                        placeholder="Type your reply..."
                        value={replyMessage}
                        onChange={(e) => setReplyMessage(e.target.value)}
                        onKeyPress={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            handleReply(selectedTicket.id);
                          }
                        }}
                      />
                      <button
                        onClick={() => handleReply(selectedTicket.id)}
                        disabled={loading || !replyMessage.trim()}
                        className="px-6 py-3 rounded-lg bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 transition-all font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                      >
                        {loading ? (
                          <RefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <Send className="w-4 h-4" />
                            Send
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="text-center py-4 bg-green-500/10 border border-green-500/20 rounded-lg">
                      <CheckCircle className="w-6 h-6 mx-auto mb-2 text-green-400" />
                      <p className="text-sm text-green-400 font-medium">
                        This ticket has been resolved
                      </p>
                      <p  onClick={() => setIsReopened(true)} className="text-xs text-gray-400 mt-1">
                        Click here to reopen the ticket
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}