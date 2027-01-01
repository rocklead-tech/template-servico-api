# Decisões de arquitetura

| Decisão | Motivo |
|---|---|
| Monólito modular (`shared` + `modules/<assunto>`) | um deploy e um banco, com fronteiras que permitem extrair um módulo depois |
| Fronteira conferida por lint no build | regra que só está no documento é esquecida |
| Aplicativo = tenant, só pela `X-Api-Key` | o corpo da requisição nunca escolhe o tenant |
| Schema próprio em toda conexão (`DB_SCHEMA`) | permite dividir o mesmo banco sem um serviço ler tabela de outro |
| Migrations fora do start no servidor | quem publica decide quando alterar o banco; localmente o compose roda antes de subir |
| Parâmetros em tabela, por aplicativo | regra muda sem deploy |
| Exclusão lógica | histórico e referências de outros projetos continuam válidos |
| Código do produto único por índice parcial | o excluído libera o código, e a corrida entre duas gravações também dá 409 |
| Limite de produtos conferido sem trava | o limite é de uso: duas criações simultâneas podem passar de um; se precisar ser exato, conferir numa transação com trava |
| Agendador no `shared` sem rotina ligada | o módulo novo registra a rotina dele; um processo só (com réplicas, falta trava) |
| `LimiteIpGuard` pronto e sem uso | rota que precisar de limite importa o `ThrottlerModule` no módulo dela e usa `@Throttle` |
