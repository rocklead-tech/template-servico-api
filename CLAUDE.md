# servico-template

Template RockLead de **serviço compartilhado**: NestJS 11 + Fastify, TypeORM, Postgres, painel em Handlebars, monólito
modular. Chamado só por backends (`X-Api-Key`), nunca pelo navegador. Visão completa no `README.md`.

## Regras obrigatórias

1. **O módulo `produto` é só um EXEMPLO.** Num projeto criado a partir deste template ele **não pode ficar**:
   - crie o módulo do projeto usando o `produto` como modelo e depois apague o `produto` (README, "Apagar o exemplo
     Produto"), com as migrations saindo antes da primeira publicação;
   - **nunca** construa regra de verdade dentro dele, nem estenda a tabela dele, nem faça algo depender da
     `ProdutoFacade`;
   - `shared/` e `interno/` não citam nem importam o produto.
2. **Cobertura mínima de 90%** (statements, branches, functions, lines), global e por módulo. Módulo novo nasce com testes
   e entra na trava do `jest.config.ts`. **Nunca** baixe a trava, tire arquivo da cobertura ou desligue teste para passar.
3. **Monólito modular** (`.claude/rules/monolito-modular.md`): fronteiras conferidas por `npm run lint:fronteiras`.
4. Camadas, Request/Response, datas, parâmetros e exceções: skill `arquitetura-backend` do kit `rocklead-sdd`
   (`references/regras-backends.md`). Mapa de domínios em `.claude/rules/arquitetura.md`.
5. Aplicativo = tenant, só pela chave. Toda consulta filtra `aplicativo_id`; recurso de outro aplicativo é 404.
6. Sem regra de um projeto cliente específico dentro do serviço.
7. Nunca logar chave, segredo nem corpo de requisição.

## Comandos

```bash
cp .env.example .env
docker compose up -d postgres   # Postgres local (5450, banco servico_template, schema rocklead_template)
npm run migration:run
npm run start:dev               # http://localhost:3030
docker compose up -d --build    # banco + serviço em Docker
npm run build && npm run start
npm test                        # test:shared, test:produto, test:modulo para um só
npm run test:cov                # trava de 90%
npm run lint:fronteiras
npm run lint                    # eslint com --fix (reescreve arquivos: prefira npx eslint <arquivos>)
```

## Onde está cada coisa

- `src/shared/`: aplicativos e chaves, parâmetros, agendador, transação, guard, painel, exceções, log, banco e migrations.
- `src/interno/`: área interna (igual nos backends RockLead; não altere só aqui).
- `src/modules/<modulo>/`: um assunto por módulo.
- `.claude/docs/`: `api-contracts`, `data-model`, `integracao`, `area-interna`, `decisoes-arquitetura`.
