from django.contrib import admin
from .models import Payment


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "user",
        "plan",
        "razorpay_order_id",
        "razorpay_payment_id",
        "amount_in_rupees",
        "status",
        "created_at",
    )

    list_filter = ("status", "plan", "created_at")
    search_fields = (
        "user__username",
        "user__email",
        "razorpay_order_id",
        "razorpay_payment_id",
    )

    readonly_fields = (
        "razorpay_order_id",
        "razorpay_payment_id",
        "razorpay_signature",
        "amount",
        "created_at",
    )

    ordering = ("-created_at",)

    def amount_in_rupees(self, obj):
        return f"₹ {obj.amount / 100:.2f}"

    amount_in_rupees.short_description = "Amount"
