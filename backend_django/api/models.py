
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone


#  7h6CuOuuDb3DYEfW
class CustomUser(AbstractUser):
    phone = models.CharField(max_length=15, unique=True, null=True, blank=True)
    otp = models.CharField(max_length=4 , null = True , blank=True)

    def __str__(self):
        return self.username



class UserCredit(models.Model):
    PLAN_CHOICES = (
        ("FREE", "Free"),
        ("BASIC", "Basic"),
        ("PRO", "Pro"),
    )

    user = models.OneToOneField(CustomUser, on_delete=models.CASCADE, related_name="credits" , null= True , blank= True)


    total_credits_received = models.IntegerField(default=0, null= True , blank= True)
    total_credits_used = models.IntegerField(default=0, null= True , blank= True)
    current_credits = models.IntegerField(default=0, null= True , blank= True)

  
    plan_type = models.CharField(max_length=20, choices=PLAN_CHOICES, default="FREE", null= True , blank= True)
    is_subscription_active = models.BooleanField(default=False, null= True , blank= True)


    created_at = models.DateTimeField(auto_now_add=True, null= True , blank= True)
    updated_at = models.DateTimeField(auto_now=True, null= True , blank= True)
    last_credit_update = models.DateTimeField(null=True, blank=True)


    credits_expiry_date = models.DateTimeField(null=True, blank=True)

    notes = models.TextField(null=True, blank=True)

    def __str__(self):
        return f"{self.user.email} - {self.current_credits} credits - {self.plan_type}"

    def add_credits(self, amount):
        self.current_credits += amount
        self.total_credits_received += amount
        self.last_credit_update = timezone.now()
        self.save()

    def use_credits(self, amount):
        if self.current_credits >= amount:
            self.current_credits -= amount
            self.total_credits_used += amount
            self.last_credit_update = timezone.now()
            self.save()
            return True
        return False
    

class UserDailyToken(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name="daily_tokens")
    date = models.DateField()
    tokens_used_today = models.IntegerField(default=0)

    class Meta:
        unique_together = ('user', 'date')

    @staticmethod
    def get_today_record(user):
        today = timezone.now().date()
        record, created = UserDailyToken.objects.get_or_create(user=user, date=today)
        return record

    def has_tokens_available(self, required=2):
        return (self.tokens_used_today + required) <= 10

    def use_tokens(self, amount=2):
        self.tokens_used_today += amount
        self.save()



class GenerationHistory(models.Model):
    history_id = models.CharField(max_length=50 , null= True , blank= True)
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name="generation_history")

    prompt = models.TextField(blank=True, null=True)
    code = models.TextField(blank=True, null=True)

    created_at = models.DateTimeField(auto_now_add=True)  
    updated_at = models.DateTimeField(auto_now=True)    
    is_delete = models.BooleanField(default= False)

    def __str__(self):
        return f"{self.user} - {self.history_id}"



class ReferalCode(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE , related_name="referrals_user")
    refer_code = models.CharField(max_length=25 , null= True , blank= True)


class UserWithRefer(models.Model):
    refered_user = models.ForeignKey(CustomUser, on_delete=models.CASCADE,related_name="referrals_received")
    refer_by = models.ForeignKey(CustomUser, on_delete=models.CASCADE,related_name="referrals_made")
    referral_code = models.CharField(max_length=12, unique=True)
    reward_given = models.BooleanField(default=False)
    reward_given_to_refered = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.refer_by.username} -> {self.refered_user}"
    


class SupportTicket(models.Model):
    STATUS_CHOICES = (
        ("OPEN", "Open"),
        ("IN_PROGRESS", "In Progress"),
        ("RESOLVED", "Resolved"),
    )

    user = models.ForeignKey(
        CustomUser,
        on_delete=models.CASCADE,
        related_name="support_tickets",
        null=True,      
        blank=True
    )

    subject = models.CharField(max_length=255 , null= True , blank= True)

    messages = models.JSONField(default=list) 

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default="OPEN"
    )

    created_at = models.DateTimeField(auto_now_add=True , null= True , blank= True)
    updated_at = models.DateTimeField(auto_now=True , null= True , blank= True)

    def add_message(self, sender, role, message):
        self.messages.append({
            "sender_id": sender.id if sender else None,
            "sender_role": role,  
            "message": message,
            "created_at": timezone.now().isoformat()
        })
        self.save(update_fields=["messages", "updated_at"])

    def __str__(self):
        return f"{self.subject} - {self.status}"




class Plan(models.Model):
    PLAN_CHOICES = (
        ("FREE", "Free"),
        ("BASIC", "Basic"),
        ("PRO", "Pro"),
    )

    code = models.CharField(
        max_length=10,
        choices=PLAN_CHOICES,
        unique=True
    )
    name = models.CharField(max_length=50)
    price = models.PositiveIntegerField(help_text="Price in INR")
    credits = models.PositiveIntegerField()
    duration_days = models.PositiveIntegerField(help_text="Validity in days")
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


class PlanFeature(models.Model):
    plan = models.ForeignKey(
        Plan,
        on_delete=models.CASCADE,
        related_name="features"
    )
    feature = models.CharField(max_length=200)

    def __str__(self):
        return f"{self.plan.name} - {self.feature}"




class FAQ(models.Model):
    question = models.CharField(max_length=255)
    answer = models.TextField()

    is_active = models.BooleanField(default=True)
    order = models.PositiveIntegerField(default=0)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["order", "-created_at"]

    def __str__(self):
        return self.question
    

class PrivacyPolicy(models.Model):
    title = models.CharField(max_length=255, default="Privacy Policy")
    content = models.TextField()
    is_active = models.BooleanField(default=True)
    version = models.CharField(max_length=50, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    published_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-published_at"]

    def __str__(self):
        return f"{self.title} (v{self.version})"
    


class TermsAndConditions(models.Model):
    title = models.CharField(max_length=255, default="Terms & Conditions")
    content = models.JSONField(help_text="Structured terms and conditions content")
    version = models.CharField(max_length=50, blank=True, null=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    published_at = models.DateTimeField(default=timezone.now)
    class Meta:
        ordering = ["-published_at"]
        verbose_name = "Terms and Conditions"
        verbose_name_plural = "Terms and Conditions"

    def __str__(self):
        return f"{self.title} (v{self.version})"
    

class PlatformRule(models.Model):
    title = models.CharField(
        max_length=255,
        default="Platform Rules"
    )

    content = models.JSONField(
        help_text="Structured platform rules in JSON format"
    )

    version = models.CharField(
        max_length=50,
        help_text="Ruleset version (e.g. 1.0, 1.1)"
    )

    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    published_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-published_at"]
        verbose_name = "Platform Rule"
        verbose_name_plural = "Platform Rules"

    def __str__(self):
        return f"{self.title} v{self.version}"




class ContactLead(models.Model):
    full_name = models.CharField(max_length=255)
    organization_name = models.CharField(max_length=255)
    role_title = models.CharField(max_length=255)
    work_email = models.EmailField(unique=True)
    phone = models.CharField(max_length=20, null=True, blank=True)
    use_case = models.TextField(null=True, blank=True)
    consent = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.full_name} - {self.organization_name}"