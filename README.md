# WiseTech Point

**Sistema profissional de controle de ponto eletrônico — WiseTech.**

Controle de colaboradores, marcações, jornadas, frequência, atrasos, faltas, horas extras, banco de horas, relatórios, equipamentos (Hikvision), importações e auditoria. Cliente inicial: escritório de advocacia com 20 colaboradores.

> **Situação: as 7 fases implementadas** — colaboradores, ponto, motor de cálculo, jornadas 5x2, ocorrências, banco de horas, relatórios, importações, integração Hikvision (estrutura), auditoria e segurança. A conexão com o equipamento real e a implantação dependem das pendências em [docs/PENDENCIAS.md](docs/PENDENCIAS.md). Veja [docs/PLANEJAMENTO.md](docs/PLANEJAMENTO.md).

## Início rápido (Docker, dados fictícios)

```bash
cp .env.example .env
```

Preencha os segredos no `.env` (instruções no próprio arquivo) e suba:

```bash
docker compose -f docker-compose.yml -f docker-compose.demo.yml up -d --build
```

Acesse https://localhost — usuários de demonstração `admin@wisetech.demo` / `rh@wisetech.demo`, senha `WiseTech@2026`. E-mails de teste em http://localhost:8025.

Desenvolvimento local sem Docker: [docs/INSTALACAO.md](docs/INSTALACAO.md).

## Stack

React 19 · TypeScript · Vite · Tailwind CSS 4 · TanStack Query · React Hook Form · Zod · Recharts · Lucide — NestJS 11 · Prisma 7 · PostgreSQL 16 · Swagger — Docker Compose · Caddy (HTTPS) · backups com `pg_dump`.

## Documentação

| Documento | Conteúdo |
|---|---|
| [ARQUITETURA](docs/ARQUITETURA.md) | Visão geral, princípios, pastas, autenticação, permissões |
| [BANCO-DE-DADOS](docs/BANCO-DE-DADOS.md) | Modelo, integridade, índices, seed |
| [PLANEJAMENTO](docs/PLANEJAMENTO.md) | Fases, entregas, testes, problemas corrigidos |
| [INSTALACAO](docs/INSTALACAO.md) | Instalação, execução e testes |
| [API](docs/API.md) | Endpoints e códigos de erro (Swagger em `/api/docs`) |
| [SEGURANCA](docs/SEGURANCA.md) | Controles de segurança e LGPD |
| [BACKUP](docs/BACKUP.md) | Backup automático e restauração |
| [IMPLANTACAO](docs/IMPLANTACAO.md) | Guia de implantação (preliminar) |
| [MANUAL-ADMINISTRATIVO](docs/MANUAL-ADMINISTRATIVO.md) | Uso do sistema por administradores e RH |
| [PENDENCIAS](docs/PENDENCIAS.md) | Informações a confirmar (equipamento, natureza jurídica, regras) |

## Testes

```bash
cd backend && npm test
```

```bash
cd frontend && npm test
```

E2E: ver [docs/INSTALACAO.md](docs/INSTALACAO.md#testes).

## Avisos

- O ambiente de demonstração contém apenas dados fictícios.
- O terminal Hikvision ainda não foi identificado; a integração é preparada na Fase 6 e o sistema nunca o exibe como conectado sem conexão real.
- O WiseTech Point não possui certificação ou homologação. A natureza jurídica da solução (programa de tratamento × REP-P, Portaria MTP 671/2021) deve ser definida antes da implantação.

© WiseTech
