# Guia de Deploy em Produção — InWallet

Este guia descreve o passo a passo para publicar o **Backend (Django + DRF + PostgreSQL)** e o **Frontend (React Native / Expo SDK 58 Web & Mobile)** em produção.

---

## 1. Variáveis de Ambiente Obrigatórias (Backend)

Crie um arquivo `.env` na raiz do servidor (ou configure no painel do provedor Cloud) baseado no `.env.example`:

```env
SECRET_KEY=gere-uma-chave-forte-de-50-caracteres-aleatorios
DEBUG=False
ALLOWED_HOSTS=api.seudominio.com.br,localhost,127.0.0.1
SECURE_SSL_REDIRECT=True
CORS_ALLOWED_ORIGINS=https://app.seudominio.com.br

# Banco de Dados PostgreSQL (Opção A: URL única para Render/Railway/Fly.io)
DATABASE_URL=postgres://usuario:senha@host:5432/inwallet

# Banco de Dados PostgreSQL (Opção B: Variáveis separadas para Docker Compose)
DB_NAME=inwallet
DB_USER=inwallet
DB_PASS=senha_forte_postgres
DB_HOST=db
DB_PORT=5432

# Gateway de Pagamento, Stripe & Pix EMV
ALLOW_SIMULATED_BILLING=False
PAYMENT_WEBHOOK_SECRET=segredo_webhook_asaas_ou_interno
STRIPE_SECRET_KEY=sk_live_sua_chave_stripe
STRIPE_WEBHOOK_SECRET=whsec_seu_segredo_webhook_stripe
STRIPE_PRICE_ID_MONTHLY=price_1Us3mn3HkP0QvnNQvscrLjHc
STRIPE_PRICE_ID_YEARLY=price_1Us3mq3HkP0QvnNQwwoHpS2m
FRONTEND_WEB_URL=https://app.seudominio.com.br
PIX_MERCHANT_KEY=sua_chave_pix@dominio.com.br
PIX_MERCHANT_CITY=SAO PAULO

# E-mail Transacional (Recuperação de Senha)
EMAIL_HOST=smtp.resend.com
EMAIL_PORT=587
EMAIL_HOST_USER=resend
EMAIL_HOST_PASSWORD=re_sua_api_key
EMAIL_USE_TLS=True
DEFAULT_FROM_EMAIL=InWallet <noreply@seudominio.com.br>
```

---

## 2. Deploy Rápido no Render (Blueprint `render.yaml`)

O projeto inclui [`render.yaml`](../render.yaml) pronto para subir o **Backend Docker** + **PostgreSQL gerenciado** com HTTPS automático:

1. Acesse [dashboard.render.com](https://dashboard.render.com) → **New +** → **Blueprint**.
2. Conecte o repositório `Samueljonas/InWallet` e selecione a branch desejada.
3. O Render cria automaticamente `inwallet-db` (PostgreSQL), `inwallet-api` (Docker), `DATABASE_URL` e `SECRET_KEY`.
4. Preencha as variáveis opcionais solicitadas (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `FRONTEND_WEB_URL`, SMTP) e clique em **Apply**.
5. Teste a API no ar em `https://inwallet-api.onrender.com/api/v1/health/` e as páginas legais em `/privacy-policy/` e `/account-deletion/`.

> **Dica para Play Store:** o plano Free do Render hiberna após 15 minutos sem tráfego. Antes de iniciar o Teste Fechado na Google Play, faça upgrade do Web Service para o plano **Starter**.

---

## 3. Deploy com Docker & Docker Compose (VPS / Cloud)

O projeto já conta com [`Dockerfile`](../Dockerfile), [`docker-compose.yml`](../docker-compose.yml) e [`.dockerignore`](../.dockerignore) configurados com:
- Usuário não-root (`appuser`)
- Coleta automática de estáticos (`WhiteNoise`)
- Migrações automáticas na inicialização (`python manage.py migrate --noinput`)
- Servidor WSGI de produção (`gunicorn` com 3 workers)
- Healthcheck nativo em `GET /api/v1/health/`

### Comandos para subir em produção:

```bash
# 1. Construir e iniciar os containers em background
docker compose up -d --build

# 2. Verificar a saúde da API e do banco
curl http://localhost:8000/api/v1/health/
# Resposta esperada: {"status":"ok","database":"connected","service":"inwallet-api","version":"1.0.0"}

# 3. (Opcional) Criar superusuário administrativo
docker compose exec backend python manage.py createsuperuser
```

---

## 3. Deploy do Frontend Web (Vercel / Netlify / Cloudflare Pages)

Para gerar o bundle estático otimizado do **Expo Web**:

```bash
cd frontend
EXPO_PUBLIC_API_URL=https://api.seudominio.com.br npx expo export --platform web
```

O diretório `frontend/dist` conterá os arquivos estáticos prontos para publicação em qualquer CDN.

---

## 4. Build Nativo Android & iOS (Expo Application Services - EAS)

```bash
cd frontend
npm install -g eas-cli
eas login
eas build:configure

# Gerar APK / AAB para Google Play Store
EXPO_PUBLIC_API_URL=https://api.seudominio.com.br eas build --platform android

# Gerar IPA para Apple App Store
EXPO_PUBLIC_API_URL=https://api.seudominio.com.br eas build --platform ios
```

