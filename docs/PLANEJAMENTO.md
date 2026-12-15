# WiseTech Point — Planejamento de implementação

Cada fase só é considerada concluída após: executar o projeto, verificar erros, executar todos os testes, conferir as funcionalidades e atualizar a documentação.

## Situação

| Fase | Escopo | Situação |
|---|---|---|
| **1** | Planejamento, estrutura, banco de dados e autenticação | ✅ **Concluída** (15/12/2026) |
| 2 | Dashboard e colaboradores | ✅ Concluída |
| 3 | Jornadas (escala 5x2) e controle de ponto (motor de cálculo) | ✅ Concluída |
| 4 | Faltas, atrasos e banco de horas | ✅ Concluída |
| 5 | Relatórios e importações | ✅ Concluída |
| 6 | Integração Hikvision (Device Integration Layer) | ✅ Estrutura concluída — conexão real depende de dados do equipamento |
| 7 | Auditoria, segurança, conformidade e implantação | ✅ Concluída no código — implantação aguarda banco na nuvem e definições jurídicas |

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

## Fases 2 a 7 — entregues

**Fase 2 — Dashboard e colaboradores**: dashboard com 10 indicadores calculados no servidor, 7 gráficos (frequência diária/semanal/mensal, atrasos, faltas, horas extras por colaborador, comparativo por departamento), atividades recentes e status do equipamento, com filtros de período e departamento. Colaboradores com CPF validado (dígitos verificadores), matrícula e ID Hikvision únicos, departamentos/cargos personalizados, desativação lógica, perfil individual com 7 abas.

**Fase 3 — Jornadas e controle de ponto**: motor de cálculo independente (`attendance/engine`) em minutos — tolerâncias por marcação e diária, intervalo mínimo, virada de dia, período noturno e hora reduzida configurável, feriados (inclusive recorrentes), folgas, escalas cíclicas, duplicidade, marcação ausente, horário de verão. Jornadas versionadas com vigência e **parâmetros legais configuráveis da escala 5x2** (padrão: 40h semanais, 2 descansos a cada 7 dias; 42h disponível para o período de transição — PEC 221/2019). Controle de ponto diário/mensal, detalhes do dia com evento original e correções separadas (incluir, desconsiderar, abonar, revogar).

**Fase 4 — Faltas, atrasos e banco de horas**: ocorrências automáticas pendentes de análise (faltas entram como “a classificar”, nunca como injustificadas sem análise); justificativas com anexos (PDF/JPG/PNG, assinatura binária conferida, guardados no banco, download só com permissão e auditado); aprovação com classificação e abono. Horas extras com destinação após análise; banco de horas só quando a jornada tem banco habilitado; extrato com saldo acumulado; estorno por lançamento inverso (movimentações nunca são alteradas).

**Fase 5 — Relatórios e importações**: 11 relatórios (os 10 obrigatórios + comprovantes de marcação) em PDF, XLSX e CSV com pré-visualização, identidade WiseTech Point, filtros, data de geração e responsável; exportação auditada; proteção contra injeção de fórmulas em planilhas. Importação guiada CSV/TXT/XLSX: leitura, mapeamento sugerido, amostra, validação de colaborador/data/hora/admissão, duplicidade no arquivo e no banco, inconsistências por linha, confirmação apenas das válidas, histórico.

**Fase 6 — Integração Hikvision**: Device Integration Layer com interface comum; conector **ISAPI** real (Digest, paginação, sincronização incremental com sobreposição, filtro de eventos de marcação), **push HTTP** (endereço secreto por equipamento — funciona com hospedagem em nuvem), HikCentral (preparado, pendente), demonstração (identificado) e importação manual. Credenciais AES-256-GCM nunca devolvidas; status “Online” só com comunicação real; registro de cada sincronização; reprocessamento idempotente de eventos sem colaborador; minimização de dados (imagens/biometria descartadas).

**Fase 7 — Auditoria, segurança, conformidade e implantação**: política de retenção configurável com limpeza auditada de dados operacionais (sem tocar marcações, apurações e auditoria); revisão de dependências (vulnerabilidades corrigidas via `overrides`; remanescentes avaliadas em SEGURANCA.md); adaptação para Vercel (API serverless + schema dedicado no PostgreSQL); documentação atualizada.

**Testes (todos passando)**: back-end 139 (unitários do motor, regras 5x2, conector ISAPI contra equipamento simulado, parsers; integração HTTP de todos os módulos, isolamento multiempresa e retenção); front-end 17; E2E no navegador 23 cenários.

**Problemas encontrados e corrigidos nas fases 2–7**: migration gerada que removia o índice GIN de sessões (corrigida por nova migration); `pdfkit` 0.21 incompatível com CommonJS/Jest (fixado em 0.15); suítes de integração rodando em paralelo derrubavam sessões compartilhadas (execução sequencial + usuários temporários); saldo “-0” no abono total (corrigido no motor); seletores e dados de teste não reexecutáveis (corrigidos).
