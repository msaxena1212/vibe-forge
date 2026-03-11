from rest_framework import serializers
from .models import Payment
from api.models  import Plan 

class CreateOrderSerializer(serializers.Serializer):
    amount = serializers.IntegerField(min_value=1)

class VerifyPaymentSerializer(serializers.Serializer):
    razorpay_order_id = serializers.CharField()
    razorpay_payment_id = serializers.CharField()
    razorpay_signature = serializers.CharField()

class PaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = "__all__"



# api/serializers/payment.py

class PlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = Plan
        fields = ["id", "code", "name", "price", "credits", "duration_days"]


class PaymentSerializerDetails(serializers.ModelSerializer):
    user = serializers.StringRelatedField()
    username = serializers.SerializerMethodField()
    plan = PlanSerializer()
    amount_inr = serializers.SerializerMethodField()

    class Meta:
        model = Payment
        fields = [
            "id",
            "user",
            "username",
            "plan",
            "razorpay_order_id",
            "razorpay_payment_id",
            "payment_method",
            "amount",
            "amount_inr",
            "status",
            "created_at",
        ]

    def get_amount_inr(self, obj):
        return obj.amount / 100
    
    def get_username(self, obj):
        first_name = obj.user.first_name or ""
        last_name = obj.user.last_name or ""
        full_name = f"{first_name} {last_name}".strip()

        # fallback if no first/last name
        return full_name if full_name else obj.user.username

