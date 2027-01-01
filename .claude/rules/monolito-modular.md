# Monólito modular do servico-template (REGRA OBRIGATÓRIA)

> As regras comuns (fronteiras, Facade, eventos, registro, pastas de um módulo, testes, criar e extrair módulo) estão no
> kit **rocklead-sdd**, skill `monolito-modular` (fonte única). Este arquivo traz só os módulos deste serviço.

## O módulo `produto` é EXEMPLO

Num projeto criado a partir deste template o `produto` **não pode ficar**. Ele serve de modelo para o módulo do projeto e
depois é apagado (README, "Apagar o exemplo Produto").

- Nunca construa regra de verdade dentro dele.
- Nenhum módulo de verdade depende da `ProdutoFacade` nem lê `tb_produtos`.
- `shared/` e `interno/` não citam o produto.

## Módulos

| Módulo | Assunto | Rotas | Exporta | Depende de |
|---|---|---|---|---|
| `produto` (EXEMPLO) | cadastro de produtos por aplicativo | `/api/produtos` (CRUD e situação); painel `/paginas/produtos` | `ProdutoFacade` (`buscar`, `buscarVarios`; DTO `ProdutoDto`) | só o `shared` |

O que é de todos (aplicativos e chaves, parâmetros, agendador, transação, `LimiteIpGuard`, painel, área interna, log)
fica no **`shared/`**, sem regra de nenhum módulo.

## Conversa entre módulos

- Hoje nenhuma: há um módulo só. A `ProdutoFacade` existe para mostrar como é a porta pública.
- Um módulo novo que precise de outro usa a Facade da `public/` dele ou um evento do `shared`; nunca o service, o
  repository, a entidade ou a tabela.

## Exceções à regra

- Nenhuma. A única FK para fora de um módulo é a de `aplicativo_id` para `tb_aplicativos` (o tenant).
- `ProdutoDto` usa o enum `SituacaoProduto` do `model/` do próprio módulo.
- A fronteira é conferida por `npm run lint:fronteiras` (o Dockerfile roda antes dos testes).
