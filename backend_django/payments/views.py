from django.shortcuts import render

# Create your views here.
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from .models import Payment
from .serializers import CreateOrderSerializer, VerifyPaymentSerializer , PaymentSerializer , PaymentSerializerDetails
from .razorpay_client import razorpay_client
from django.conf import settings
from api.models import *
from datetime import timedelta

# api/views/payment.py

from rest_framework.generics import ListAPIView
from rest_framework.permissions import IsAdminUser

class CreateOrderAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = CreateOrderSerializer(data=request.data)
        print(request.data)
        serializer.is_valid(raise_exception=True)

        amount_rupees = serializer.validated_data["amount"]
        amount_paise = amount_rupees * 100

        razorpay_order = razorpay_client.order.create({
            "amount": amount_paise,
            "currency": "INR",
            "payment_capture": 1
        })

        Payment.objects.create(
            user=request.user,
            plan = Plan.objects.get(id = request.data["plan"]),
            razorpay_order_id=razorpay_order["id"],
            amount=amount_paise
        )

        return Response({
            "order_id": razorpay_order["id"],
            "amount": amount_paise,
            "currency": "INR",
            "key": settings.RAZORPAY_KEY_ID
        })

class VerifyPaymentAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = VerifyPaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data

        try:
            payment = Payment.objects.select_related("plan").get(
                razorpay_order_id=data["razorpay_order_id"],
                user=request.user
            )
        except Payment.DoesNotExist:
            return Response(
                {"detail": "Payment order not found"},
                status=status.HTTP_404_NOT_FOUND
            )

        if payment.status == "success":
            return Response(
                {"detail": "Payment already verified"},
                status=status.HTTP_200_OK
            )

        try:
            razorpay_client.utility.verify_payment_signature({
                "razorpay_order_id": data["razorpay_order_id"],
                "razorpay_payment_id": data["razorpay_payment_id"],
                "razorpay_signature": data["razorpay_signature"],
            })
        except Exception:
            payment.status = "failed"
            payment.save(update_fields=["status"])
            return Response(
                {"detail": "Invalid payment signature"},
                status=status.HTTP_400_BAD_REQUEST
            )
        razorpay_payment = razorpay_client.payment.fetch(
            data["razorpay_payment_id"]
        )

        payment.razorpay_payment_id = data["razorpay_payment_id"]
        payment.razorpay_signature = data["razorpay_signature"]
        payment.status = "success"
        payment.payment_method = razorpay_payment.get("method")
        payment.save()
        
        credit, _ = UserCredit.objects.get_or_create(
            user=request.user,
            defaults={
                "current_credits": 0,
                "total_credits_received": 0,
                "total_credits_used": 0
            }
        )

        plan = payment.plan
        now = timezone.now()

        credit.current_credits += plan.credits
        credit.total_credits_received += plan.credits
        credit.plan_type = plan.code
        credit.is_subscription_active = True
        credit.last_credit_update = now
        credit.credits_expiry_date = now + timedelta(days=plan.duration_days)
        credit.save()

        return Response(
            {
                "status": "success",
                "plan": plan.name,
                "credits_added": plan.credits,
                "current_credits": credit.current_credits,
                "expiry_date": credit.credits_expiry_date
            },
            status=status.HTTP_200_OK
        )



class UserPaymentsAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        payments = Payment.objects.filter(user=request.user).order_by("-created_at")
        data = PaymentSerializer(payments, many=True).data
        return Response(data)
    

class UserCreditStatusAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            credit = UserCredit.objects.get(user=request.user)
        except UserCredit.DoesNotExist:
            return Response(
                {"detail": "Credit record not found"},
                status=404
            )

        now = timezone.now()
        expiry = credit.credits_expiry_date

        days_left = None
        if expiry:
            days_left = max((expiry - now).days, 0)

        return Response({
            "plan": credit.plan_type,                         # FREE / BASIC / PRO
            "plan_name": credit.plan_type.capitalize(),
            "is_subscription_active": credit.is_subscription_active,
            "current_credits": credit.current_credits,
            "total_credits_received": credit.total_credits_received,
            "total_credits_used": credit.total_credits_used,
            "credits_expiry_date": expiry,
            "days_left": days_left
        })
    




class PaymentListAPIView(ListAPIView):
    queryset = Payment.objects.select_related("user", "plan").order_by("-created_at")
    serializer_class = PaymentSerializerDetails
    permission_classes = [IsAdminUser]



class MyPaymentListAPIView(ListAPIView):
    serializer_class = PaymentSerializerDetails
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Payment.objects.filter(
            user=self.request.user
        ).select_related("plan").order_by("-created_at")
