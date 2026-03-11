from django.contrib.auth import authenticate
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.contrib.auth.hashers import make_password
from .models import *
import random
import requests
from django.db.models import Sum
from datetime import timedelta
from rest_framework.permissions import IsAuthenticated ,AllowAny , IsAdminUser
from django.core.mail import send_mail
from .serializers import *
import uuid

from django.shortcuts import get_object_or_404
from django.contrib.auth import get_user_model
User = get_user_model()


from django.db import transaction
from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from .utils import *
from datetime import datetime, date, timedelta
from django.contrib.auth.hashers import check_password

class SignupAPIView(APIView):
    @transaction.atomic
    def post(self, request):

        email = request.data.get("email")
        # check_email = is_elitemindz_email(email)
        # if not check_email:
        #     return Response(
        #         {"message": "invalid email."},
        #         status=status.HTTP_400_BAD_REQUEST
        #     )

        password = request.data.get("password")
        first_name = request.data.get("first_name")
        last_name = request.data.get("last_name")
        referral_code = request.data.get("referral_code") 
        if not all([email, password, first_name, last_name]):
            return Response(
                {"message": "All fields are required"},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        if not is_valid_email(email):
            return Response(
                {"message": "Please register with correct email."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if CustomUser.objects.filter(username=email).exists():
            return Response({"message": "Email already exists"}, status=400)

        otp = str(random.randint(1000, 9999))

        user = CustomUser.objects.create(
            username=email,
            email=email,
            password=make_password(password),
            first_name=first_name,
            last_name=last_name,
            otp=otp,
            is_active=False
        )

        user_credit = UserCredit.objects.create(
            user=user,
            current_credits=10,
            total_credits_received=10,
            total_credits_used=0,
            plan_type="FREE",
            is_subscription_active=False
        )

        if referral_code:
            try:
                referral = ReferalCode.objects.select_related("user").get(
                    refer_code=referral_code
                )

                referrer = referral.user

                if referrer != user:

                    if not UserWithRefer.objects.filter(
                        refered_user=user
                    ).exists():

                        UserWithRefer.objects.create(
                            refer_by=referrer,
                            refered_user=user,
                            referral_code=referral_code,
                            reward_given=True
                        )

                        referrer_credit, _ = UserCredit.objects.get_or_create(
                            user=referrer
                        )

                        user_credit.add_credits(10)
                        # referrer_credit.add_credits(10)

            except ReferalCode.DoesNotExist:
                pass 

        try:
            subject = "Your OTP Verification Code"
            message = (
                f"Hi {first_name},\n\n"
                f"Your OTP code is: {otp}\n\n"
                f"Use this to verify your email.\n\nThanks!"
            )
            send_mail(
                subject,
                message,
                None,
                [
                    email,
                    "nitinmukesh@elitemindz.co",
                    "mayanksaxena@elitemindz.co",
                    "ayushsingh@elitemindz.co",
                    "anjalisaxena@elitemindz.co",
                ]
            )
        except:
            pass

        return Response(
            {
                "message": "User registered successfully. OTP sent to email.",
                "user_id": user.id,
                "email": user.email,
                "starting_credits": user_credit.current_credits,
                "referral_applied": bool(referral_code),
                "otp":otp
            },
            status=status.HTTP_201_CREATED
        )




class VerifyEmail(APIView):
    def post(self, request):
        email = request.data.get("email")
        otp = request.data.get("otp")


        if not email or not otp:
            return Response(
                {"message": "Email and OTP are required"},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            user = CustomUser.objects.get(email=email)
        except CustomUser.DoesNotExist:
            return Response(
                {"message": "User not found"},
                status=status.HTTP_404_NOT_FOUND
            )


        if str(user.otp) != str(otp):
            return Response(
                {"message": "Invalid OTP"},
                status=status.HTTP_400_BAD_REQUEST
            )
        user.is_active = True
        user.save()

        refresh = RefreshToken.for_user(user)

        return Response({
            "message": "OTP verified successfully",
            "refresh": str(refresh),
            "access": str(refresh.access_token),
            "user": {
                "id": user.id,
                "username": user.username,
                "email": user.email,
                "first_name":user.first_name,
                "last_name":user.last_name
            }
        }, status=status.HTTP_200_OK)




class LoginAPIView(APIView):
 
    def post(self, request):
        username = request.data.get("username")
        password = request.data.get("password")

        if not username or not password:
            return Response(
                {"message": "Username and password are required."},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        user = authenticate(username=username, password=password)
        user.last_login = timezone.now()
        user.save()

        if not user:
            return Response(
                {"message": "Invalid username or password"},
                status=status.HTTP_401_UNAUTHORIZED
            )
        
        if user.is_active == False:
            return Response(
                {"message": "Please verify your email."},
                status=status.HTTP_401_UNAUTHORIZED
            )

        refresh = RefreshToken.for_user(user)

        return Response({
            "refresh": str(refresh),
            "access": str(refresh.access_token),
            "user": {
                "id": user.id,
                "username": user.username,
                "email": user.email,
                "first_name":user.first_name,
                "last_name":user.last_name,
                "is_staff":user.is_staff
            }
        }, status=status.HTTP_200_OK)
    
class ForgotPasswordAPIView(APIView):
    def post(self, request):
        email = request.data.get("email")

        if not email:
            return Response(
                {"message": "Email is required"},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            user = CustomUser.objects.get(email=email)
        except CustomUser.DoesNotExist:
            return Response(
                {"message": "User with this email does not exist"},
                status=status.HTTP_404_NOT_FOUND
            )

        otp = str(random.randint(1000, 9999))
        user.otp = otp
        user.save()



        try:
            subject = "Your OTP Verification Code for forget password."
            message = (
                f"Hi {user.first_name},\n\n"
                f"Your OTP code is: {otp}\n\n"
                f"Use this to reset your password.\n\nThanks!"
            )
            send_mail(
                subject,
                message,
                None,
                [
                    email,
                    "nitinmukesh@elitemindz.co",
                    "mayanksaxena@elitemindz.co",
                    "ayushsingh@elitemindz.co",
                    "anjalisaxena@elitemindz.co",
                ]
            )
        except:
            pass



        return Response(
            {
                "message": "OTP sent to your email",
                "email": user.email,
                "otp": otp  
            },
            status=status.HTTP_200_OK
        )


class ResetPasswordAPIView(APIView):
    def post(self, request):
        email = request.data.get("email")
        otp = request.data.get("otp")
        new_password = request.data.get("new_password")
        confirm_password = request.data.get("confirm_password")


        if not all([email, otp, new_password, confirm_password]):
            return Response(
                {"message": "All fields are required"},
                status=status.HTTP_400_BAD_REQUEST
            )


        if new_password != confirm_password:
            return Response(
                {"message": "Passwords do not match"},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            user = CustomUser.objects.get(email=email)
        except CustomUser.DoesNotExist:
            return Response(
                {"message": "User not found"},
                status=status.HTTP_404_NOT_FOUND
            )

        if not user.otp or str(user.otp) != str(otp):
            return Response(
                {"message": "Invalid or expired OTP"},
                status=status.HTTP_400_BAD_REQUEST
            )

 
        user.password = make_password(new_password)
        user.otp = None
        user.save(update_fields=["password", "otp"])

        return Response(
            {"message": "Password reset successfully"},
            status=status.HTTP_200_OK
        )





class GenerateAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user

        try:
            credit = user.credits
        except:
            return Response({"message": "User credit record not found"}, status=400)
        daily_token = UserDailyToken.get_today_record(user)

        if credit.current_credits < 2:
            return Response({"message": "Please buy a plan or you reached the limit"}, status=403)

        if not daily_token.has_tokens_available(required=2):
            return Response({"message": "Daily token limit reached (10 tokens per day)"}, status=403)

        url = "https://vibeforgeai.vibeforgeretail.com/generate"

        payload = {
            "message": request.data.get("message"),
            # "language": request.data.get("language"),
            # "complexity": request.data.get("complexity")
        }

        response = requests.post(url, json=payload)
        

        if response.status_code != 200:
            return Response({"message": "Generation API failed"}, status=500)
        generated_output = response.json()
        daily_token.use_tokens(amount=2)
        credit.use_credits(amount=2)

        user_refer = UserWithRefer.objects.filter(refered_user = request.user).first()
        if user_refer:
            if user_refer.reward_given_to_refered == False:
                user_credit_update = UserCredit.objects.get(user = user_refer.refer_by)
                existing_credit = user_credit_update.current_credits
                user_credit_update.current_credits = existing_credit+10
                user_refer.reward_given_to_refered = True
                user_credit_update.save()
                user_refer.save()



        return Response({
            "message": "Content generated successfully",
            "data": generated_output
        }, status=200)




class TokenUsageReportAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        today = timezone.now().date()

        def format_records(qs):
            return [
                {
                    "date": record.date,
                    "day": record.date.strftime('%A'), 
                    "tokens_used": record.tokens_used_today
                }
                for record in qs
            ]

        today_record = UserDailyToken.objects.filter(user=user, date=today).first()
        today_data = {
            "date": today,
            "day": today.strftime('%A'),
            "tokens_used": today_record.tokens_used_today if today_record else 0,
            "remaining_tokens":10-int(today_record.tokens_used_today if today_record else 0)
        }

        weekly_start = today - timedelta(days=7)
        weekly_qs = UserDailyToken.objects.filter(user=user, date__gte=weekly_start).order_by("date")
        weekly_data = format_records(weekly_qs)

        monthly_start = today - timedelta(days=30)
        monthly_qs = UserDailyToken.objects.filter(user=user, date__gte=monthly_start).order_by("date")
        monthly_data = format_records(monthly_qs)

        all_qs = UserDailyToken.objects.filter(user=user).order_by("date")
        all_data = format_records(all_qs)

        return Response({
            "today": today_data,
            "weekly": weekly_data,
            "monthly": monthly_data,
            "all_time": all_data
        }, status=200)


class GenerationHistoryCreateAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        data = request.data.copy()
        data["user"] = request.user.id  

        if GenerationHistory.objects.filter(history_id = data["project_id"]):
            return Response({"message":"history already saved"}, status=status.HTTP_200_OK)


        GenerationHistory.objects.create(history_id = data["project_id"] , user = request.user)
    
        return Response({"message":"history saved successfully"}, status=status.HTTP_200_OK)

class GenerationHistoryDetailAPIView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        ids = GenerationHistory.objects.filter(
            user=request.user,
            is_delete=False
        ).values_list("history_id", flat=True)

        # Convert QuerySet to list
        id_list = list(ids)

        return Response({"id": id_list})
    


class GenerationHistoryDeleteAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, history_id):
        print("this is history id" , history_id)
        history = get_object_or_404(
            GenerationHistory,
            history_id=history_id,
            user=request.user,
            is_delete=False
        )

        history.is_delete = True
        history.save()

        return Response(
            {"status": True, "message": "History deleted successfully"},
            status=status.HTTP_200_OK,
        )




class GenerationHistoryListAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        histories = GenerationHistory.objects.filter(user=request.user , is_delete = False).order_by("-created_at")
        serializer = GenerationHistorySerializer(histories, many=True)
        return Response({"status": True, "data": serializer.data})



class GenerateAndRefer(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        referral_obj, created = ReferalCode.objects.get_or_create(
            user=user
        )
        if not referral_obj.refer_code:
            referral_obj.refer_code = str(uuid.uuid4()).replace("-", "")[:12]
            referral_obj.save()
        return Response(
            {
                "status": True,
                "message": "Referral code generated successfully",
                "referral_code": referral_obj.refer_code,
                
            },
            status=status.HTTP_200_OK
        )

class QueryTicket(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        subject = request.data.get("subject")
        message = request.data.get("message")

        if not subject or not message:
            return Response(
                {"message": "Subject and message are required"},
                status=400
            )

        ticket = SupportTicket.objects.create(
            user=request.user,
            subject=subject
        )

        ticket.add_message(
            sender=request.user,
            role="USER",
            message=message
        )

        return Response(
            {
                "status": True,
                "ticket_id": ticket.id,
                "message": "Ticket created successfully"
            },
            status=201
        )

    def get(self, request):
        tickets = SupportTicket.objects.filter(user=request.user)
        serializer = SupportTicketserializer(tickets, many=True)
        return Response(serializer.data, status=200)


class UserTicketMessageAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, id):
        message = request.data.get("message")

        if not message:
            return Response({"message": "Message is required"}, status=400)

        ticket = get_object_or_404(
            SupportTicket,
            id=id,
            user=request.user
        )

        ticket.add_message(
            sender=request.user,
            role="USER",
            message=message
        )
        for msg in ticket.messages:
            if msg.get("sender_role") == "ADMIN":

                ticket.status = "IN_PROGRESS"
                ticket.save(update_fields=["status"])

        return Response(
            {"status": True, "message": "Message sent"},
            status=200
        )
class UserTicketDetailAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, id):
        ticket = get_object_or_404(
            SupportTicket,
            id=id,
            user=request.user
        )
        serializer = SupportTicketserializer(ticket)
        return Response(serializer.data, status=200)
class AdminTicketListAPIView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        tickets = SupportTicket.objects.all().order_by("-created_at")
        serializer = SupportTicketserializerAdmin(tickets, many=True)
        return Response(serializer.data, status=200)
class AdminTicketMessageAPIView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request, id):
        message = request.data.get("message")
        status = request.data.get("status")

        if not message:
            return Response({"message": "Message required"}, status=400)

        ticket = get_object_or_404(SupportTicket, id=id)

        ticket.add_message(
            sender=request.user,
            role="ADMIN",
            message=message
        )

        ticket.status = status
        ticket.save(update_fields=["status"])

        return Response(
            {"status": True, "message": "Admin reply added"},
            status=200
        )
class AdminTicketStatusAPIView(APIView):
    permission_classes = [IsAdminUser]

    def patch(self, request, id):
        status_value = request.data.get("status")

        if status_value not in ["OPEN", "IN_PROGRESS", "RESOLVED"]:
            return Response({"message": "Invalid status"}, status=400)

        ticket = get_object_or_404(SupportTicket, id=id)
        ticket.status = status_value
        ticket.save(update_fields=["status"])

        return Response(
            {"status": True, "message": "Status updated"},
            status=200
        )


class PlanListCreateAPIView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        plans = Plan.objects.all().order_by("price")
        serializer = PlanSerializer(plans, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = PlanSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    
    def put(self, request, id):
        plan = get_object_or_404(Plan, id=id)

        serializer = PlanSerializer(
            plan,
            data=request.data,
            partial=True
        )

        if serializer.is_valid():
            serializer.save()
            return Response(
                {
                    "message": "Plan updated successfully",
                    "data": serializer.data
                },
                status=status.HTTP_200_OK
            )

        return Response(
            {
                "message": "Validation error",
                "errors": serializer.errors
            },
            status=status.HTTP_400_BAD_REQUEST
        )


class PlanFeatureListCreateAPIView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        features = PlanFeature.objects.select_related("plan")
        serializer = PlanFeatureSerializer(features, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request):
        print(request.data)
        serializer = PlanFeatureSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class PublicPlanListAPIView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        plans = Plan.objects.filter(is_active=True).order_by("price")
        serializer = PlanSerializer(plans, many=True)
        return Response(
            {
                "status": "success",
                "data": serializer.data
            },
            status=status.HTTP_200_OK
        )


class AdminUserDetailAPIView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request, user_id=None):

        # 🔹 Single user detail
        if user_id:
            user = get_object_or_404(User, id=user_id)
            serializer = AdminUserDetailSerializer(user)
            return Response(serializer.data, status=status.HTTP_200_OK)

        # 🔹 All users (exclude admins)
        users = User.objects.filter(is_staff=False).order_by("-date_joined")
        serializer = AdminUserDetailSerializer(users, many=True)

        return Response(
            {
                "total_users": users.count(),
                "users": serializer.data,
            },
            status=status.HTTP_200_OK
        )


class PublicFAQListAPIView(APIView):
    permission_classes = [IsAuthenticated]
    def get(self, request):
        faqs = FAQ.objects.filter(is_active=True)
        serializer = FAQSerializer(faqs, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)
    


class AdminFAQCreateAPIView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request):
        serializer = FAQSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(
                {"message": "FAQ created successfully", "data": serializer.data},
                status=status.HTTP_201_CREATED
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    def get(self, request):
        faqs = FAQ.objects.filter()
        serializer = FAQSerializer(faqs, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)
    
    def put(self, request, id):
        faq = get_object_or_404(FAQ, id=id)
        serializer = FAQSerializer(faq, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(
                {"message": "FAQ updated successfully", "data": serializer.data},
                status=status.HTTP_200_OK
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    


class UserDetailAPIViewAPi(APIView):
    permission_classes = [IsAuthenticated]

    # GET: single user OR all users (except admin)
    def get(self, request):

        # 🔹 Single user detail
       
        user = User.objects.get(id = request.user.id)
        serializer = AdminUserSerializer(user)
        return Response(serializer.data, status=status.HTTP_200_OK)
    

class PrivacyPolicyPublicAPIView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        policy = get_object_or_404(PrivacyPolicy, is_active=True)
        serializer = PrivacyPolicySerializer(policy)
        return Response(serializer.data)
    

class PrivacyPolicyAdminAPIView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request):
        PrivacyPolicy.objects.update(is_active=False)

        serializer = PrivacyPolicySerializer(data=request.data)
        if serializer.is_valid():
            serializer.save(is_active=True)
            return Response(serializer.data, status=201)
        return Response(serializer.errors, status=400)
    

class PrivacyPolicyListAPIView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        policies = PrivacyPolicy.objects.all()
        serializer = PrivacyPolicySerializer(policies, many=True)
        return Response(serializer.data)
    

class TermsAndConditionsPublicAPIView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        terms = get_object_or_404(TermsAndConditions, is_active=True)
        serializer = TermsAndConditionsSerializer(terms)
        return Response(serializer.data)
    
class TermsAndConditionsAdminAPIView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request):
        # Deactivate all previous versions
        TermsAndConditions.objects.update(is_active=False)

        serializer = TermsAndConditionsSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save(is_active=True)
            return Response(serializer.data, status=201)
        return Response(serializer.errors, status=400)
    
class TermsAndConditionsListAPIView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        terms = TermsAndConditions.objects.all()
        serializer = TermsAndConditionsSerializer(terms, many=True)
        return Response(serializer.data)
    

class PlatformRulePublicAPIView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        rules = get_object_or_404(PlatformRule, is_active=True)
        serializer = PlatformRuleSerializer(rules)
        return Response(serializer.data)
    

class PlatformRuleAdminAPIView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request):
        # Deactivate previous rule sets
        PlatformRule.objects.update(is_active=False)

        serializer = PlatformRuleSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save(is_active=True)
            return Response(serializer.data, status=201)

        return Response(serializer.errors, status=400)



class PlatformRuleListAPIView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        rules = PlatformRule.objects.all()
        serializer = PlatformRuleSerializer(rules, many=True)
        return Response(serializer.data)


class ChangePasswordAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = request.user
        current_password = serializer.validated_data["current_password"]
        new_password = serializer.validated_data["new_password"]

        if not check_password(current_password, user.password):
            return Response(
                {"detail": "Current password is incorrect"},
                status=status.HTTP_400_BAD_REQUEST
            )

        user.set_password(new_password)
        user.save()

        return Response(
            {"detail": "Password updated successfully"},
            status=status.HTTP_200_OK
        )
    

class ContactLeadCreateAPIView(APIView):
    permission_classes = [AllowAny]



    def post(self, request):
        serializer = ContactLeadSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(
                {"message": "Lead created successfully", "data": serializer.data},
                status=status.HTTP_201_CREATED
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    

class ContactLeadListAPIView(APIView):
    permission_classes = [IsAuthenticated]
    

    def get(self, request):
        leads = ContactLead.objects.all().order_by("-created_at")
        serializer = ContactLeadSerializer(leads, many=True)
        return Response(serializer.data)


class ContactLeadDetailAPIView(APIView):
    permission_classes = [IsAuthenticated]
    def get(self, request, pk):
        try:
            lead = ContactLead.objects.get(pk=pk)
        except ContactLead.DoesNotExist:
            return Response(
                {"error": "Lead not found"},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = ContactLeadSerializer(lead)
        return Response(serializer.data)
