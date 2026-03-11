import { api, api2 } from "./BackendApi";

export const login = (data) => api.post("/login", data);
export const register = (data) => api.post("/signup/", data);

export const VERIFY_EMAIL = (data) => api.post("/verify-email", data);
export const RESEND_OTP = (data) => api.post("/resend-otp", data);

export const GENERATE = (data) => api2.post("/chat", data);

// vibeforge AI project APIs (use api2 - token automatically added via interceptor)
export const AI_LIST_PROJECTS = () => api2.get("/projects").then(res => res.data);

// Get history IDs from vibeforgeapi
export const AI_GET_HISTORY_IDS = () => api.get("/historyget/").then(res => res.data);

// List projects by IDs (POST method)
export const AI_LIST_PROJECTS_BY_IDS = (ids) => api2.post("/projects", { id: ids }).then(res => res.data);

export const AI_DELETE_PROJECT = (projectId) => api2.delete(`/projects/${projectId}`);

export const AI_GET_PROJECT_FILES = (projectId) => 
  api2.get(`/projects/${projectId}/files`).then(res => res.data);

export const AI_GET_PROJECT_MESSAGES = (projectId) => 
  api2.get(`/projects/${projectId}/messages`).then(res => res.data);

// Streaming action endpoint (uses fetch for streaming support)
export const AI_STREAM_ACTION = async (payload) => {
  const token = localStorage.getItem("accessToken");
  const response = await fetch('https://vibeforgeai.vibeforgeretail.com/api/v1/action/', {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}`
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }

  return response.body;
};

export const TOKEN = () => api.get("/token-use");

export const HISTORY_CREATE = (data) =>
  api.post("/historycreate/", data);

export const HISTORY_LIST = () =>
  api.get("/history/");

export const HISTORY_ID = (historyId) =>
  api.get(`/history/${historyId}/`);

export const generate_refferal = (data) => api.post("/generate_code", data);
export const forgotPassword = (data) => api.post("/forgot-password/", data);
export const resetPassword = (data) => api.post("/reset-password/", data);
export const deleteHistory = (historyId) => api.get(`/deletehistory/${historyId}`);


// User Conversation APIs
export const queryTicket = (data) => api.post("/query-ticket/", data);
export const getQueryTicket = () => api.get(`/query-ticket/`);
export const UserConversation = (id, data) => api.post(`/query-ticket/${id}/message/`, data);

// Admin APIs
export const UserDetails = () => api.get("/userdetails/");
export const getAllQueries = () => api.get("/adminquery-ticket/");
export const updateQueryByAdmin = (id, data) => api.post(`/adminquery-ticket/${id}/message/`, data);
export const  CreatePlans = (data) => api.post('/plans/',data);
export const  GetPlans = () => api.get('/plans/');
export const UpdatedPlans = (id, data) => api.put(`/plans/${id}`, data);

export const GetPlanFeatures = () => api.get('/plan-features/');
export const CreatePlanFeatures = (data) => api.post('/plan-features/',data);
export const GetSubcrptions = () => api.get('/planslist/');

export const CreateFAQ = (data) => api.post('faqcreate/',data);
export const GetFAQ = () => api.get('/faqcreate/');
export const UpdateFAQ = (id, data) => api.put(`/faqcreate/${id}`, data);
export const GetUserFAQ = () => api.get('/faqforuser/');
export const GetUserDetails =() => api.get('/userdetailsapi/');

// privacy policy
export const GetPrivacyPolicyPublicView = () => api.get("/privacy-policy/");
export const CreatePrivacyPolicyAdmin = (data) => api.post("/admin/privacy-policy/",data);
export const getprivacyPolicyAdminViewList = () => api.get("/admin/privacy-policy/list/");

// terms and condition
export const createTermsAdmin = (data) => api.post("/admin/terms-and-conditions/", data);
export const getTermsListAdmin = () => api.get("/admin/terms-and-conditions/list/");
export const getTermsAndCondition = () => api.get("/terms-and-conditions/");

// platform rules
export const getPlatformRules = () => api.get("/platform-rules/");
export const CreateAdminPlatformRule = (data) => api.post("/admin/platform-rules/",data);
export const getAdminPlatformRules =() => api.get("/admin/platform-rules/list/");

// Create Razorpay Order
export const createRazorpayOrder = (data) => {
  return api.post("/payments/create-order/", data);
};

// Verify Razorpay Payment
export const verifyRazorpayPayment = (data) => {
  return api.post("/payments/verify/", data);
};

export const  getAllUserPurchase = () => api.get('/payments/payments/');


export const GetCurrentPlanStatus = () => api.get('/payments/user-credit-status/');
export const changePassword = (data) => {
  return api.post("/auth/change-password/", data);
};

// Leads API - Schedule Demo
export const createLead = (data) => api.post("/leads/", data);


// stop generation
export const StopGeneration = (data) => {
  return api2.post("/stop/", data);
};