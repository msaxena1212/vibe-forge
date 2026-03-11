from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import *
from django.db.models import JSONField
from django.forms import Textarea


# -------------------------
# Custom User Admin
# -------------------------
class CustomUserAdmin(UserAdmin):

    list_display = (
        'username',
        'email',
        'first_name',
        'last_name',
        'phone',
        'is_staff',
        'is_active',
        'otp',
    )
    
    search_fields = ('username', 'email', 'phone')

    fieldsets = UserAdmin.fieldsets + (
        ('Additional Info', {'fields': ('phone', 'otp')}),
    )

    add_fieldsets = UserAdmin.add_fieldsets + (
        ('Additional Info', {'fields': ('phone', 'otp')}),
    )


admin.site.register(CustomUser, CustomUserAdmin)


# -------------------------
# User Credit Admin
# -------------------------
@admin.register(UserCredit)
class UserCreditAdmin(admin.ModelAdmin):

    list_display = (
        "user",
        "plan_type",
        "current_credits",
        "total_credits_received",
        "total_credits_used",
        "is_subscription_active",
        "credits_expiry_date",
        "last_credit_update",
        "created_at",
    )

    list_filter = (
        "plan_type",
        "is_subscription_active",
        "credits_expiry_date",
        "created_at",
    )

    search_fields = (
        "user__email",
        "user__username",
    )

    readonly_fields = (
        "created_at",
        "updated_at",
        "last_credit_update",
        "total_credits_received",
        "total_credits_used",
    )

    fieldsets = (
        ("User", {"fields": ("user",)}),

        ("Credit Information", {
            "fields": (
                "current_credits",
                "total_credits_received",
                "total_credits_used",
                "last_credit_update",
            )
        }),

        ("Plan & Subscription", {
            "fields": (
                "plan_type",
                "is_subscription_active",
                "credits_expiry_date",
            )
        }),

        ("Other", {
            "fields": ("notes", "created_at", "updated_at")
        }),
    )

    ordering = ("-current_credits",)


@admin.register(UserDailyToken)
class UserDailyTokenAdmin(admin.ModelAdmin):

    list_display = (
        "user",
        "date",
        "tokens_used_today",
    )

    list_filter = ("date",)

    search_fields = ("user__email", "user__username")

    ordering = ("-date",)


@admin.register(GenerationHistory)
class GenerationHistoryAdmin(admin.ModelAdmin):
    list_display = ("history_id", "prompt","user", "created_at", "updated_at")
    list_filter = ("user", "created_at")
    search_fields = ("history_id", "user__email", "prompt")
    ordering = ("-created_at",)

@admin.register(ReferalCode)
class ReferalCodeAdmin(admin.ModelAdmin):

    list_display = (
        "user",
        "refer_code",
    )

@admin.register(UserWithRefer)
class UserWithReferAdmin(admin.ModelAdmin):

    list_display = (
        "refered_user",
        "refer_by",
        "referral_code",
        "reward_given",
        "created_at"
    )



@admin.register(SupportTicket)
class SupportTicketAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "user",
        "subject",
        "last_message",
        "status",
        "created_at",
    )

    list_filter = ("status", "created_at")
    search_fields = ("subject", "user__username")

    def last_message(self, obj):
        if obj.messages:
            return obj.messages[-1].get("message", "")[:50]
        return "-"

    last_message.short_description = "Last Message"



@admin.register(Plan)
class PlanAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "code",
        "name",
        "price",
        "credits",
        "duration_days",
        "is_active",
        "created_at",
    )

    list_filter = ("code", "is_active")
    search_fields = ("name", "code")
    ordering = ("price",)


    readonly_fields = ("created_at", "updated_at")


@admin.register(PlanFeature)
class PlanFeatureAdmin(admin.ModelAdmin):
    list_display = ("id", "plan", "feature")
    search_fields = ("feature",)
    list_filter = ("plan",)



@admin.register(FAQ)
class FAQAdmin(admin.ModelAdmin):
    list_display = (
        "question",
        "is_active",
        "order",
        "created_at",
    )

    list_editable = (
        "is_active",
        "order",
    )

    list_filter = (
        "is_active",
        "created_at",
    )

    search_fields = (
        "question",
        "answer",
    )

    ordering = ("order", "-created_at")
    list_per_page = 25



@admin.register(PrivacyPolicy)
class PrivacyPolicyAdmin(admin.ModelAdmin):
    list_display = ("title", "version", "is_active", "published_at")
    list_filter = ("is_active",)
    search_fields = ("title", "content")


@admin.register(TermsAndConditions)
class TermsAndConditionsAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "version",
        "is_active",
        "published_at",
        "created_at",
    )

    list_filter = ("is_active", "published_at")
    search_fields = ("title",)
    ordering = ("-published_at",)

    readonly_fields = ("created_at", "updated_at")

    formfield_overrides = {
        JSONField: {
            "widget": Textarea(attrs={
                "rows": 18,
                "cols": 100,
                "style": "font-family: monospace;"
            })
        }
    }

    fieldsets = (
        ("Basic Info", {
            "fields": ("title", "version", "is_active")
        }),
        ("Terms Content (JSON)", {
            "fields": ("content",),
            "description": "Use valid JSON format for structured terms & conditions."
        }),
        ("Timestamps", {
            "fields": ("published_at", "created_at", "updated_at"),
        }),
    )


@admin.register(PlatformRule)
class PlatformRuleAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "version",
        "is_active",
        "published_at",
        "created_at",
    )

    list_filter = ("is_active", "published_at")
    search_fields = ("title", "version")
    ordering = ("-published_at",)

    readonly_fields = ("created_at", "updated_at")

    formfield_overrides = {
        JSONField: {
            "widget": Textarea(attrs={
                "rows": 20,
                "cols": 120,
                "style": "font-family: monospace; white-space: pre;"
            })
        }
    }

    fieldsets = (
        ("Basic Info", {
            "fields": ("title", "version", "is_active")
        }),
        ("Platform Rules (JSON)", {
            "fields": ("content",),
            "description": (
                "Use structured JSON for platform rules. "
                "Example: rules, dos/donts, severity, enforcement."
            )
        }),
        ("Timestamps", {
            "fields": ("published_at", "created_at", "updated_at"),
        }),
    )

    def save_model(self, request, obj, form, change):
        """
        Ensure only ONE active Platform Rules document at a time
        (Lovable.dev-style behavior)
        """
        if obj.is_active:
            PlatformRule.objects.exclude(pk=obj.pk).update(is_active=False)
        super().save_model(request, obj, form, change)



@admin.register(ContactLead)
class ContactLeadAdmin(admin.ModelAdmin):
    list_display = (
        "full_name",
        "organization_name",
        "role_title",
        "work_email",
        "phone",
        "consent",
        "created_at",
    )

    list_filter = ("consent", "created_at")
    search_fields = ("full_name", "organization_name", "work_email")
    ordering = ("-created_at",)

    readonly_fields = ("created_at",)