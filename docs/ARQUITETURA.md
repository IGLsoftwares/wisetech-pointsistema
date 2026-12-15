# WiseTech Point — Arquitetura

> Sistema de controle de ponto eletrônico da **WiseTech**. Cliente inicial: escritório de advocacia com 20 colaboradores (advogados, estagiários e administrativo). Usuários do sistema: **Administrador** e **RH**.

## 1. Visão geral

```
                    ┌──────────────────────────────────────────────┐
  Navegador ──HTTPS──►  Caddy (web)                                 │
  (React SPA)       │   • TLS automático (Let's Encrypt / CA local) │
                    │   • arquivos estáticos do front-end           │
                    │   • /api/* → proxy reverso                    │
                    └───────────────┬──────────────────────────────┘
                                    │ HTTP (rede interna)
                    ┌───────────────▼──────────────────────────────┐
                    │  API NestJS (api)                             │
                    │  Guards: Throttler → JWT+Sessão → Permissões  │
                    │  Módulos: auth, users, audit, settings, …     │
                    │  Motor de cálculo (Fase 3) — fonte oficial    │
                    │  Device Integration Layer (Fase 6)            │
                    └───────────────┬──────────────────────────────┘
                                    │ Prisma 7 + driver pg
                    ┌───────────────▼──────────────┐   ┌───────────────────┐
                    │ PostgreSQL 16 (db)            │◄──┤ backup (pg_dump)  │
                    │ constraints, índices, triggers│   │ retenção 30 dias  │
                    └──────────────────────────────┘   └───────────────────┘
  Terminal Hikvision ──(ISAPI / Push SDK / HikCentral — Fase 6)──► API
```

## 2. Princípios

| Princípio | Como é aplicado |
|---|---|
| **Back-end é a fonte oficial** | Regras de negócio, permissões e cálculos ficam na API. O front-end valida formulários apenas para experiência do usuário; a API sempre revalida. |
| **Nada de sobrescrever o original** | `device_events` e `time_records` são protegidos por triggers: horário, colaborador e origem nunca mudam e não há exclusão. Correções ficam em `attendance_adjustments`. |
| **Rastreabilidade** | `audit_logs` é somente-inserção (trigger bloqueia UPDATE/DELETE), com valores anteriores/novos, justificativa, IP e dispositivo. |
| **Cálculo em minutos** | Horários de jornada e durações são inteiros (minutos). Instantes são `timestamptz` (UTC); o fuso da empresa é aplicado no cálculo. |
| **Multiempresa** | Toda tabela de negócio tem `company_id`; o `companyId` vem do token (nunca do cliente) e é aplicado em todas as consultas. Testes automatizados verificam o isolamento. |
| **Separação de camadas** | Front-end: `services` (HTTP) ≠ `pages`/`components` (UI) ≠ `schemas` (validação). Back-end: controller (HTTP) → service (regra) → Prisma (dados). |
| **Honestidade de dados** | Nenhum indicador é exibido sem dado real; equipamento aparece como "não configurado" até ser de fato configurado. |

## 3. Stack

| Camada | Tecnologias |
|---|---|
| Front-end | React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router 7, TanStack Query 5, React Hook Form, Zod 4, Recharts, Lucide React |
| Back-end | Node.js 22, NestJS 11, TypeScript, Prisma 7 (driver adapter `pg`), Swagger/OpenAPI, Argon2id, pino (logs JSON) |
| Banco | PostgreSQL 16 |
| Infra | Docker, Docker Compose, Caddy 2 (HTTPS), Mailpit (demonstração), backup com `pg_dump` |
| Testes | Jest + Supertest (API), Vitest + Testing Library (front-end), Playwright (E2E) |

## 4. Estrutura de pastas

```
wisetech-point/
├── backend/                     API NestJS
│   ├── prisma/
│   │   ├── schema.prisma        modelo de dados
│   │   ├── migrations/          migrations SQL versionadas (fonte oficial do banco)
│   │   └── seed.ts              seed de DEMONSTRAÇÃO (dados fictícios)
│   ├── src/
│   │   ├── main.ts / bootstrap.ts / app.module.ts
│   │   ├── config/              validação de variáveis de ambiente (zod)
│   │   ├── common/              decorators, guards, filtros, segurança, paginação
│   │   ├── prisma/              PrismaService
│   │   ├── generated/prisma/    client gerado (não versionado)
│   │   └── modules/
│   │       ├── auth/            login, sessões, refresh, recuperação/troca de senha
│   │       ├── users/           usuários, perfis, sessões, histórico de login
│   │       ├── audit/           trilha de auditoria (somente leitura via API)
│   │       ├── settings/        empresa, fuso horário, políticas
│   │       ├── notifications/   notificações do cabeçalho
│   │       ├── mail/            envio de e-mail (smtp | log | memory)
│   │       └── health/          verificação de saúde
│   │       (Fases 2–7: employees, schedules, attendance, absences, time-bank,
│   │        reports, devices, imports)
│   └── test/                    testes de integração (banco real *_test)
├── frontend/                    SPA React
│   ├── src/
│   │   ├── components/          ui/ (design system), layout/, brand/, forms/
│   │   ├── contexts/            Auth, Theme, Toast
│   │   ├── hooks/               useClock, useDebounce, useLocalStorage
│   │   ├── layouts/             AppLayout (sidebar + cabeçalho), AuthLayout
│   │   ├── lib/                 navegação, rótulos, formatação
│   │   ├── pages/               auth/, users/, audit/, settings/, profile/, system/
│   │   ├── schemas/             schemas Zod dos formulários
│   │   ├── services/            cliente HTTP e serviços por módulo
│   │   └── types/               tipos da API
│   └── e2e/                     roteiro E2E (Playwright)
├── database/
│   ├── schema.sql               DDL completo (referência)
│   └── scripts/                 backup.sh, backup-loop.sh, restore.sh
├── docker/                      Dockerfiles, entrypoint, Caddyfile
├── docs/                        documentação
├── docker-compose.yml           stack de produção
├── docker-compose.demo.yml      override de demonstração (seed + Mailpit)
└── .env.example
```

## 5. Autenticação e autorização

1. `POST /auth/login` valida e-mail/senha (Argon2id). Em sucesso cria uma linha em `sessions` e devolve:
   - **token de acesso** JWT (HS256, 15 min) no corpo — mantido **apenas em memória** no navegador;
   - **refresh token** opaco (48 bytes) em cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`. No banco fica apenas o SHA-256.
2. A cada requisição o `JwtAuthGuard` valida o JWT **e** consulta a sessão no banco (revogada? expirada? inativa há mais de 120 min? usuário ativo?). Encerrar uma sessão ou desativar um usuário tem efeito imediato.
3. `PermissionsGuard` exige as permissões declaradas com `@RequirePermissions(...)`. O front-end só oculta o que o perfil não pode usar.
4. Renovação (`POST /auth/refresh`) com **rotação** e **detecção de reutilização**:
   - token atual → novo cookie;
   - token anterior em até 30 s → corrida entre abas: novo token de acesso, cookie mantido;
   - token anterior após 30 s → resposta perdida (ex.: página recarregada durante a renovação): nova rotação; o sucessor nunca usado é aposentado;
   - token aposentado mais antigo → reutilização: a sessão é encerrada e auditada (`SESSION_REUSE_DETECTED`).
5. Proteção contra força bruta: limite de 10 logins/min por IP (`@nestjs/throttler`) e bloqueio da conta após 5 senhas erradas por 15 min (configuráveis). Respostas idênticas para e-mail inexistente (sem enumeração) e tempo de resposta equivalente.
6. Troca de senha obrigatória: usuários criados pelo administrador (ou com senha temporária) só acessam `/auth/me`, `/auth/change-password` e `/auth/logout` até definirem a própria senha.

### Matriz de permissões padrão

| Permissão | Administrador | RH |
|---|:-:|:-:|
| dashboard.view, employees.read/write, attendance.read/adjust, schedules.read/write | ✔ | ✔ |
| absences.read/write/review, documents.read, timebank.read/write | ✔ | ✔ |
| reports.generate, devices.read, imports.read/execute, settings.read | ✔ | ✔ |
| users.read, users.manage | ✔ | — |
| devices.manage, settings.manage, audit.read | ✔ | — |

A matriz fica no banco (`roles`, `permissions`, `role_permissions`) e pode ser ajustada sem alterar código.

## 6. Tratamento de erros e logs

- Todas as respostas de erro seguem `{ statusCode, error, message, code?, details?, path, timestamp }` com mensagens em português; erros internos não expõem detalhes.
- Erros de validação trazem `details: [{ field, messages }]`, usados pelos formulários para marcar o campo.
- Logs estruturados (pino/JSON) com `x-request-id`, sem `Authorization`, cookies ou senhas (redação automática).

## 7. Decisões e alternativas

| Decisão | Motivo |
|---|---|
| Prisma 7 com driver adapter `pg` | Sem engine nativo em runtime; imagem Alpine enxuta. |
| Versão de jornada (`work_schedule_versions`) | Atende "histórico com data de vigência": recalcular um período antigo usa a regra vigente na época. |
| Triggers de imutabilidade no PostgreSQL | A proteção vale mesmo para acessos fora da API (scripts, consoles). |
| Refresh token em cookie + access token em memória | Mitiga XSS (token de longa duração inacessível a JavaScript) e CSRF (SameSite=Strict + Authorization header). |
| Caddy em vez de Nginx | HTTPS automático (Let's Encrypt) sem scripts extras. |
| React Router 7 | A versão 8 era recente demais no momento da implantação; a v7 tem API consolidada. |
