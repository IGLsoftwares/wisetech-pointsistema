# WiseTech Point — Manual administrativo

> Versão 0.1.0 (Fase 1). Este manual é ampliado a cada fase.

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
