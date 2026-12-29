import hmac
from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.db import transaction as db_transaction
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from .serializers import (
    UserRegistrationSerializer,
    UserProfileSerializer,
    PasswordResetRequestSerializer,
    PasswordResetConfirmSerializer,
    PasswordChangeSerializer,
)

User = get_user_model()


class RegisterAPIView(generics.CreateAPIView):
    """
    Public API endpoint to register a new user.
    """
    queryset = User.objects.all()
    serializer_class = UserRegistrationSerializer
    permission_classes = [permissions.AllowAny]


class CurrentUserProfileAPIView(generics.RetrieveUpdateDestroyAPIView):
    """
    API endpoint for the authenticated user to view/update/delete profile.
    """
    serializer_class = UserProfileSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user


class DeleteAccountAPIView(APIView):
    """
    Endpoint para exclusão definitiva da conta do titular e todos os dados
    vinculados em cascata (Art. 18, VI da LGPD e diretrizes da Play Store / App Store).
    """
    permission_classes = [permissions.IsAuthenticated]

    @db_transaction.atomic
    def delete(self, request, *args, **kwargs):
        user = request.user
        user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class UpgradePlanAPIView(APIView):
    """
    Endpoint para ativação/renovação do plano PRO do usuário.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, *args, **kwargs):
        if not getattr(settings, 'ALLOW_SIMULATED_BILLING', False):
            return Response(
                {'detail': 'Ativação direta desabilitada em produção. Utilize o fluxo oficial de pagamento.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        from datetime import timedelta
        from django.utils import timezone
        from .models import UserProfile

        period = request.data.get('period', 'yearly')
        if period not in ('monthly', 'yearly'):
            period = 'yearly'
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        days = 365 if period == 'yearly' else 30
        profile.plan = 'pro'
        profile.billing_cycle = period
        profile.plan_expires_at = timezone.now() + timedelta(days=days)
        profile.cancel_at_period_end = False
        profile.save()

        return Response({
            'status': 'success',
            'plan': profile.plan,
            'billing_cycle': profile.billing_cycle,
            'plan_expires_at': profile.plan_expires_at,
            'cancel_at_period_end': profile.cancel_at_period_end,
            'is_pro': profile.is_pro,
        }, status=status.HTTP_200_OK)


class SubscriptionChangePlanAPIView(APIView):
    """
    Permite ao assinante ativo trocar o ciclo de cobrança entre Mensal (R$ 14,90)
    e Anual (R$ 119,00) ou reativar a renovação automática.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, *args, **kwargs):
        from .payment_service import PaymentGatewayService
        from .models import UserProfile

        period = request.data.get('period', 'yearly')
        if period not in ('monthly', 'yearly'):
            return Response(
                {'detail': "Ciclo inválido. Escolha 'monthly' ou 'yearly'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        if not profile.is_pro:
            return Response(
                {'detail': 'Sua conta está no plano Gratuito. Realize o checkout para ativar o plano PRO.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        profile = PaymentGatewayService.change_plan(request.user, period)
        return Response({
            'status': 'updated',
            'plan': profile.plan,
            'billing_cycle': profile.billing_cycle,
            'plan_expires_at': profile.plan_expires_at,
            'cancel_at_period_end': profile.cancel_at_period_end,
            'is_pro': profile.is_pro,
        }, status=status.HTTP_200_OK)


class SubscriptionCancelAPIView(APIView):
    """
    Permite cancelar a assinatura PRO:
    - Por padrão (`immediate=False`), agenda o cancelamento ao término do ciclo já pago
      (`cancel_at_period_end=True`), mantendo os recursos PRO até `plan_expires_at`.
    - Se `immediate=True`, encerra o plano PRO imediatamente e retorna ao plano Gratuito.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, *args, **kwargs):
        from .payment_service import PaymentGatewayService

        immediate = bool(request.data.get('immediate', False))
        profile = PaymentGatewayService.cancel_subscription(request.user, immediate=immediate)

        return Response({
            'status': 'canceled',
            'plan': profile.plan,
            'billing_cycle': profile.billing_cycle,
            'plan_expires_at': profile.plan_expires_at,
            'cancel_at_period_end': profile.cancel_at_period_end,
            'is_pro': profile.is_pro,
        }, status=status.HTTP_200_OK)


class SubscriptionCheckoutAPIView(APIView):
    """
    Cria uma sessão de pagamento (Pix Copia e Cola BR Code ou Cartão de Crédito)
    para assinatura do InWallet PRO.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, *args, **kwargs):
        from .payment_service import PaymentGatewayService
        from .models import UserProfile

        period = request.data.get('period', 'yearly')
        payment_method = request.data.get('payment_method', 'pix')
        card_data = request.data.get('card')

        if payment_method == 'credit_card':
            if not getattr(settings, 'ALLOW_SIMULATED_BILLING', False):
                return Response(
                    {'detail': 'Pagamento direto com cartão requer o checkout hospedado do Stripe.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if not isinstance(card_data, dict):
                return Response(
                    {'detail': 'Informe os dados do cartão de crédito para prosseguir.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            number = ''.join(ch for ch in str(card_data.get('number', '')) if ch.isdigit())
            holder = str(card_data.get('holder_name', '')).strip()
            expiry = str(card_data.get('expiry', '')).strip()
            cvv = ''.join(ch for ch in str(card_data.get('cvv', '')) if ch.isdigit())
            if len(number) < 13 or not holder or len(expiry) < 4 or len(cvv) < 3:
                return Response(
                    {'detail': 'Dados do cartão incompletos ou inválidos.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        try:
            payment = PaymentGatewayService.create_checkout(
                user=request.user,
                period=period,
                payment_method=payment_method,
                card_data=card_data if payment_method == 'credit_card' else None,
            )
        except ValueError as exc:
            return Response(
                {'detail': str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        profile, _ = UserProfile.objects.get_or_create(user=request.user)

        return Response({
            'transaction_id': payment.id,
            'external_id': payment.external_id,
            'payment_method': payment.payment_method,
            'period': payment.period,
            'amount': str(payment.amount),
            'status': payment.status,
            'pix_payload': payment.pix_payload,
            'checkout_url': payment.checkout_url,
            'is_pro': profile.is_pro,
            'plan_expires_at': profile.plan_expires_at,
        }, status=status.HTTP_201_CREATED)


class SubscriptionConfirmAPIView(APIView):
    """
    Verifica e confirma a liquidação de uma cobrança Pix/Checkout pelo external_id.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, external_id, *args, **kwargs):
        if not getattr(settings, 'ALLOW_SIMULATED_BILLING', False):
            return Response(
                {'detail': 'Confirmação manual desabilitada em produção. Aguarde a confirmação via webhook.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        from .models import PaymentTransaction, UserProfile
        from .payment_service import PaymentGatewayService

        payment = PaymentTransaction.objects.filter(
            user=request.user,
            external_id=external_id,
        ).first()

        if not payment:
            return Response(
                {'detail': 'Transação de pagamento não encontrada.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        payment = PaymentGatewayService.confirm_payment(payment)
        profile, _ = UserProfile.objects.get_or_create(user=request.user)

        return Response({
            'status': payment.status,
            'external_id': payment.external_id,
            'plan': profile.plan,
            'plan_expires_at': profile.plan_expires_at,
            'is_pro': profile.is_pro,
        }, status=status.HTTP_200_OK)


class PaymentWebhookAPIView(APIView):
    """
    Webhook receptor de notificações assíncronas do Gateway (Asaas / Stripe / Pix BACEN).
    Valida token de segurança (PAYMENT_WEBHOOK_SECRET) e ativa o plano PRO de forma idempotente.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request, *args, **kwargs):
        from .models import PaymentTransaction
        from .payment_service import PaymentGatewayService

        stripe_sig = request.headers.get('Stripe-Signature', '')
        stripe_secret = getattr(settings, 'STRIPE_WEBHOOK_SECRET', '')

        if stripe_sig:
            if not stripe_secret:
                return Response(
                    {'detail': 'STRIPE_WEBHOOK_SECRET não configurado.'},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
            if not PaymentGatewayService.verify_stripe_signature(
                request.body, stripe_sig, stripe_secret
            ):
                return Response(
                    {'detail': 'Assinatura Stripe-Signature inválida.'},
                    status=status.HTTP_403_FORBIDDEN,
                )
            event = request.data.get('type', '')
            obj = (request.data.get('data') or {}).get('object') or {}
            metadata = obj.get('metadata') or {}
            external_id = (
                obj.get('client_reference_id')
                or metadata.get('external_id')
            )
        else:
            expected_secret = getattr(settings, 'PAYMENT_WEBHOOK_SECRET', '')
            if not expected_secret and not settings.DEBUG:
                return Response(
                    {'detail': 'Webhook não configurado neste ambiente.'},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
            if expected_secret:
                received_secret = (
                    request.headers.get('X-Webhook-Token')
                    or request.headers.get('asaas-access-token')
                    or request.data.get('webhook_secret')
                    or ''
                )
                if not hmac.compare_digest(str(received_secret), str(expected_secret)):
                    return Response(
                        {'detail': 'Assinatura de webhook inválida.'},
                        status=status.HTTP_403_FORBIDDEN,
                    )

            event = request.data.get('event', 'PAYMENT_CONFIRMED')
            external_id = (
                request.data.get('external_id')
                or (request.data.get('payment') or {}).get('externalReference')
                or (request.data.get('payment') or {}).get('id')
            )

        if not external_id:
            return Response(
                {'detail': 'external_id ausente no payload do webhook.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        payment = PaymentTransaction.objects.filter(external_id=external_id).first()
        if not payment:
            return Response(
                {'detail': 'Pagamento não localizado.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        if event in (
            'PAYMENT_CONFIRMED',
            'PAYMENT_RECEIVED',
            'checkout.session.completed',
            'invoice.paid',
        ):
            payment = PaymentGatewayService.confirm_payment(payment)
        elif event in ('customer.subscription.deleted', 'PAYMENT_REFUNDED'):
            PaymentGatewayService.cancel_subscription(payment.user, immediate=True)

        return Response({'status': 'processed', 'payment_status': payment.status}, status=status.HTTP_200_OK)



class PasswordResetRequestAPIView(APIView):
    """
    Endpoint público para solicitação de redefinição de senha via e-mail.
    Gera UID codificado em base64 e token criptográfico temporário do Django.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request, *args, **kwargs):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email'].strip()

        user = User.objects.filter(email__iexact=email, is_active=True).first()
        response_payload = {
            'detail': 'Se o e-mail informado estiver cadastrado, você receberá as instruções para redefinir sua senha.'
        }

        if user:
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)

            subject = 'Recuperação de Senha — InWallet'
            message = (
                f'Olá, {user.first_name or user.username}.\n\n'
                f'Recebemos uma solicitação para redefinir a senha da sua conta no InWallet.\n'
                f'Utilize os códigos abaixo no aplicativo para criar uma nova senha:\n\n'
                f'Código de Identificação (UID): {uid}\n'
                f'Token de Segurança: {token}\n\n'
                f'Se você não solicitou esta alteração, ignore este e-mail com segurança.'
            )
            send_mail(
                subject=subject,
                message=message,
                from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@inwallet.app'),
                recipient_list=[user.email],
                fail_silently=True,
            )

            if settings.DEBUG:
                response_payload['debug_reset'] = {
                    'uid': uid,
                    'token': token,
                }

        return Response(response_payload, status=status.HTTP_200_OK)


class PasswordResetConfirmAPIView(APIView):
    """
    Endpoint público para confirmar a redefinição de senha utilizando UID e Token.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request, *args, **kwargs):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        uid = serializer.validated_data['uid'].strip()
        token = serializer.validated_data['token'].strip()
        new_password = serializer.validated_data['new_password']

        try:
            user_id = force_str(urlsafe_base64_decode(uid))
            user = User.objects.get(pk=user_id, is_active=True)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            user = None

        if user is None or not default_token_generator.check_token(user, token):
            return Response(
                {'detail': 'Código ou token de recuperação inválido ou expirado.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            validate_password(new_password, user=user)
        except DjangoValidationError as exc:
            return Response(
                {'new_password': list(exc.messages)},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user.set_password(new_password)
        user.save()
        return Response(
            {'detail': 'Sua senha foi redefinida com sucesso.'},
            status=status.HTTP_200_OK,
        )


class PasswordChangeAPIView(APIView):
    """
    Endpoint autenticado para alteração de senha pelo próprio titular da conta.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, *args, **kwargs):
        serializer = PasswordChangeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = request.user
        old_password = serializer.validated_data['old_password']
        new_password = serializer.validated_data['new_password']

        if not user.check_password(old_password):
            return Response(
                {'old_password': ['A senha atual informada está incorreta.']},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            validate_password(new_password, user=user)
        except DjangoValidationError as exc:
            return Response(
                {'new_password': list(exc.messages)},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user.set_password(new_password)
        user.save()
        return Response(
            {'detail': 'Senha alterada com sucesso.'},
            status=status.HTTP_200_OK,
        )



