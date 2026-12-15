# WiseTech Point — Segurança e privacidade

## Controles implementados (Fase 1)

| Controle | Implementação |
|---|---|
| HTTPS | Caddy com certificado automático (Let's Encrypt) ou CA local; redirecionamento HTTP→HTTPS; HSTS |
| Hash de senhas | Argon2id (m=19 MiB, t=2, p=1), com rehash automático se os parâmetros mudarem |
| Política de senha | ≥ 10 caracteres, maiúscula, minúscula, número e símbolo; não pode conter o e-mail |
| Sessões | Registradas no banco; verificadas a cada requisição; expiração absoluta (7 dias) e por inatividade (120 min) |
| Tokens | Acesso: JWT HS256, 15 min, só em memória. Refresh: opaco, cookie `HttpOnly; Secure; SameSite=Strict`, caminho restrito, armazenado como SHA-256, rotação a cada uso, detecção de reuso |
| Força bruta | 10 logins/min por IP; bloqueio da conta após 5 falhas por 15 min; desbloqueio pelo administrador |
| Enumeração de contas | Mensagens e tempo de resposta equivalentes para e-mail inexistente; recuperação de senha sempre com a mesma resposta |
| Recuperação de senha | Token aleatório de 32 bytes, uso único, 30 min, armazenado como hash; tokens anteriores invalidados; todas as sessões encerradas após a troca |
| Autorização | Permissões verificadas no servidor (`PermissionsGuard`); front-end apenas oculta |
| Multiempresa | `companyId` derivado do token e aplicado em todas as consultas; testes de isolamento |
| SQL Injection | Prisma com consultas parametrizadas; nenhum SQL montado por concatenação |
| XSS | React escapa conteúdo; CSP `script-src 'self'` sem inline; tokens de longa duração fora do alcance de JavaScript |
| CSRF | Cookie `SameSite=Strict` restrito a `/api/v1/auth`; demais rotas exigem cabeçalho `Authorization` |
| Validação de entrada | `ValidationPipe` global com `whitelist` e `forbidNonWhitelisted` (campos desconhecidos são recusados) |
| Cabeçalhos | Helmet na API; CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` no Caddy |
| Segredos | Validados na inicialização (a API não sobe em produção com segredos de exemplo, SMTP ausente ou cookie inseguro); nunca versionados |
| Credenciais de equipamentos | AES-256-GCM no servidor (`DATA_ENCRYPTION_KEY`); nunca enviadas ao navegador nem gravadas na auditoria |
| Logs | JSON estruturado com `x-request-id`; redação de `Authorization`, cookies e senhas |
| Auditoria | Tabela somente-inserção protegida por trigger; campos sensíveis mascarados (`[PROTEGIDO]`) |
| Integridade dos registros | Eventos originais e marcações não podem ser alterados nem excluídos (triggers) |
| Backup | `pg_dump` diário verificado com `pg_restore --list`, checksum SHA-256, retenção configurável |

## Dependências

`npm audit --omit=dev` revisado. Corrigidas via `overrides`: `unzipper` (Zip Slip), `uuid`. Remanescentes avaliadas:
- `effect` (ReDoS) — usada apenas pela CLI do Prisma ao carregar configuração, fora do caminho de requisições.
- `glob`/`minimatch` em `archiver` (dependência do `exceljs` para gerar XLSX) — padrões de arquivo internos, sem entrada do usuário.
A leitura de XLSX enviado pelo usuário é feita inteiramente em memória (sem extração para disco).

## Retenção de dados

Configurações → Retenção (API `/settings/retention`): prazos para tentativas de login (padrão 365 dias) e sessões encerradas (90 dias), com limpeza manual auditada. Marcações, eventos originais, apurações, ocorrências, banco de horas e auditoria **não** são removidos automaticamente — o prazo legal de guarda deve ser definido com o jurídico.

## Anexos

Justificativas aceitam PDF, JPG e PNG até 5 MB; a assinatura binária do arquivo é conferida (não basta a extensão); o conteúdo fica no banco (não em pasta pública), com SHA-256; download apenas com a permissão `documents.read`, sempre auditado.

## LGPD e minimização de dados

- O sistema armazena somente o necessário para a gestão da jornada: identificação (nome, CPF, matrícula), contato profissional, cargo, departamento e marcações.
- **Nenhuma imagem facial ou template biométrico é armazenado.** O modelo de dados recebe apenas o evento de marcação (identificador do colaborador no equipamento + horário). A integração descarta imagens e campos biométricos/binários dos eventos antes de gravar o `raw_payload` (função `minimizePayload`, coberta por testes).
- O ambiente de demonstração usa apenas dados fictícios (CPFs sintéticos, e-mails `.invalid`).
- Anexos de ocorrências ficam fora da área pública (no banco), com acesso controlado por permissão (`documents.read`) e registro em auditoria.

## Pendências de conformidade (a definir antes da implantação)

Ver `PENDENCIAS.md`: natureza jurídica da solução (programa de tratamento de registros de ponto × REP-P, Portaria MTP 671/2021), política de retenção, base legal e aviso de privacidade aos colaboradores, instrumento coletivo aplicável. **O sistema não possui certificação ou homologação e não deve ser apresentado como tal.**
