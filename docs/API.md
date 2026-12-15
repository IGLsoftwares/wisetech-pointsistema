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

## Endpoints das Fases 2 a 7

| Módulo | Rotas principais | Permissões |
|---|---|---|
| Cadastros | `GET/POST /departments`, `PATCH /departments/:id`, idem `/positions` | employees.read / employees.write |
| Colaboradores | `GET/POST /employees`, `GET/PATCH /employees/:id`, `GET /employees/:id/summary`, `GET /employees/:id/history`, `POST /employees/:id/deactivate`, `/reactivate`, `/schedule` | employees.*, schedules.write |
| Jornadas | `GET/POST /schedules`, `GET/PATCH /schedules/:id`, `POST /schedules/:id/versions` | schedules.* |
| Controle de ponto | `GET /attendance/days`, `GET /attendance/month`, `GET /attendance/days/:employeeId/:date`, `POST /attendance/adjustments`, `POST /attendance/adjustments/:id/revoke`, `POST /attendance/recalculate` | attendance.* |
| Dashboard | `GET /dashboard?from&to&departmentId` | dashboard.view |
| Ocorrências | `GET/POST /occurrences`, `GET /occurrences/:id`, `POST /occurrences/:id/justifications` (multipart), `GET /occurrences/:id/justifications/:jid/attachment`, `POST /occurrences/:id/review` | absences.*, documents.read |
| Banco de horas | `GET /overtime`, `POST /overtime/:id/review`, `GET /time-bank/balances`, `GET /time-bank/:employeeId/statement`, `POST /time-bank/transactions`, `POST /time-bank/transactions/:id/reverse` | timebank.* |
| Relatórios | `GET /reports`, `GET /reports/:type/preview`, `GET /reports/:type/export?format=pdf\|xlsx\|csv` | reports.generate |
| Importações | `GET /imports`, `GET /imports/:id`, `GET /imports/:id/items`, `POST /imports/upload`, `POST /imports/:id/validate`, `/confirm`, `/cancel` | imports.* |
| Equipamentos | `GET/POST /devices`, `GET/PATCH /devices/:id`, `POST /devices/:id/test`, `/sync`, `/reprocess`, `/push-token`, `GET /devices/:id/events`, `/sync-logs`; `POST /device-push/:id/:token` (público, token do equipamento) | devices.* |
| Configurações | `PUT /settings/labor-rules`, `GET/PUT /settings/retention`, `POST /settings/retention/purge` | settings.* |

Novos códigos de erro: `INVALID_CPF`, `LABOR_RULES` (jornada fora dos parâmetros 5x2), `CLASSIFICATION_REQUIRED`, `TIME_BANK_NOT_ENABLED`, `SYNC_FAILED`, `SYNC_UNSUPPORTED`.
