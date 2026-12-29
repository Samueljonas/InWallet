---
description: Diretrizes de engenharia, arquitetura, design system e agentes especializados do projeto InWallet.
---

# InWallet — Workspace Agent Rules

Este repositório contém a plataforma **InWallet**: backend REST em **Django + DRF + SimpleJWT** (`inwallet/`, `wallet/`, `users/`) e aplicativo multiplataforma em **React Native + Expo + TypeScript** (`frontend/`).

## Invariantes de Arquitetura

1. **Backend (Service Layer & SOLID)**
   - Toda mutação de saldo financeiro deve passar por `wallet/services/transaction_service.py` (`TransactionService`) dentro de `@db_transaction.atomic` com `select_for_update()`. Nunca alterar `Account.balance` diretamente em views, serializers ou signals.
   - Usar sempre `Decimal` para valores monetários — nunca `float`.
   - Novos tipos de transação devem estender `BaseTransactionStrategy` em `wallet/services/strategies.py` e ser registrados em `TransactionStrategyFactory`.
   - Consultas de dashboard e importação devem evitar N+1 queries (`select_related`, agregações condicionais `Sum(Case(When(...)))` e pré-carregamento em `set`).

2. **Mobile & Design System (Neutral Industrial)**
   - Todas as cores devem vir de `frontend/src/theme.ts` via `useTheme()` ou `createThemedStyles()`. Não usar códigos hex/rgba hardcoded em telas ou modais (inclusive usar `colors.backdrop` para overlays).
   - Estética oficial: **clean, suave, neutra e industrial** (grafite/zinco/aço/concreto no dark; pedra/gesso/ardósia suave no light), com bordas finas, sombras sutis e semântica contida (verde sálvia industrial para receitas, terracota/vermelho fosco para despesas).
   - Tokens JWT no mobile devem ser persistidos exclusivamente via `expo-secure-store` (`frontend/src/api/client.ts`), nunca em `AsyncStorage` em dispositivos nativos.

3. **Verificação Obrigatória**
   - Backend: `.venv/bin/pytest` e `.venv/bin/python manage.py check`
   - Mobile: `cd frontend && npx tsc --noEmit`

## Agentes Especializados do Projeto

Ative o skill correspondente em `.agents/skills/` conforme a demanda:

- **`backend-ledger-engineer`**: alterações em modelos, serviços financeiros, importação OFX/CSV, serializers e testes Django.
- **`mobile-ui-ux-designer`**: criação/refatoração de telas, componentes, tema Neutral Industrial, acessibilidade e UX mobile/web.
- **`security-payments-auditor`**: revisão de autenticação JWT, SecureStore, permissões PRO, checkout Pix EMVCo e LGPD.
- **`qa-release-checker`**: validação completa pré-commit/release (testes, typecheck, checagem de cores hardcoded e Docker).
- **`git-commit-pr-manager`**: padronização de commits (Conventional Commits), organização de commits atômicos, branches e templates de Pull Request.
