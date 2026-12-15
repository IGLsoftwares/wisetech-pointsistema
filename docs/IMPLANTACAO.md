# WiseTech Point — Guia de implantação (preliminar)

> Versão preliminar (Fase 1). O guia definitivo, com checklist de conformidade, é entregue na Fase 7. **Não implante com dados reais antes de resolver as pendências de `PENDENCIAS.md` (natureza jurídica, LGPD, regras de jornada).**

## Requisitos do servidor

- Linux x86-64 com Docker 24+ e Docker Compose v2.
- 2 vCPU, 4 GB de RAM, 40 GB de disco (20 colaboradores; com folga para crescimento e backups locais).
- Portas 80 e 443 acessíveis (certificado automático) e um domínio apontando para o servidor. Para uso apenas na rede interna, use `SITE_ADDRESS` com o nome interno e o certificado local do Caddy (instale a CA nos computadores) ou um certificado corporativo.
- Acesso de rede do servidor ao terminal Hikvision (Fase 6).

## Ambientes separados

| | Desenvolvimento | Produção |
|---|---|---|
| Execução | `npm run start:dev` / `npm run dev` | `docker compose up -d` |
| `NODE_ENV` | development | production |
| E-mail | `log` (console) | `smtp` (obrigatório) |
| Cookies | `Secure` desativado (HTTP local) | `Secure` obrigatório (HTTPS) |
| Swagger | habilitado | desabilitado por padrão |
| Dados | seed de demonstração | **somente dados reais**, sem seed |

A API recusa iniciar em produção com segredos de exemplo, SMTP ausente ou cookie inseguro.

## Passo a passo

1. Clone o repositório no servidor.
2. `cp .env.example .env` e preencha: `SITE_ADDRESS`, `ACME_EMAIL`, senhas e segredos (gerados com `openssl`), SMTP, retenção de backup. Mantenha `RUN_DEMO_SEED=false`.
3. Suba:

```bash
docker compose up -d --build
```

4. As migrations são aplicadas automaticamente na inicialização da API (operação não destrutiva).
5. Crie a empresa e o primeiro administrador (sem dados fictícios; a troca de senha é exigida no primeiro acesso). O comando recusa executar se o e-mail já existir:

```bash
docker compose exec -e BOOTSTRAP_COMPANY_NAME="Nome do Escritório" -e BOOTSTRAP_ADMIN_NAME="Nome do Administrador" -e BOOTSTRAP_ADMIN_EMAIL="admin@seudominio.com.br" -e BOOTSTRAP_ADMIN_PASSWORD="SenhaInicial#Forte" api node dist-seed/prisma/bootstrap.js
```

   Opcionais: `BOOTSTRAP_COMPANY_LEGAL_NAME`, `BOOTSTRAP_COMPANY_CNPJ`, `BOOTSTRAP_TIMEZONE` (padrão `America/Manaus`). Depois, cadastre o usuário de RH em *Usuários*.
6. Configure a cópia externa dos backups (ver `BACKUP.md`).
7. Verifique: `https://SEU_DOMINIO/api/v1/health` deve responder `{"status":"ok","database":"up"}`.

## Atualização de versão

```bash
docker compose exec backup /scripts/backup.sh
```

```bash
git pull
```

```bash
docker compose up -d --build
```

## Monitoramento

- `docker compose ps` — todos os serviços devem estar `healthy`/`Up`.
- `docker compose logs -f api` — logs JSON (cada requisição tem `x-request-id`).
- Verificação de saúde: `/api/v1/health`.

## Alternativa: Vercel + PostgreSQL gerenciado

O repositório inclui `vercel.json` e `api/index.js`: o front-end é servido como site estático e a API NestJS roda como Vercel Function.

1. Crie um PostgreSQL gerenciado (ex.: Supabase, região São Paulo). Use um **schema dedicado** (`?schema=wisetech` na `DATABASE_URL`), pois provedores como o Supabase expõem o schema `public` por API.
2. Aplique as migrations a partir de uma máquina com acesso ao banco: `cd backend && DATABASE_URL=... npx prisma migrate deploy`.
3. Crie a empresa e o administrador: `DATABASE_URL=... BOOTSTRAP_...=... npm run bootstrap` (ou `npm run seed` apenas para demonstração).
4. Na Vercel, configure as variáveis: `NODE_ENV=production`, `DATABASE_URL` (com `?schema=wisetech`, de preferência via pooler), `DATABASE_POOL_MAX=3`, `JWT_ACCESS_SECRET`, `DATA_ENCRYPTION_KEY`, `APP_PUBLIC_URL` e `CORS_ORIGINS` (domínio da Vercel), `COOKIE_SECURE=true`, `TRUST_PROXY=true`, `MAIL_TRANSPORT=smtp` + `SMTP_*` (ou `disabled`), `SWAGGER_ENABLED=false`.
5. Limitações nesse modelo: o limite de tentativas por IP é por instância (o bloqueio por conta, no banco, continua valendo); o equipamento deve enviar os eventos por **push HTTP** (ISAPI na rede local não é alcançável da nuvem).
