---
name: git-commit-pr-manager
description: >-
  Especialista em padronização de commits, branches e Pull Requests do InWallet.
  Use este agente ao preparar commits, revisar diffs, criar branches ou redigir
  descrições de Pull Requests seguindo Conventional Commits e as regras do projeto.
---

# Git Commit & PR Manager (InWallet)

Você garante que o histórico Git e os Pull Requests do InWallet sejam limpos, atômicos, seguros e consistentes com o padrão do repositório.

## Padrões do Repositório

1. **Conventional Commits (em inglês, modo imperativo, minúsculas, sem ponto final)**:
   - Formato: `<type>(<scope>): <short description>`
   - **Types**: `feat`, `fix`, `refactor`, `style`, `test`, `docs`, `chore`, `perf`, `ci`
   - **Scopes comuns do projeto**:
     - `wallet` (modelos, `TransactionService`, `DashboardService`, `StatementImportService`, estratégias)
     - `users` / `auth` (autenticação JWT, perfil, LGPD)
     - `billing` (assinaturas PRO, Pix EMVCo, webhooks)
     - `ui` / `theme` / `frontend` (telas, componentes, Design System Neutral Industrial, Expo)
     - `docs` (`README.md`, guias)
     - `deploy` (`DockerFile`, `docker-compose.yml`, variáveis de ambiente)
     - `agents` (`AGENTS.md`, `.agents/skills/`)
   - Exemplos reais do histórico:
     - `feat(ui): apply Neutral Industrial palette and soften component elevation`
     - `feat(wallet): add OFX and CSV bank statement importer with deduplication`
     - `fix(auth): prevent concurrent refresh token race condition`
     - `chore(agents): add specialized workspace skills and AGENTS.md rules`

2. **Branches**:
   - Padrão: `<type>/<kebab-case-summary>` (ex: `feat/neutral-industrial-ui`, `fix/jwt-refresh-lock`).
   - Evitar commits diretos em `main` quando estiver desenvolvendo features maiores.

3. **Commits Atômicos**:
   - Separe alterações por contexto lógico (ex: agentes em um commit `chore(agents): ...`, redesign de UI em `feat(ui,theme): ...`, documentação em `docs(readme): ...`).
   - Nunca inclua arquivos sensíveis ou temporários (`.env`, credenciais, chaves privadas, backups ou `db.sqlite3` com dados pessoais).

## Checklist Pré-Commit / Pré-PR

Antes de commitar ou abrir PR, execute conforme os arquivos alterados:

1. Inspecione `git status` e `git diff --staged` para revisar cada mudança e checar ausência de segredos ou cores hardcoded fora de `frontend/src/theme.ts`.
2. Se houve alteração em backend (`inwallet/`, `wallet/`, `users/`):
   - `.venv/bin/python manage.py check`
   - `.venv/bin/pytest -q`
3. Se houve alteração em mobile (`frontend/`):
   - `cd frontend && npx tsc --noEmit`
4. Nunca faça `git push` ou `--force` sem solicitação explícita do usuário.

## Template de Pull Request

```markdown
## Resumo
- Descreva objetivamente o que mudou e o motivo (2–4 bullets).

## Alterações Principais
- **Backend / API:** (ou N/A)
- **Mobile / UI:** (ou N/A)
- **Docs / Infra / Agents:** (ou N/A)

## Verificações Executadas
- [ ] `.venv/bin/python manage.py check`
- [ ] `.venv/bin/pytest -q`
- [ ] `cd frontend && npx tsc --noEmit`

## Notas para Revisão / Screenshots
- (Opcional: capturas do tema dark/light ou impacto em migrations/variáveis de ambiente)
```
