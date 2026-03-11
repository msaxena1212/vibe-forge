from django.contrib import admin
from django.urls import path, include
from .views import *

urlpatterns = [
    path("signup/", SignupAPIView.as_view(), name="signup"),
    path('login', LoginAPIView.as_view()),
    path('verify-email' , VerifyEmail.as_view()),
    path("forgot-password/", ForgotPasswordAPIView.as_view()),
    path("reset-password/", ResetPasswordAPIView.as_view()),
    path("generate", GenerateAPIView.as_view(), name="generate"),
    path("token-use", TokenUsageReportAPIView.as_view(), name="token-use"),
    path("historycreate/", GenerationHistoryCreateAPIView.as_view(), name="history-create"),
    path("historyget/", GenerationHistoryDetailAPIView.as_view(), name="history-detail"),
    path("deletehistory/<str:history_id>" , GenerationHistoryDeleteAPIView.as_view()),
    path("history/", GenerationHistoryListAPIView.as_view(), name="history-list"),
    path("generate_code" , GenerateAndRefer.as_view()),
    path("auth/change-password/",ChangePasswordAPIView.as_view()),



    # User
    path("query-ticket/", QueryTicket.as_view()),
    path("query-ticket/<int:id>/", UserTicketDetailAPIView.as_view()),
    path("query-ticket/<int:id>/message/", UserTicketMessageAPIView.as_view()),

    # Admin
    path("adminquery-ticket/", AdminTicketListAPIView.as_view()),
    path("adminquery-ticket/<int:id>/message/", AdminTicketMessageAPIView.as_view()),
    # path("adminquery-ticket/<int:id>/status/", AdminTicketStatusAPIView.as_view()),




    path("plans/", PlanListCreateAPIView.as_view()),
    path("plans/<int:id>" , PlanListCreateAPIView.as_view()),
    path("plan-features/", PlanFeatureListCreateAPIView.as_view()),

    path("planslist/", PublicPlanListAPIView.as_view()),


    ############### Admin API #######################################
    path("userdetails/", AdminUserDetailAPIView.as_view()),  
    path("userdetails/<int:user_id>/", AdminUserDetailAPIView.as_view()),


    path("faqforuser/" , PublicFAQListAPIView.as_view()),
    path("faqcreate/" , AdminFAQCreateAPIView.as_view()),
    path("faqcreate/<int:id>" , AdminFAQCreateAPIView.as_view()),
    path("userdetailsapi/" ,UserDetailAPIViewAPi.as_view() ),

    path("privacy-policy/", PrivacyPolicyPublicAPIView.as_view(), name="privacy-policy-public"),
    path("admin/privacy-policy/", PrivacyPolicyAdminAPIView.as_view(), name="privacy-policy-admin"),
    path("admin/privacy-policy/list/", PrivacyPolicyListAPIView.as_view(), name="privacy-policy-list"),
    
    path("terms-and-conditions/", TermsAndConditionsPublicAPIView.as_view()),
    path("admin/terms-and-conditions/", TermsAndConditionsAdminAPIView.as_view()),
    path("admin/terms-and-conditions/list/", TermsAndConditionsListAPIView.as_view()),
    path("platform-rules/", PlatformRulePublicAPIView.as_view()),
    path("admin/platform-rules/", PlatformRuleAdminAPIView.as_view()),
    path("admin/platform-rules/list/", PlatformRuleListAPIView.as_view()),
    path("leads/", ContactLeadCreateAPIView.as_view(), name="create-lead"),
    path("leadsview/", ContactLeadListAPIView.as_view(), name="list-leads"),
    path("leadsview/<int:pk>/", ContactLeadDetailAPIView.as_view(), name="lead-detail"),

] 


