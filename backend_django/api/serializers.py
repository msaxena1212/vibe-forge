
from datetime import timedelta
from django.db.models import Sum
from rest_framework import serializers
from .models import *
from django.contrib.auth import get_user_model
User = get_user_model()


class GenerationHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = GenerationHistory
        fields = "__all__"
        


class SupportTicketserializer(serializers.ModelSerializer):
    class Meta:
        model = SupportTicket
        fields = [
            "id",
            "subject",
            "messages",
            "status",
            "created_at",
            "updated_at"
        ]



class SupportTicketserializer(serializers.ModelSerializer):
    class Meta:
        model = SupportTicket
        fields = [
            "id",
            "subject",
            "messages",
            "status",
            "created_at",
            "updated_at"
        ]



class SupportTicketserializerAdmin(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    username = serializers.CharField(source="user.username", read_only=True)
    first_name = serializers.CharField(source="user.first_name", read_only=True)
    last_name = serializers.CharField(source="user.last_name", read_only=True)

    class Meta:
        model = SupportTicket
        fields = [
            "id",
            "user_id",
            "username",
            "first_name",
            "last_name",
            "subject",
            "messages",
            "status",
            "created_at",
            "updated_at"
        ]





class PlanFeatureSerializer(serializers.ModelSerializer):
    class Meta:
        model = PlanFeature
        fields = ("plan", "feature")


class PlanSerializer(serializers.ModelSerializer):
    features = PlanFeatureSerializer(many=True, read_only=True)

    class Meta:
        model = Plan
        fields = (
            "id",
            "code",
            "name",
            "price",
            "credits",
            "duration_days",
            "is_active",
            "features",
            "created_at",
            "updated_at",
        )



class AdminUserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        exclude = ["password" , "otp" , "phone" , "groups" , "user_permissions"]   # ✅ exclude password
        read_only_fields = [
            "id",
            "date_joined",
            "last_login",
            "is_superuser", 
        ]




class AdminUserDetailSerializer(serializers.ModelSerializer):
    tokens_used_today = serializers.SerializerMethodField()
    tokens_used_this_week = serializers.SerializerMethodField()
    tokens_used_this_month = serializers.SerializerMethodField()

    total_projects = serializers.SerializerMethodField()

    subscription_plan = serializers.SerializerMethodField()
    current_credits = serializers.SerializerMethodField()
    is_subscription_active = serializers.SerializerMethodField()
    credits_expiry_date = serializers.SerializerMethodField()

    class Meta:
        model = User
        exclude = ["password", "otp", "groups", "user_permissions"]
        read_only_fields = [
            "id",
            "date_joined",
            "last_login",
            "is_superuser",
        ]



    def get_tokens_used_today(self, user):
        today = timezone.now().date()
        record = UserDailyToken.objects.filter(user=user, date=today).first()
        return record.tokens_used_today if record else 0

    def get_tokens_used_this_week(self, user):
        today = timezone.now().date()
        weekly_start = today - timedelta(days=7)

        return (
            UserDailyToken.objects
            .filter(user=user, date__gte=weekly_start)
            .aggregate(total=Sum("tokens_used_today"))
            .get("total") or 0
        )

    def get_tokens_used_this_month(self, user):
        today = timezone.now().date()
        monthly_start = today - timedelta(days=30)

        return (
            UserDailyToken.objects
            .filter(user=user, date__gte=monthly_start)
            .aggregate(total=Sum("tokens_used_today"))
            .get("total") or 0
        )



    def get_total_projects(self, user):
        return GenerationHistory.objects.filter(
            user=user,
            is_delete=False
        ).count()


    def get_subscription_plan(self, user):
        credit = getattr(user, "credits", None)
        return credit.plan_type if credit else "FREE"

    def get_current_credits(self, user):
        credit = getattr(user, "credits", None)
        return credit.current_credits if credit else 0

    def get_is_subscription_active(self, user):
        credit = getattr(user, "credits", None)
        return credit.is_subscription_active if credit else False

    def get_credits_expiry_date(self, user):
        credit = getattr(user, "credits", None)
        return credit.credits_expiry_date if credit else None




class FAQSerializer(serializers.ModelSerializer):
    class Meta:
        model = FAQ
        fields = "__all__"


class PrivacyPolicySerializer(serializers.ModelSerializer):
    class Meta:
        model = PrivacyPolicy
        fields = "__all__"
        read_only_fields = ("created_at", "updated_at")


class TermsAndConditionsSerializer(serializers.ModelSerializer):
    class Meta:
        model = TermsAndConditions
        fields = "__all__"
        read_only_fields = ("created_at", "updated_at")


class PlatformRuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = PlatformRule
        fields = "__all__"
        read_only_fields = ("created_at", "updated_at")



class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)
    confirm_password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError(
                {"confirm_password": "Passwords do not match"}
            )
        return attrs


class ContactLeadSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContactLead
        fields = "__all__"
