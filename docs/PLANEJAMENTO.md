# WiseTech Point — Planejamento de implementação

Cada fase só é considerada concluída após: executar o projeto, verificar erros, executar todos os testes, conferir as funcionalidades e atualizar a documentação.

## Situação

| Fase | Escopo | Situação |
|---|---|---|
| **1** | Planejamento, estrutura, banco de dados e autenticação | ✅ **Concluída** (15/12/2026) |
| 2 | Dashboard e colaboradores | ⏳ Próxima |
| 3 | Jornadas e controle de ponto (motor de cálculo) | Planejada |
| 4 | Faltas, atrasos e banco de horas | Planejada |
| 5 | Relatórios e importações | Planejada |
| 6 | Integração Hikvision (Device Integration Layer) | Planejada — depende de informações do equipamento |
| 7 | Auditoria, segurança, conformidade e implantação | Planejada |

## Fase 1 — entregue

**Ambiente**
- Monorepo `backend/`, `frontend/`, `database/`, `docker/`, `docs/`.
- Validação das variáveis de ambiente na inicialização (a API não sobe com configuração insegura em produção).
- Docker Compose de produção (PostgreSQL, API, Caddy com HTTPS, backup automático) e override de demonstração (seed + Mailpit). **Validado** com build e execução reais.

**Banco de dados**
- Modelo completo das 7 fases (31 tabelas), 3 migrations, 95 índices, CHECK constraints e triggers de imutabilidade.
- Seed de demonstração idempotente com 20 colaboradores fictícios.
- Comando de inicialização de produção (`bootstrap`): empresa, perfis e primeiro administrador, sem dados fictícios.

**Autenticação e segurança**
- Login com Argon2id, sessões no banco, JWT de acesso (15 min) em memória, refresh token em cookie httpOnly com rotação e detecção de reuso.
- Expiração absoluta (7 dias) e por inatividade (120 min); encerramento de sessões (própria, outras, de outro usuário).
- Bloqueio por tentativas excessivas e limitação por IP; registro de todas as tentativas de login.
- Recuperação de senha com token temporário de uso único (30 min), troca de senha, troca obrigatória no primeiro acesso.
- Perfis Administrador e RH com permissões verificadas no back-end; isolamento multiempresa.
- Trilha de auditoria imutável (login, logout, cadastro, edição, desativação, permissões, configurações, senha, sessões).

**API**: módulos auth, users, audit, settings, notifications, health. Swagger em `/api/docs`.

**Front-end**
- Identidade visual WiseTech Point (tema escuro padrão e claro alternativo, paleta oficial, Inter, ícones Lucide).
- Login, recuperação/redefinição de senha, troca obrigatória de senha.
- Layout com sidebar fixa recolhível (13 itens, destaque da página atual, gaveta no celular) e cabeçalho com logotipo, usuário, data/hora no fuso da empresa, notificações, perfil, tema e sair.
- Páginas funcionais: Dashboard (informações reais disponíveis), Usuários (CRUD, perfis, senha temporária, desbloqueio, sessões, histórico de login), Auditoria (filtros, paginação, antes/depois), Configurações (empresa e fuso; RH somente leitura), Meu perfil (senha e sessões).
- Módulos das fases 2–6 exibem uma página informativa com o escopo previsto — **sem dados fictícios e sem botões sem ação**.

**Testes (todos passando)**
| Suíte | Quantidade |
|---|---|
| Back-end unitários (Jest) | 28 |
| Back-end integração HTTP + banco real (Jest + Supertest) | 42 |
| Front-end unitários e de componentes (Vitest) | 17 |
| E2E no navegador (Playwright) | 14 cenários |

**Problemas encontrados e corrigidos durante a fase**
1. Modal de detalhes de usuário avaliava o conteúdo mesmo fechado (erro de renderização) — corrigido; adicionada tela de erro própria nas rotas.
2. Rotação do refresh token derrubava a sessão quando o navegador perdia a resposta de uma renovação (ex.: recarregar a página no meio dela) e só detectava reuso do token imediatamente anterior — reprojetado com histórico de tokens aposentados (ver ARQUITETURA.md §5).
3. Rótulo de acessibilidade da navegação estava no `<aside>` em vez do `<nav>` — corrigido.
4. Imagem Docker slim não tinha `libssl` para o engine de migrations — migrado para Alpine.
5. Produção sem seed não tinha como criar a empresa e o primeiro administrador — criado o comando `bootstrap`.

**Desvios conscientes da especificação na Fase 1**
- *Dashboard*: os indicadores, gráficos e atividades exigem colaboradores e marcações; serão entregues na Fase 2/3 conforme o plano. Nesta fase o dashboard mostra apenas dados reais (sessão, empresa, situação da API/banco/equipamento).
- *Testes*: o `prisma migrate reset` é bloqueado pelo Prisma quando executado por agentes de IA; os testes usam `migrate deploy` + seed idempotente e dados únicos por execução (reexecutáveis, sem apagar dados).

## Fase 2 — Dashboard e colaboradores (próxima)

- API `employees` (CRUD, pesquisa, filtros, desativação lógica, histórico via auditoria), validação de CPF com dígitos verificadores, departamentos e cargos personalizados.
- Perfil individual do colaborador (dados, jornada vigente, abas preparadas para marcações/frequência/ocorrências/banco de horas).
- Dashboard: endpoint agregador com filtros por período e departamento; cards de indicadores e gráficos (Recharts) calculados no back-end; atividades recentes (auditoria, importações); status do equipamento.
- Seed de marcações de demonstração (claramente identificadas) para alimentar os indicadores.

## Fase 3 — Jornadas e controle de ponto

- Módulo independente de cálculo (`attendance/engine`): funções puras em minutos; tolerâncias por marcação e diária; intervalo; virada de dia; jornada noturna (hora reduzida configurável); feriados; folgas; escalas; marcações incompletas/duplicadas.
- Testes específicos: virada de dia, intervalo incompleto, marcação duplicada/ausente, feriado, folga, noturno, horário de verão (fuso configurável).
- CRUD de jornadas com versionamento e vigência; vínculo colaborador ↔ jornada.
- Controle de ponto: visão diária e mensal, detalhes do dia, correções administrativas separadas e auditadas.

## Fase 4 — Faltas, atrasos e banco de horas
Ocorrências com fluxo de análise, anexos protegidos, extrato do banco de horas rastreável e sem conversão automática de horas extras.

## Fase 5 — Relatórios e importações
10 relatórios (PDF, XLSX, CSV) com pré-visualização e identidade visual; importação guiada (CSV/TXT/XLSX) com mapeamento, validação, duplicidades e histórico.

## Fase 6 — Integração Hikvision
Device Integration Layer com interface comum; conectores ISAPI, Push SDK, HikCentral OpenAPI e importação manual; adaptador demonstrativo identificado; sincronização incremental idempotente; credenciais criptografadas (já preparado: `encryptSecret`/AES-256-GCM).

## Fase 7 — Auditoria, segurança, conformidade e implantação
Revisão de segurança, política de retenção, LGPD, definição da natureza jurídica (programa de tratamento × REP-P), manual administrativo completo, guias finais de implantação.
