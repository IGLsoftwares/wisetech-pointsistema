# WiseTech Point — Pendências e informações a confirmar

Itens que dependem de informação ainda não disponível. O sistema foi estruturado para recebê-los sem remodelagem, mas **nada aqui foi presumido**.

## 1. Equipamento Hikvision

| Informação | Situação | Impacto |
|---|---|---|
| Modelo exato do terminal | **Não identificado** | Define quais APIs estão disponíveis (ISAPI, Push/ISUP, eventos via HikCentral) |
| Versão de firmware | Não identificada | Recursos de ISAPI (`AccessControl/AcsEvent`) variam por firmware |
| Conectividade (rede local, IP fixo, porta, VPN) | Não identificada | Define se a API consulta o equipamento (pull) ou recebe eventos (push) |
| Uso de HikCentral | Não informado | Habilita o conector HikCentral OpenAPI |
| Credenciais de acesso | Não informadas | Serão gravadas criptografadas (AES-256-GCM) no servidor |
| Identificador do colaborador no equipamento (`employeeNo`) | A levantar | Mapeado em `employees.external_device_id` |
| Fuso/horário configurado no equipamento | A conferir | Necessário para converter os eventos corretamente |
| O equipamento envia imagens nos eventos? | A conferir | Imagens devem ser descartadas (minimização de dados) |

**Como levantar**: etiqueta do equipamento (modelo/série), menu do terminal (Sistema → Informações do dispositivo) ou interface web do equipamento.

Enquanto isso, o terminal está cadastrado como **"não configurado"**, o sistema nunca o exibe como conectado e as marcações poderão ser recebidas por **importação manual** (Fase 5). Na Fase 6 será criado um adaptador demonstrativo claramente identificado.

## 2. Natureza jurídica da solução (Portaria MTP 671/2021)

Antes da implantação é preciso definir, com o jurídico do escritório:

- O WiseTech Point atuará como **programa de tratamento de registro de ponto** (recebe marcações de um REP — por exemplo, o terminal Hikvision, se for REP-C/REP-A conforme o caso) ou como **REP-P** (o próprio programa registra o ponto)?
- Se REP-P: há exigências específicas (registro no INPI, atestado técnico, geração de AFD/AEJ, comprovante ao trabalhador, armazenamento e disponibilidade), que **não estão implementadas** e exigiriam escopo adicional.
- Verificar se o terminal Hikvision possui certificação/registro aplicável e se gera AFD.
- Garantir o acesso do trabalhador aos comprovantes quando legalmente exigido (o painel administrativo não é aberto aos colaboradores nesta versão; a forma de acesso será definida).

**O sistema não possui certificação, homologação ou declaração de conformidade, e não deve ser apresentado como tal.**

## 3. Regras de jornada

- **Escala 5x2 (fim da escala 6x1 — PEC 221/2019)**: implementada como parâmetro configurável (Configurações → Jornada de trabalho): padrão 40h semanais e 2 descansos a cada 7 dias; 42h disponível para o período de transição. As fontes consultadas divergem sobre datas de promulgação e de vigência das 40h — **confirmar no texto promulgado** antes de definir o limite em produção.

- Instrumento coletivo aplicável (CCT/ACT) e acordos individuais de compensação/banco de horas.
- Tolerâncias: o seed usa 5 min por marcação e 10 min diários como **parâmetros de demonstração**; os valores reais serão definidos pelo RH com base nas regras aplicáveis.
- Política de horas extras: destino (pagamento × banco de horas) depende de acordo — o sistema não converte automaticamente.
- Regras de estágio (Lei 11.788/2008) para os estagiários.

## 4. Calendário

Feriados de 2026 cadastrados no seed (nacionais, estaduais do Amazonas e municipais de Manaus) devem ser conferidos pelo RH com os decretos oficiais; pontos facultativos não foram cadastrados.

## 5. LGPD

- Base legal e aviso de privacidade aos colaboradores.
- Prazo de retenção das marcações, auditoria, anexos e backups.
- Encarregado (DPO) e procedimento de atendimento a titulares.

## 6. Infraestrutura

- Domínio e servidor de hospedagem (on-premises no escritório ou nuvem).
- Serviço de e-mail (SMTP) para recuperação de senha.
- Destino da cópia externa dos backups.

## 7. Hospedagem do banco na nuvem

A criação do banco PostgreSQL no Supabase (organização WiseTech) foi recusada pelo provedor por **faturas em atraso** na organização. Após a regularização, o deploy na Vercel + Supabase pode ser concluído (ver IMPLANTACAO.md). Alternativa: PostgreSQL gerenciado de outro provedor ou o stack Docker em servidor próprio.

## 8. Conector Hikvision

- Códigos de evento considerados marcação (ISAPI, major 5): 0x01 cartão, 0x26 digital, 0x4B face — **confirmar com o modelo/firmware**.
- Com a aplicação hospedada na nuvem, o equipamento não é alcançável por ISAPI na rede local: usar **push HTTP** (o equipamento envia os eventos) ou executar a API dentro da rede do escritório.
- HikCentral OpenAPI e o SDK proprietário (ISUP) não estão implementados.
