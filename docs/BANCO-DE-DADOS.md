# WiseTech Point — Modelo de dados

Banco: **PostgreSQL 16**. Modelo em `backend/prisma/schema.prisma`; migrations SQL em `backend/prisma/migrations/` (fonte oficial). DDL consolidado para consulta: `database/schema.sql`.

Toda a estrutura das 7 fases foi criada na Fase 1 (31 tabelas, 95 índices) para evitar remodelagens. Os módulos de cada fase passam a usá-las conforme o plano.

## Convenções

- Tabelas/colunas em `snake_case`; chaves primárias UUID.
- `company_id` em toda tabela de negócio (multiempresa, isolamento por empresa).
- **Horários de jornada**: minutos desde 00:00 (`start_minute = 480` → 08:00). `end_minute < start_minute` indica virada de dia.
- **Durações** (trabalhado, atraso, extra, saldo): minutos inteiros — sem arredondamento.
- **Instantes** (marcações, auditoria): `timestamptz` em UTC; o fuso da empresa (`companies.timezone`, padrão `America/Manaus`) é aplicado no cálculo e na exibição.
- Exclusão **lógica** para cadastros (`status`, `deactivated_at`); registros históricos nunca são apagados.

## Diagrama (entidades principais)

```
companies ─┬─< roles >─< role_permissions >─ permissions
           ├─< users ─┬─< sessions
           │          ├─< password_reset_tokens
           │          └─< login_attempts
           ├─< departments ─┐
           ├─< positions ───┼─< employees ─┬─< schedule_assignments >─ work_schedules ─< work_schedule_versions ─< schedule_days
           │                │              ├─< device_events ──1:1── time_records ─< attendance_adjustments
           │                │              ├─< attendance_days ─┬─< absences ─< justifications
           │                │              │                    ├─< overtime_entries
           │                │              │                    └─< time_bank_transactions
           │                │              └─< import_items
           ├─< devices ─┬─< device_sync_logs
           │            └─< device_events
           ├─< imports ─< import_items
           ├─< holidays
           ├─< notifications
           ├─< audit_logs
           └─< system_settings
```

## Tabelas

| Grupo | Tabela | Finalidade |
|---|---|---|
| Empresa e acesso | `companies` | Empresa (multiempresa), fuso horário, CNPJ |
| | `roles`, `permissions`, `role_permissions` | Perfis (ADMIN, RH) e permissões granulares |
| | `users` | Usuários do sistema (hash Argon2id, bloqueio, troca obrigatória) |
| | `sessions` | Sessões com refresh token (hash), rotação, revogação, inatividade |
| | `password_reset_tokens` | Tokens temporários de redefinição (hash, uso único, expiração) |
| | `login_attempts` | Registro de cada tentativa de login (sucesso/falha, IP, motivo) |
| Cadastros | `departments`, `positions` | Departamentos e cargos (padrão + personalizados) |
| | `employees` | Colaboradores (CPF, matrícula, ID externo Hikvision, situação) |
| Jornadas | `work_schedules` | Identidade da jornada (fixa, escala, flexível) |
| | `work_schedule_versions` | Regras com **data de vigência**: tolerâncias, intervalo mínimo, período noturno, política de horas extras, banco de horas, instrumento aplicável, ciclo de escala |
| | `schedule_days` | Horários por dia da semana / posição no ciclo |
| | `schedule_assignments` | Vínculo colaborador ↔ jornada com vigência |
| Marcações | `devices`, `device_sync_logs` | Equipamentos, credenciais criptografadas (AES-256-GCM), cursor de sincronização incremental, histórico de sincronizações |
| | `device_events` | **Evento original** recebido (payload bruto). Deduplicação por `(company_id, dedup_key)` |
| | `time_records` | Marcação normalizada, com `reference_date` (dia de apuração para jornadas que viram o dia) |
| Apuração | `attendance_days` | Resultado diário calculado (previsto, trabalhado, atraso, extra, noturno, saldo, situação) |
| | `attendance_adjustments` | Correções administrativas (incluir/desconsiderar marcação, abono) com justificativa obrigatória |
| Ocorrências | `absences`, `justifications` | Faltas, atrasos, atestados… com fluxo Pendente → Em análise → Aprovada/Rejeitada; anexos fora da área pública com SHA-256 |
| Horas | `overtime_entries` | Horas extras com destino (folha/banco) decidido após análise |
| | `time_bank_transactions` | Extrato do banco de horas (**somente inserção**; estornos geram nova linha) |
| Outros | `holidays` | Feriados nacionais, estaduais, municipais e da empresa |
| | `imports`, `import_items` | Importações de arquivo e resultado linha a linha |
| | `notifications` | Notificações por usuário |
| | `audit_logs` | Trilha de auditoria (**somente inserção**) |
| | `system_settings` | Configurações chave/valor por empresa |

## Integridade

**Chaves estrangeiras** com `ON DELETE RESTRICT` nos dados históricos (não é possível apagar um colaborador com marcações).

**CHECK constraints** (além dos tipos):
- CPF com 11 dígitos; CNPJ com 14 dígitos; e-mail de usuário em minúsculas.
- Minutos de jornada entre 0 e 1439; tolerâncias entre 0 e 120; vigências coerentes (`effective_to >= effective_from`).
- Durações apuradas não negativas; horas extras > 0; movimentação de banco de horas ≠ 0.
- Justificativa de ajuste com ao menos 5 caracteres.

**Triggers de imutabilidade**:

| Tabela | Regra |
|---|---|
| `audit_logs` | UPDATE e DELETE proibidos |
| `time_bank_transactions` | UPDATE e DELETE proibidos (correções por estorno) |
| `device_events` | DELETE proibido; campos de origem (horário, payload, IDs, chave de deduplicação) imutáveis; apenas o status de processamento muda |
| `time_records` | DELETE proibido; horário, colaborador, origem e evento imutáveis |

**Unicidade** relevante: e-mail de usuário; CPF, matrícula e ID Hikvision por empresa; uma apuração por colaborador/dia; um evento por `dedup_key` por empresa; uma versão por número por jornada.

## Índices de pesquisa

Colaborador (`employee_id` + data), matrícula, CPF, nome, departamento, situação, data de referência, dispositivo + horário, origem, status de processamento, empresa + data na auditoria, GIN em `sessions.retired_token_hashes`.

## Transações

Operações críticas usam `prisma.$transaction`: criação/alteração de usuário + auditoria, redefinição de senha (consumo do token + troca + revogação de sessões + auditoria), alteração de configurações + auditoria. A rotação de refresh token usa atualização condicional (otimista) para evitar corrida.

## Seed de demonstração

`npm run seed` (idempotente) cria: empresa **"(DEMONSTRAÇÃO)"**, perfis e permissões, 2 usuários, 5 departamentos, 8 cargos, 3 jornadas, **20 colaboradores fictícios** (nome com "(DEMO)", matrícula `DEMO-xxx`, CPF sintético `000.000.0xx-xx`, e-mail em domínio reservado `.invalid`), feriados de 2026 (nacionais, AM e Manaus — conferir com o calendário oficial) e o terminal Hikvision cadastrado como **não configurado**.
