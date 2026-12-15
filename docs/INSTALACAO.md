# WiseTech Point — Instalação e execução

Há duas formas de executar: **Docker** (recomendado para demonstração e produção) e **desenvolvimento local**.

## A. Docker (demonstração local)

Requisitos: Docker 24+ com Docker Compose v2.

```bash
cp .env.example .env
```

Edite o `.env` e gere os segredos (`POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `DATA_ENCRYPTION_KEY`):

```bash
openssl rand -base64 48
```

```bash
openssl rand -base64 32
```

Suba o stack com dados fictícios e captura de e-mails:

```bash
docker compose -f docker-compose.yml -f docker-compose.demo.yml up -d --build
```

| Endereço | Conteúdo |
|---|---|
| https://localhost | Aplicação (certificado local do Caddy — aceite o aviso do navegador) |
| https://localhost/api/docs | Swagger (habilitado no modo demonstração) |
| http://localhost:8025 | Mailpit — e-mails de recuperação de senha |

Acesso de demonstração (dados fictícios): `admin@wisetech.demo` e `rh@wisetech.demo`, senha `WiseTech@2026`. **Troque ou desative estes usuários antes de qualquer uso real.**

Para usar outras portas, ajuste `HTTP_PORT` e `HTTPS_PORT` no `.env`.

Parar o stack (os dados ficam nos volumes):

```bash
docker compose -f docker-compose.yml -f docker-compose.demo.yml down
```

## B. Desenvolvimento local

Requisitos: Node.js 22, PostgreSQL 16.

1. Crie o usuário e os bancos (desenvolvimento e testes):

```bash
sudo -u postgres psql -c "CREATE USER wisetech WITH PASSWORD 'wisetech_dev' CREATEDB;"
```

```bash
sudo -u postgres psql -c "CREATE DATABASE wisetech_point OWNER wisetech;"
```

```bash
sudo -u postgres psql -c "CREATE DATABASE wisetech_point_test OWNER wisetech;"
```

2. API:

```bash
cd backend
```

```bash
cp .env.example .env
```

```bash
npm install
```

```bash
npx prisma migrate deploy
```

```bash
npx prisma generate
```

```bash
npm run seed
```

```bash
npm run start:dev
```

A API sobe em http://localhost:3000/api/v1 e o Swagger em http://localhost:3000/api/docs. Com `MAIL_TRANSPORT=log`, o link de redefinição de senha aparece no console da API.

3. Front-end (em outro terminal):

```bash
cd frontend
```

```bash
npm install
```

```bash
npm run dev
```

Acesse http://localhost:5173 (o Vite encaminha `/api` para a porta 3000).

## Testes

Back-end (unitários + integração; usa o banco `wisetech_point_test` definido em `backend/.env.test`, sem apagar dados):

```bash
cd backend && npm test
```

Front-end (unitários e de componentes):

```bash
cd frontend && npm test
```

E2E no navegador (com API e front-end rodando; o roteiro faz vários logins, então inicie a API com limite de login maior):

```bash
cd backend && THROTTLE_LOGIN_PER_MINUTE=100 npm run start:dev
```

O roteiro usa o pacote `playwright` instalado globalmente (uma única vez):

```bash
npm install -g playwright && npx playwright install chromium
```

```bash
cd frontend && npm run test:e2e
```

## Comandos úteis

| Comando (em `backend/`) | Ação |
|---|---|
| `npm run build` | Compila a API |
| `npm run prisma:deploy` | Aplica migrations pendentes (não destrutivo) |
| `npm run prisma:migrate` | Cria nova migration em desenvolvimento |
| `npm run seed` | Seed de demonstração (idempotente) |
| `npm run bootstrap` | Cria empresa + primeiro administrador sem dados fictícios (variáveis `BOOTSTRAP_*`, ver IMPLANTACAO.md) |
| `npm run test:unit` / `npm run test:e2e` | Somente unitários / somente integração |
