from django.contrib import admin
from django.urls import path, include
from .views import *

urlpatterns = [
    path("create-order/", CreateOrderAPIView.as_view()),
    path("verify/", VerifyPaymentAPIView.as_view()),
    path("my-payments/", UserPaymentsAPIView.as_view()),
    path("user-credit-status/", UserCreditStatusAPIView.as_view()),
    path("payments/", PaymentListAPIView.as_view(), name="all-payments"),
    path("payments/my/", MyPaymentListAPIView.as_view(), name="my-payments"),
]