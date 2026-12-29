from decimal import Decimal
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase
from rest_framework import status

from wallet.models import Account, Category, Transaction, Budget

User = get_user_model()


class UserAPITests(APITestCase):
    def test_user_registration_api(self):
        url = '/accounts/api/v1/auth/register/'
        payload = {
            'username': 'newuser',
            'email': 'newuser@example.com',
            'password': 'SecurePassword123!',
            'first_name': 'New',
            'last_name': 'User'
        }
        response = self.client.post(url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(User.objects.filter(username='newuser').exists())

    def test_jwt_token_obtain(self):
        User.objects.create_user(
            username='authuser',
            email='auth@example.com',
            password='MyPassword123!'
        )
        url = '/accounts/api/v1/auth/token/'
        payload = {
            'username': 'authuser',
            'password': 'MyPassword123!'
        }
        response = self.client.post(url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('access', response.data)
        self.assertIn('refresh', response.data)

    def test_delete_account_requires_authentication(self):
        response = self.client.delete('/api/v1/auth/account/')
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_delete_account_cascades_all_financial_records(self):
        user = User.objects.create_user(
            username='delete_me',
            email='deleteme@example.com',
            password='MyPassword123!'
        )
        other_user = User.objects.create_user(
            username='keep_me',
            email='keepme@example.com',
            password='MyPassword123!'
        )

        acc = Account.objects.create(user=user, name='Nubank', balance=Decimal('1200.00'))
        cat = Category.objects.create(user=user, name='Alimentação', type='expense')
        Budget.objects.create(user=user, category=cat, amount=Decimal('500.00'))
        Transaction.objects.create(
            user=user,
            account=acc,
            category=cat,
            type='expense',
            amount=Decimal('85.50'),
            date=timezone.now().date(),
            description='Supermercado'
        )

        other_acc = Account.objects.create(user=other_user, name='Itaú', balance=Decimal('300.00'))

        self.client.force_authenticate(user=user)
        response = self.client.delete('/api/v1/auth/account/')
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

        self.assertFalse(User.objects.filter(pk=user.pk).exists())
        self.assertEqual(Account.objects.filter(user_id=user.pk).count(), 0)
        self.assertEqual(Category.objects.filter(user_id=user.pk).count(), 0)
        self.assertEqual(Transaction.objects.filter(user_id=user.pk).count(), 0)
        self.assertEqual(Budget.objects.filter(user_id=user.pk).count(), 0)

        # Garante que dados de outros usuários permanecem intactos
        self.assertTrue(User.objects.filter(pk=other_user.pk).exists())
        self.assertTrue(Account.objects.filter(pk=other_acc.pk).exists())

    def test_upgrade_plan_endpoint(self):
        user = User.objects.create_user(
            username='upgrade_user',
            email='upgrade@example.com',
            password='MyPassword123!'
        )
        self.assertFalse(user.profile.is_pro)
        self.client.force_authenticate(user=user)

        response = self.client.post(
            '/accounts/api/v1/auth/subscription/upgrade/',
            {'period': 'yearly'},
            format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        user.profile.refresh_from_db()
        self.assertTrue(user.profile.is_pro)
        self.assertEqual(user.profile.plan, 'pro')
        self.assertEqual(user.profile.billing_cycle, 'yearly')
        self.assertFalse(user.profile.cancel_at_period_end)
        self.assertIsNotNone(user.profile.plan_expires_at)

    def test_password_reset_flow_and_invalid_token(self):
        from django.contrib.auth.tokens import default_token_generator
        from django.utils.encoding import force_bytes
        from django.utils.http import urlsafe_base64_encode

        user = User.objects.create_user(
            username='reset_user',
            email='reset@example.com',
            password='OldPassword123!'
        )

        # 1. Solicita recuperação por e-mail
        req_res = self.client.post(
            '/accounts/api/v1/auth/password-reset/',
            {'email': 'reset@example.com'},
            format='json'
        )
        self.assertEqual(req_res.status_code, status.HTTP_200_OK)

        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)

        # 2. Tenta confirmar com token inválido
        bad_res = self.client.post(
            '/accounts/api/v1/auth/password-reset/confirm/',
            {
                'uid': uid,
                'token': 'invalid-token-123',
                'new_password': 'NewStrongPassword456!'
            },
            format='json'
        )
        self.assertEqual(bad_res.status_code, status.HTTP_400_BAD_REQUEST)

        # 3. Confirma com UID e Token válidos
        ok_res = self.client.post(
            '/accounts/api/v1/auth/password-reset/confirm/',
            {
                'uid': uid,
                'token': token,
                'new_password': 'NewStrongPassword456!'
            },
            format='json'
        )
        self.assertEqual(ok_res.status_code, status.HTTP_200_OK)
        user.refresh_from_db()
        self.assertTrue(user.check_password('NewStrongPassword456!'))

    def test_password_change_authenticated(self):
        user = User.objects.create_user(
            username='change_pwd_user',
            email='changepwd@example.com',
            password='CurrentPassword123!'
        )
        self.client.force_authenticate(user=user)

        # Senha atual incorreta deve falhar com 400
        wrong_res = self.client.post(
            '/accounts/api/v1/auth/password-change/',
            {
                'old_password': 'WrongPassword000!',
                'new_password': 'UpdatedPassword789!'
            },
            format='json'
        )
        self.assertEqual(wrong_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Senha atual correta deve atualizar a senha com 200
        ok_res = self.client.post(
            '/accounts/api/v1/auth/password-change/',
            {
                'old_password': 'CurrentPassword123!',
                'new_password': 'UpdatedPassword789!'
            },
            format='json'
        )
        self.assertEqual(ok_res.status_code, status.HTTP_200_OK)
        user.refresh_from_db()
        self.assertTrue(user.check_password('UpdatedPassword789!'))

    def test_subscription_pix_checkout_and_webhook_confirmation(self):
        user = User.objects.create_user(
            username='pix_user',
            email='pix@example.com',
            password='MyPassword123!'
        )
        self.client.force_authenticate(user=user)

        # 1. Cria checkout Pix Anual
        checkout_res = self.client.post(
            '/accounts/api/v1/auth/subscription/checkout/',
            {'period': 'yearly', 'payment_method': 'pix'},
            format='json'
        )
        self.assertEqual(checkout_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(checkout_res.data['status'], 'pending')
        self.assertIn('000201', checkout_res.data['pix_payload'])
        external_id = checkout_res.data['external_id']

        # 2. Webhook confirma o pagamento de forma assíncrona (validando token de segurança)
        from django.test import override_settings
        self.client.force_authenticate(user=None)
        with override_settings(PAYMENT_WEBHOOK_SECRET='segredo_teste_123'):
            bad_webhook = self.client.post(
                '/accounts/api/v1/auth/subscription/webhook/',
                {'event': 'PAYMENT_CONFIRMED', 'external_id': external_id},
                HTTP_X_WEBHOOK_TOKEN='token_invalido',
                format='json',
            )
            self.assertEqual(bad_webhook.status_code, status.HTTP_403_FORBIDDEN)

            webhook_res = self.client.post(
                '/accounts/api/v1/auth/subscription/webhook/',
                {'event': 'PAYMENT_CONFIRMED', 'external_id': external_id},
                HTTP_X_WEBHOOK_TOKEN='segredo_teste_123',
                format='json',
            )
        self.assertEqual(webhook_res.status_code, status.HTTP_200_OK)
        self.assertEqual(webhook_res.data['payment_status'], 'paid')

        user.profile.refresh_from_db()
        self.assertTrue(user.profile.is_pro)
        self.assertEqual(user.profile.plan, 'pro')
        self.assertEqual(user.profile.billing_cycle, 'yearly')
        self.assertFalse(user.profile.cancel_at_period_end)

    def test_subscription_change_plan_and_cancel(self):
        user = User.objects.create_user(
            username='sub_manage_user',
            email='submanage@example.com',
            password='MyPassword123!'
        )
        self.client.force_authenticate(user=user)

        # 1. Ativa PRO Anual
        self.client.post('/accounts/api/v1/auth/subscription/upgrade/', {'period': 'yearly'}, format='json')
        user.profile.refresh_from_db()
        self.assertEqual(user.profile.billing_cycle, 'yearly')

        # 2. Troca ciclo para Mensal
        change_res = self.client.post(
            '/accounts/api/v1/auth/subscription/change-plan/',
            {'period': 'monthly'},
            format='json',
        )
        self.assertEqual(change_res.status_code, status.HTTP_200_OK)
        self.assertEqual(change_res.data['billing_cycle'], 'monthly')

        # 3. Cancela ao final do período (mantém PRO ativo até expirar)
        cancel_res = self.client.post(
            '/accounts/api/v1/auth/subscription/cancel/',
            {'immediate': False},
            format='json',
        )
        self.assertEqual(cancel_res.status_code, status.HTTP_200_OK)
        self.assertTrue(cancel_res.data['cancel_at_period_end'])
        self.assertTrue(cancel_res.data['is_pro'])

        # 4. Encerra imediatamente (volta para Free)
        cancel_now_res = self.client.post(
            '/accounts/api/v1/auth/subscription/cancel/',
            {'immediate': True},
            format='json',
        )
        self.assertEqual(cancel_now_res.status_code, status.HTTP_200_OK)
        self.assertEqual(cancel_now_res.data['plan'], 'free')
        self.assertFalse(cancel_now_res.data['is_pro'])

    def test_stripe_checkout_and_signed_webhook_lifecycle(self):
        import hashlib
        import hmac
        import json
        import time
        from unittest.mock import patch, MagicMock
        from django.test import override_settings

        user = User.objects.create_user(
            username='stripe_user',
            email='stripe@example.com',
            password='MyPassword123!',
        )
        self.client.force_authenticate(user=user)

        fake_stripe_resp = MagicMock()
        fake_stripe_resp.read.return_value = json.dumps({
            'id': 'cs_test_123456',
            'url': 'https://checkout.stripe.com/c/pay/cs_test_123456',
        }).encode('utf-8')
        fake_stripe_resp.__enter__.return_value = fake_stripe_resp

        with override_settings(
            STRIPE_SECRET_KEY='sk_test_fake_key',
            STRIPE_WEBHOOK_SECRET='whsec_test_secret',
        ):
            with patch('urllib.request.urlopen', return_value=fake_stripe_resp):
                checkout_res = self.client.post(
                    '/accounts/api/v1/auth/subscription/checkout/',
                    {'period': 'monthly', 'payment_method': 'stripe'},
                    format='json',
                )

            self.assertEqual(checkout_res.status_code, status.HTTP_201_CREATED)
            self.assertEqual(
                checkout_res.data['checkout_url'],
                'https://checkout.stripe.com/c/pay/cs_test_123456',
            )
            external_id = checkout_res.data['external_id']

            # Webhook Stripe com assinatura HMAC-SHA256 válida
            self.client.force_authenticate(user=None)
            event_payload = {
                'type': 'checkout.session.completed',
                'data': {
                    'object': {
                        'id': 'cs_test_123456',
                        'client_reference_id': external_id,
                        'metadata': {'external_id': external_id},
                    }
                },
            }
            raw_body = json.dumps(event_payload).encode('utf-8')
            ts = str(int(time.time()))
            sig = hmac.new(
                b'whsec_test_secret',
                f"{ts}.".encode('utf-8') + raw_body,
                hashlib.sha256,
            ).hexdigest()

            bad_res = self.client.generic(
                'POST',
                '/accounts/api/v1/auth/subscription/webhook/',
                raw_body,
                content_type='application/json',
                HTTP_STRIPE_SIGNATURE=f't={ts},v1=assinatura_invalida',
            )
            self.assertEqual(bad_res.status_code, status.HTTP_403_FORBIDDEN)

            ok_res = self.client.generic(
                'POST',
                '/accounts/api/v1/auth/subscription/webhook/',
                raw_body,
                content_type='application/json',
                HTTP_STRIPE_SIGNATURE=f't={ts},v1={sig}',
            )
            self.assertEqual(ok_res.status_code, status.HTTP_200_OK)
            user.profile.refresh_from_db()
            self.assertTrue(user.profile.is_pro)
            self.assertEqual(user.profile.billing_cycle, 'monthly')

    def test_production_blocks_simulated_billing_and_raw_cards(self):
        from django.test import override_settings

        user = User.objects.create_user(
            username='prod_guard_user',
            email='prodguard@example.com',
            password='MyPassword123!',
        )
        self.client.force_authenticate(user=user)

        with override_settings(ALLOW_SIMULATED_BILLING=False):
            up_res = self.client.post(
                '/accounts/api/v1/auth/subscription/upgrade/',
                {'period': 'yearly'},
                format='json',
            )
            self.assertEqual(up_res.status_code, status.HTTP_403_FORBIDDEN)

            card_res = self.client.post(
                '/accounts/api/v1/auth/subscription/checkout/',
                {
                    'period': 'monthly',
                    'payment_method': 'credit_card',
                    'card': {'number': '4242424242424242', 'holder_name': 'TEST', 'expiry': '12/30', 'cvv': '123'},
                },
                format='json',
            )
            self.assertEqual(card_res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_jwt_refresh_token_blacklist_prevents_reuse(self):
        User.objects.create_user(
            username='jwt_rot_user',
            email='jwtrot@example.com',
            password='MyPassword123!',
        )
        login_res = self.client.post(
            '/accounts/api/v1/auth/token/',
            {'username': 'jwt_rot_user', 'password': 'MyPassword123!'},
            format='json',
        )
        old_refresh = login_res.data['refresh']

        first_refresh = self.client.post(
            '/accounts/api/v1/auth/token/refresh/',
            {'refresh': old_refresh},
            format='json',
        )
        self.assertEqual(first_refresh.status_code, status.HTTP_200_OK)

        # Reutilizar o refresh token antigo deve falhar com 401 (blacklist ativo)
        reused_refresh = self.client.post(
            '/accounts/api/v1/auth/token/refresh/',
            {'refresh': old_refresh},
            format='json',
        )
        self.assertEqual(reused_refresh.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_public_play_store_legal_pages_are_accessible(self):
        for path in ('/privacy-policy/', '/terms-of-service/', '/account-deletion/'):
            res = self.client.get(path)
            self.assertEqual(res.status_code, status.HTTP_200_OK)





