# Contrato da API do servico-template

Todas as rotas `/api/*` (menos `GET /api`) exigem `X-Api-Key`, a chave do aplicativo; o aplicativo (tenant) vem só dela.
Chamado só por backends (sem CORS). Swagger em `/api/docs` (atrás do login interno).

## Envelope

Sucesso: `{ "dados": T[], "paginacao": { "pagina", "limite", "total", "totalPaginas" } | {}, "mensagem": "" }`

Erro: `{ "dados": [], "mensagem": "...", "code": "..." }` (`code` só quando há). No 400 de validação do corpo ou da query,
`mensagem` é uma **lista de textos**.

| Status | Quando |
|---|---|
| 400 | corpo, query ou id de formato inválido |
| 401 | chave ausente ou inválida |
| 404 | `PRODUTO_NAO_ENCONTRADO` |
| 409 | `PRODUTO_CODIGO_EM_USO` |
| 422 | `PRODUTO_LIMITE_ATINGIDO`; parâmetro inválido |

## Sistema

- `GET /health`: serviço e banco. `GET /api`: ping. As duas sem chave.

## Parâmetros do aplicativo (núcleo)

- `GET /api/parametros`: grupos com o valor que vale e a origem (segredo só mascarado).
- `POST /api/parametros/validar`: `{ "alteracoes": [{ "chave", "valor" }] }`, confere sem gravar.
- `PUT /api/parametros`: o mesmo corpo, grava tudo ou nada. Quem alterou vai em `X-Usuario-Email` ou `X-Usuario-Sub`.

## Produtos (EXEMPLO do template)

`ProdutoResponse`:

```json
{ "id": 1, "codigo": "CAN-001", "nome": "Caneca", "descricao": null, "preco": 39.9, "situacao": "ATIVO",
  "criadoEm": "2026-12-31T12:00:00.000Z", "atualizadoEm": "2026-12-31T12:00:00.000Z" }
```

| Rota | Corpo ou query | Resposta |
|---|---|---|
| `GET /api/produtos` | `busca?` (nome ou código, sem diferenciar maiúsculas, até 120), `situacao?` `ATIVO`\|`INATIVO`, `pagina?` = 1 (1 a 1000000), `limite?` = 10 (1 a 100) | lista paginada, por `nome` e depois `id` |
| `GET /api/produtos/:id` | | `[Produto]` |
| `POST /api/produtos` | `ProdutoRequest` | 201 `[Produto]`, "Produto cadastrado." |
| `PUT /api/produtos/:id` | `ProdutoRequest` | `[Produto]`, "Produto atualizado." |
| `PATCH /api/produtos/:id/situacao` | `{ "situacao": "ATIVO" \| "INATIVO" }` | `[Produto]`, "Produto ativado." / "Produto inativado." |
| `DELETE /api/produtos/:id` | | 200 `dados: []`, "Produto excluído." (exclusão lógica) |

`ProdutoRequest`:

| Campo | Regra |
|---|---|
| `codigo` | 1 a 40, `[A-Za-z0-9._-]`; sem espaços nas pontas; gravado em maiúsculas |
| `nome` | 2 a 120; sem espaços nas pontas |
| `descricao` | opcional, até 1000; vazia vira `null` |
| `preco` | **número** de 0 a 9999999999.99, até 2 casas |
| `situacao` | opcional: `ATIVO` na criação; ausente no `PUT` mantém a atual |

Regras: código único por aplicativo entre os não excluídos (409, inclusive quando duas gravações chegam juntas); o excluído
libera o código; acima de `PRODUTO_LIMITE_POR_APLICATIVO` (0 = sem limite) a criação é 422.
