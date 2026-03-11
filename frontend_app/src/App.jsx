import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ToastContainer } from "react-toastify";

import Login from "./pages/Login";
import SignupPage from "./pages/Register";
import OTPverification from "./pages/OTPverification";
import AppPage from "./pages/App";
import Dashboard from "./pages/Dashboard";
import HelpPage from "./pages/Help";
import SettingsPage from "./pages/Settings";
import ForgotPassword from "./pages/ForgotPassword";
import SharePage from "./pages/SharePage";
import Subscriptions from "./pages/Subscriptions";
import Account from "./pages/account";
import GetPrivacyPolicyPublicView from "./pages/privacyPolicy"
import TermAndCondition from "./pages/TermAndCondition"
import SignInPage from "./pages/LoginPage"
import HistoryPage from "./pages/History";
// Admin pages
import AdminDashboard from "./pages/Admin/adminDashboard";
import UsersIssues from "./pages/Admin/UsersIssues";
import Plans from "./pages/Admin/Plans";
import PlanFeatures from "./pages/Admin/PlanFeatures";
import FAQ from "./pages/Admin/faq";
import Users from "./pages/Admin/UsersList";
import PrivacyPolicyAdmin from "./pages/Admin/privacyPolicyAdmin";
import UserPlan from "./pages/Admin/userPlan";

import TermsAdminList from "./pages/Admin/TermsAdminList";
import PlatformRulesAdmin from "./pages/Admin/PlatformRules";
// Auth & Route Guards
import { AuthProvider } from "./contexts/AuthContext";
import ProtectedRoute from "./contexts/ProtectedRoute";
import AdminRoute from "./contexts/AdminRoute";
import PlatformRules from "./pages/PlatformRules";
import CurrentPlan from "./pages/currentPlan";
import ScheduleDemo from "./pages/ScheduleDemo";

function App() {
  return (
    <>
      <ToastContainer />

      <BrowserRouter>
        <AuthProvider>
          <Routes>

            {/* Public Routes */}
            <Route path="/" element={<Dashboard />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<SignupPage />} />
            <Route path="/verify-otp" element={<OTPverification />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/share/:id" element={<SharePage />} />
            <Route path="/privacy-policy" element={<GetPrivacyPolicyPublicView />} />
            <Route path="/terms" element={<TermAndCondition />} />
            <Route path="/rules" element={<PlatformRules />} />
            <Route path="/sign-view" element={<SignInPage />} />
            <Route path="/schedule-demo" element={<ScheduleDemo />} />

            {/* User Protected Routes */}
            <Route
              path="/app/:projectId?"
              element={
                <ProtectedRoute>
                  <AppPage />
                </ProtectedRoute>
              }
            />
            <Route path="/current-plan" element = {
               <ProtectedRoute>
                <CurrentPlan/>
               </ProtectedRoute>
            }
            />
            <Route
              path="/account"
              element={
                <ProtectedRoute>
                  <Account />
                </ProtectedRoute>
              }
            />

            <Route
              path="/settings"
              element={
                <ProtectedRoute>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/history"
              element={
                <ProtectedRoute>
                  <HistoryPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/help"
              element={
                <ProtectedRoute>
                  <HelpPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/plans"
              element={
                <ProtectedRoute>
                  <Subscriptions />
                </ProtectedRoute>
              }
            />

            {/* Admin Protected Routes */}
            <Route
              path="/admin/dashboard"
              element={
                <AdminRoute>
                  <AdminDashboard />
                </AdminRoute>
              }
            />

            <Route
              path="/admin/user-issues"
              element={
                <AdminRoute>
                  <UsersIssues />
                </AdminRoute>
              }
            />
              <Route
              path="/admin/userPlan"
              element={
                <AdminRoute>
                  <UserPlan />
                </AdminRoute>
              }
            />

            <Route
              path="/admin/plans"
              element={
                <AdminRoute>
                  <Plans />
                </AdminRoute>
              }
            />

            <Route
              path="/admin/plan-features"
              element={
                <AdminRoute>
                  <PlanFeatures />
                </AdminRoute>
              }
            />

            <Route
              path="/admin/faq"
              element={
                <AdminRoute>
                  <FAQ />
                </AdminRoute>
              }
            />

            <Route
              path="/admin/users"
              element={
                <AdminRoute>
                  <Users />
                </AdminRoute>
              }
            />
            <Route path="/admin/privacy-policy" element={<AdminRoute><PrivacyPolicyAdmin /> </AdminRoute>}/>
            <Route path="/admin/terms" element={<AdminRoute><TermsAdminList /></AdminRoute>} />
            <Route path="/admin/rules" element={<AdminRoute><PlatformRulesAdmin /></AdminRoute>} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </>
  );
}

export default App;
