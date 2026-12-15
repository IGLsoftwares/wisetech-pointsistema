# WiseTech Point — API REST

- Base: `/api/v1`
- Documentação interativa (Swagger/OpenAPI): `/api/docs` — JSON em `/api/docs/openapi.json`.
- Autenticação: `Authorization: Bearer <token de acesso>`; o refresh token trafega somente no cookie `wtp_rt`.
- Erros: `{ statusCode, error, message, code?, details?, path, timestamp }`.
- Paginação: `?page=1&pageSize=20` → `{ data: [...], meta: { page, pageSize, total, totalPages } }`.

## Endpoints da Fase 1

| Método | Rota | Permissão | Descrição |
|---|---|---|---|
| GET | `/health` | pública | Saúde da API e do banco |
| POST | `/auth/login` | pública | Login (limite 10/min por IP) |
| POST | `/auth/refresh` | cookie | Renova o token de acesso (rotação) |
| POST | `/auth/logout` | autenticado | Encerra a sessão atual |
| GET | `/auth/me` | autenticado | Usuário, perfil, permissões e empresa |
| POST | `/auth/forgot-password` | pública | Solicita link de redefinição (resposta sempre igual) |
| POST | `/auth/reset-password` | pública | Redefine a senha com o token |
| POST | `/auth/change-password` | autenticado | Troca a própria senha |
| GET | `/auth/sessions` | autenticado | Sessões ativas do usuário |
| DELETE | `/auth/sessions/:id` | autenticado | Encerra uma sessão própria |
| DELETE | `/auth/sessions` | autenticado | Encerra as outras sessões |
| GET | `/users` | users.read | Lista (search, status, roleCode, paginação) |
| GET | `/users/roles` | users.read | Perfis e permissões |
| GET | `/users/:id` | users.read | Detalhe |
| POST | `/users` | users.manage | Cria (troca de senha obrigatória) |
| PATCH | `/users/:id` | users.manage | Nome, perfil, situação, justificativa |
| POST | `/users/:id/reset-password` | users.manage | Senha temporária |
| POST | `/users/:id/unlock` | users.manage | Desbloqueio |
| GET | `/users/:id/sessions` | users.manage | Sessões do usuário |
| DELETE | `/users/:id/sessions` | users.manage | Encerra as sessões do usuário |
| GET | `/users/:id/login-history` | users.manage | Últimas 50 tentativas |
| GET | `/audit-logs` | audit.read | Trilha (action, entity, entityId, userId, from, to) |
| GET | `/audit-logs/facets` | audit.read | Valores para filtros |
| GET | `/settings` | settings.read | Empresa e políticas de segurança |
| PUT | `/settings/company` | settings.manage | Nome, razão social, CNPJ, fuso horário |
| GET | `/notifications` | autenticado | Notificações e contagem de não lidas |
| PATCH | `/notifications/:id/read` | autenticado | Marca como lida |
| POST | `/notifications/read-all` | autenticado | Marca todas como lidas |

## Códigos de erro relevantes

| `code` | Situação |
|---|---|
| `INVALID_CREDENTIALS` | E-mail ou senha inválidos |
| `ACCOUNT_LOCKED` (423) | Bloqueio por tentativas excessivas |
| `TOKEN_INVALID` | Token de acesso expirado/inválido (o cliente deve renovar) |
| `SESSION_INVALID`, `SESSION_IDLE` | Sessão encerrada, expirada ou reutilização detectada |
| `PASSWORD_CHANGE_REQUIRED` | Troca de senha obrigatória pendente |
| `WEAK_PASSWORD` | Senha fora da política |
| `RESET_TOKEN_INVALID` | Link de redefinição inválido, usado ou expirado |
| `FORBIDDEN` | Sem permissão |
| `VALIDATION_ERROR` | Dados inválidos (`details` por campo) |
| `DUPLICATE`, `EMAIL_IN_USE` | Registro duplicado |
| `SELF_CHANGE`, `LAST_ADMIN` | Proteções de gestão de usuários |
| `IMMUTABLE` | Tentativa de alterar registro protegido |
