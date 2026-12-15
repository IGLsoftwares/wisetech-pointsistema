# WiseTech Point — Manual administrativo

> Versão 0.2.0 — todas as fases.

## 1. Acesso

- Endereço: o domínio configurado na implantação (ex.: `https://ponto.seudominio.com.br`).
- Somente **administradores** e **RH** possuem acesso. Colaboradores não acessam o painel nesta versão.
- **Primeiro acesso**: o administrador cria o usuário com uma senha temporária; no primeiro login o sistema exige uma nova senha pessoal.
- **Esqueci minha senha**: na tela de login, informe o e-mail. Chega um link válido por 30 minutos, de uso único. Após a troca, todas as sessões abertas são encerradas.
- **Bloqueio**: após 5 senhas incorretas, o acesso fica bloqueado por 15 minutos. O administrador pode desbloquear em *Usuários*.
- A sessão expira após 120 minutos sem uso ou 7 dias após o login.

### Requisitos de senha
Ao menos 10 caracteres, com letra maiúscula, minúscula, número e símbolo. A senha não pode conter o seu e-mail.

## 2. Interface

- **Sidebar** (à esquerda): os 13 módulos. A página atual fica destacada. O botão *Recolher menu* deixa somente os ícones. No celular, o menu abre pelo ícone ☰.
- **Cabeçalho**: data e hora no fuso horário da empresa, alternância entre tema escuro e claro, notificações (sino), menu do perfil (*Meu perfil e segurança* e *Sair*).
- Módulos das próximas fases exibem a descrição do que será entregue e a fase prevista.

## 3. Usuários (somente administrador)

*Usuários* → lista com pesquisa por nome/e-mail e filtros por situação e perfil.

| Ação | Como |
|---|---|
| Criar | *Novo usuário* → nome, e-mail, perfil e senha temporária. Informe a senha ao usuário por um canal seguro. |
| Editar nome, perfil ou situação | Menu **⋯** → *Editar*. Informe a justificativa (vai para a auditoria). Alterar o perfil encerra as sessões do usuário. |
| Desativar | *Editar* → Situação *Inativo*. O acesso é cortado na hora; o histórico é preservado. |
| Senha temporária | Menu **⋯** → *Definir senha temporária*. As sessões do usuário são encerradas e a troca é exigida no próximo acesso. |
| Desbloquear | Menu **⋯** → *Desbloquear* (aparece quando o usuário está bloqueado). |
| Sessões e histórico de login | Menu **⋯** → *Sessões e histórico de login*: dispositivos conectados, últimos 50 acessos e *Encerrar todas*. |

Regras de proteção: ninguém altera o próprio perfil nem desativa a própria conta; sempre deve existir ao menos um administrador ativo.

Aba *Perfis e permissões*: mostra o que cada perfil pode fazer.

| Perfil | Acesso |
|---|---|
| Administrador | Completo |
| Recursos Humanos | Operacional: colaboradores, ponto, frequência, ocorrências, banco de horas, jornadas, relatórios, importações; consulta de equipamentos e configurações. Sem gestão de usuários, auditoria, configuração de equipamentos e alteração de configurações. |

## 4. Auditoria (somente administrador)

Registra quem fez o quê e quando: login, logout, falhas e bloqueios, cadastro, edição, desativação, alteração de permissões e de configurações, troca/redefinição de senha, encerramento de sessões (e, nas próximas fases, correções de ponto, justificativas, aprovações, importações, exportações e alterações de jornada).

- Filtros por ação, tipo de registro e período.
- Clique em uma linha para ver valores **anteriores e novos**, justificativa, IP e dispositivo.
- Os registros **não podem ser alterados nem excluídos** por ninguém, nem diretamente no banco.

## 5. Configurações

- **Empresa**: nome de exibição, razão social, CNPJ e **fuso horário** (padrão *America/Manaus*). O fuso é usado nos horários exibidos e na apuração das jornadas. Toda alteração pede justificativa e é auditada.
- **Segurança**: exibe as políticas vigentes (definidas pela equipe técnica no servidor).
- O RH consulta, mas não altera, as configurações.

## 6. Meu perfil e segurança

- Alterar a própria senha (as demais sessões são encerradas).
- Ver os dispositivos conectados e encerrar uma sessão específica ou *Encerrar outras sessões* (ex.: se esqueceu o sistema aberto em outro computador).

## 7. Boas práticas

- Não compartilhe usuários: cada pessoa deve ter o próprio acesso (a auditoria identifica o responsável).
- Desative imediatamente o acesso de quem deixar a função.
- Use *Sair* em computadores compartilhados.
- Ambiente de demonstração: os dados são fictícios; não cadastre dados reais nele.

## 8. Dashboard
Indicadores de hoje (presentes, ausentes, atrasados, em intervalo, sem entrada, horas trabalhadas) e do período (horas extras, banco de horas, ocorrências pendentes). Use os atalhos de período e o filtro de departamento. Os gráficos mostram frequência diária/semanal/mensal, atrasos, faltas, horas extras por colaborador e o comparativo entre departamentos.

## 9. Colaboradores
*Novo colaborador*: nome, CPF (validado), matrícula, cargo, departamento, admissão, jornada e o **identificador no equipamento** (employeeNo do Hikvision — essencial para vincular as marcações). Clique no nome para abrir o perfil (dados, jornada, marcações do mês, frequência, ocorrências, banco de horas e histórico). *Alterar jornada* define uma nova jornada a partir de uma data. *Desativar* nunca apaga histórico. *Departamentos e cargos* permite criar itens personalizados.

## 10. Jornadas (escala 5x2)
Cada jornada mostra se cumpre a regra configurada (padrão 40h e 2 descansos semanais). Use os modelos prontos (5x2 de 40h, 5x2 de 42h para a transição, estágio de 30h). Alterações criam uma **nova versão** com data de vigência e recalculam os dias afetados. Habilite *banco de horas* somente se houver acordo ou instrumento coletivo. Os limites legais ficam em *Configurações → Jornada de trabalho*.

## 11. Controle de ponto e frequência
*Visão diária*: entrada, saída para intervalo, retorno, saída, trabalhado, previsto, saldo, situação e origem, com filtros. *Visão mensal*: espelho de um colaborador com totais. Clique em um dia para ver as marcações originais (inclusive o evento bruto do equipamento) e registrar **correções**: incluir marcação, desconsiderar marcação ou abonar minutos — sempre com justificativa; a marcação original nunca é alterada e a correção pode ser revogada. *Frequência* resume o período por colaborador.

## 12. Faltas e atrasos
O sistema cria automaticamente ocorrências **pendentes** para faltas, atrasos, saídas antecipadas e registros incompletos. Faltas aparecem como “a classificar”: na análise, escolha a classificação (justificada, injustificada, atestado, folga autorizada) e, se for o caso, marque *abonar*. Justificativas aceitam anexo (PDF/JPG/PNG até 5 MB), protegido e com acesso auditado. Use *Registrar ocorrência* para atestados e folgas autorizadas.

## 13. Banco de horas
*Saldos* por colaborador e *Extrato* com saldo acumulado. *Lançar movimentação* para créditos, débitos, compensações e ajustes. Erros são corrigidos por *Estornar* (lançamento inverso; o original permanece). Na aba *Horas extras*, analise cada dia: aprovar para pagamento (com adicional) ou banco de horas (somente se a jornada tiver banco habilitado), ou rejeitar.

## 14. Relatórios
Escolha o relatório, os filtros (período, colaborador, departamento, cargo, jornada), clique em *Pré-visualizar* e exporte em PDF, XLSX ou CSV. Cada arquivo traz a identidade WiseTech Point, a data de geração, os filtros e quem emitiu. O espelho de ponto e os comprovantes de marcação trazem campos de assinatura. Toda exportação é registrada na auditoria.

## 15. Importações
1) Envie o arquivo (CSV, TXT delimitado ou XLSX); 2) confira o mapeamento sugerido das colunas (colaborador por ID do equipamento, matrícula ou CPF; data; hora; formato); 3) *Validar* mostra válidas, duplicadas e com erro, linha a linha; 4) *Importar* grava **somente as válidas**. O histórico mostra totais de cada importação.

## 16. Equipamentos
Cadastre o terminal e a forma de integração: *ISAPI* (o servidor consulta o equipamento na rede), *Push HTTP* (o equipamento envia para o endereço exibido nos detalhes), *Importação manual* ou *Demonstração*. Senhas ficam criptografadas e nunca são exibidas. Em *Detalhes*: testar conexão, sincronizar, reprocessar eventos sem colaborador (após cadastrar o ID do equipamento no colaborador), eventos recebidos e histórico de sincronizações.
