# servico-template

> **ATENÇÃO: o módulo `produto` é só um EXEMPLO.**
> Todo projeto criado a partir deste template **cria o próprio módulo** (usando o `produto` como modelo) e **APAGA o
> `produto`**: código, tela do painel, migrations, testes e docs. Nenhuma regra de verdade é escrita dentro dele, e nada
> de verdade depende dele. O passo a passo está em [Apagar o exemplo Produto](#apagar-o-exemplo-produto).

Template RockLead de **serviço compartilhado**: um backend chamado por outros backends (nunca pelo navegador), com
banco próprio, separado em módulos. Vem com o que é comum a todo serviço (chave de integração por aplicativo,
parâmetros, área interna, painel, erros, logs, migrations, Docker e testes) e com o CRUD de Produto de exemplo.

## Tecnologias

| Item | Versão |
|---|---|
| Node.js | 20 (imagem `node:20-alpine`) |
| NestJS + Fastify | 11.2 + 5.12 |
| TypeScript | 5.9 |
| TypeORM + driver `pg` | 0.3 + 8 |
| PostgreSQL | 16 |
| class-validator / class-transformer | 0.14 / 0.5 |
| Swagger (`@nestjs/swagger`) | 11 |
| Handlebars (painel) | 4.7 |
| Winston (logs com rotação diária) | 3 |
| Joi (variáveis de infraestrutura) | 17 |
| Jest + ts-jest | 30 |
| eslint + eslint-plugin-boundaries (fronteiras) | 9 + 7 |

## Arquitetura: monólito modular

Um processo, um deploy, um banco. O código é dividido **por assunto** em módulos com fronteira rígida; as camadas valem
**dentro** de cada módulo. O que é comum a todos fica em `shared/`, sem regra de assunto.

```text
src/
├── main.ts, app.module.ts, app.controller.ts   # subida; GET /api (ping) e GET /health
├── interno/              # área interna dos devs (login, envs, logs, migrations, infra)
├── shared/               # núcleo, sem regra de assunto
│   ├── business/{service,repository,converter}/  # aplicativos e chaves, parâmetros, agendador, transação
│   ├── controller/       # /api/parametros e o painel (/paginas/aplicativos, /paginas/parametros)
│   ├── database/         # conexão, schema, estado do banco e TODAS as migrations
│   ├── guard/ interceptor/ decorator/ exception/ logger/ model/ utils/
│   └── shared.module.ts
└── modules/
    └── produto/          # EXEMPLO (apagar no projeto novo)
        ├── produto.module.ts          # exports: [ProdutoFacade]
        ├── produto.parametros.ts      # parâmetros do módulo
        ├── public/                    # ÚNICA porta para outros módulos: facade e dtos/
        ├── controller/                # API (request/, response/) e painel (paginas/)
        ├── business/{service,repository,converter}/
        ├── model/                     # entidade, enums
        └── exception/
paginas/                  # views do painel (shared/ e produto/)
static/css/               # estilo do painel
test/{unitario/<modulo>, unitario/shared, modulo, util}/
```

Regras de fronteira (conferidas pelo `npm run lint:fronteiras`, que barra o build do Docker):

- um módulo importa o próprio código, o `@shared/*` e a `public/` de outro módulo, e nada mais;
- o `@Module` exporta só a Facade (ou nada);
- o `shared` nunca importa um módulo (usa registros: parâmetros, painel, agendador);
- cada tabela tem um dono; não há FK entre módulos (a única para fora é a do aplicativo, o tenant).

### Fluxo de uma requisição

```text
backend do projeto ──X-Api-Key──► ChaveIntegracaoGuard (descobre o aplicativo = tenant)
                                        │
                                        ▼
                              Controller ◄── Request (class-validator)
                                        │
                                        ▼
                              Service (regras) ──► Converter (Request → entidade → Response)
                                        │
                                        ▼
                              Repository ──► Postgres (sempre filtrando aplicativo_id)
                                        │
                                        ▼
                              Retorno<T> { dados, paginacao, mensagem }   (erro: { dados: [], mensagem, code? })
```

| Camada | Pasta | Faz | Não faz |
|---|---|---|---|
| Controller | `controller/` | lê a requisição, chama o service, devolve `criarRetorno*` | regra, entidade, repository |
| Request / Response | `controller/request`, `controller/response` | formato e validação da entrada; formato da saída | regra |
| Service | `business/service/` | todas as regras; usa o próprio repository | SQL, `fetch` |
| Converter | `business/converter/` | Request → entidade, entidade → Response/DTO | banco |
| Repository | `business/repository/` | todo acesso ao banco | regra |
| Adapter | `business/adapter/` (quando houver) | todo acesso a sistema externo | regra |
| Model | `model/` | entidade anêmica | regra |

## Como subir

### Sem Docker para o serviço (desenvolvimento)

```bash
cp .env.example .env              # o .env não é versionado
docker compose up -d postgres     # Postgres em localhost:5450 (banco servico_template, schema rocklead_template)
npm install
npm run migration:run             # cria o schema, se faltar, e roda as migrations (ou pela área interna)
npm run start:dev                 # http://localhost:3030
```

As chaves dos aplicativos são gravadas na subida: se as migrations rodaram com o serviço já de pé, **reinicie**.

### Tudo em Docker

```bash
docker compose up -d --build      # banco + serviço; as migrations rodam antes de o serviço subir
```

O build da imagem roda `lint:fronteiras` e `test:cov` (trava de 90%) antes de compilar.

### Endereços

| Endereço | O que é |
|---|---|
| `http://localhost:3030/` | menu da área interna (`admin`/`admin` fora de produção) |
| `GET /health` | health check (serviço e banco), público |
| `GET /api` | ping, público |
| `/api/docs` | Swagger (atrás do login interno) |
| `/api/produtos` | API do exemplo (`X-Api-Key`) |
| `/api/parametros` | parâmetros do aplicativo (`X-Api-Key`) |
| `/paginas/aplicativos` | aplicativos e chaves |
| `/paginas/parametros` | parâmetros globais e por aplicativo |
| `/paginas/produtos` | exemplo: produtos por aplicativo (só leitura) |
| `/cobertura/` | relatório de cobertura dos testes |

Teste rápido (chave de desenvolvimento do `.env.example`):

```bash
curl -H "X-Api-Key: tpl_dev_troque-esta-chave-0123456789abcd" http://localhost:3030/api/produtos
```

Contrato completo: `.claude/docs/api-contracts.md`. Como um backend passa a usar o serviço: `.claude/docs/integracao.md`.

## Área interna

Login de infraestrutura (não é usuário do aplicativo) que protege o menu `/`, o painel `/paginas/*`, o Swagger, envs,
logs, migrations, infra e a cobertura. Detalhes e variáveis em `.claude/docs/area-interna.md`.

## Variáveis e parâmetros

- **Infraestrutura** (banco, porta, segredos, chaves dos aplicativos): ambiente, validado pelo Joi do `app.module.ts`,
  com o exemplo no `.env.example`.
- **Parâmetros** (regras e endereços que mudam sem deploy): registrados em `shared/utils/parametros.ts` e em
  `<modulo>.parametros.ts`; alterados no painel. Precedência: aplicativo → global → ambiente → padrão. Lidos só por
  `VariaveisAmbienteService.get('CHAVE', aplicativoId)`.

| Parâmetro | Escopo | Padrão | Para quê |
|---|---|---|---|
| `API_PUBLIC_URL` | global | `http://localhost:3030` | endereço público do serviço |
| `PRODUTO_LIMITE_POR_APLICATIVO` (exemplo) | global e aplicativo | `0` (sem limite) | máximo de produtos por aplicativo |

## Testes

**Regra: cobertura de no mínimo 90% nas quatro medidas** (statements, branches, functions e lines), **no total e em cada
módulo**, em todo projeto criado a partir deste template. A trava está no `jest.config.ts`; o `Dockerfile` roda
`npm run test:cov` e **barra a imagem** abaixo dela. A trava nunca baixa e nenhum arquivo sai da cobertura para passar.

| Onde | O que testa |
|---|---|
| `test/unitario/<modulo>/` | service, converter, facade, controller, requests e utils do módulo, com o repository mockado |
| `test/unitario/shared/` | o núcleo (aplicativos e chaves, parâmetros, agendador, guards, banco, área interna) |
| `test/modulo/` | "o módulo sobe": o `AppModule` resolve a injeção sem banco, e cada módulo exporta só a Facade |
| `test/util/` | `mockDe`, `erro`, `silenciarLogs`, catálogo de teste |

```bash
npm test                # tudo
npm run test:shared     # um project
npm run test:produto    # o do módulo de exemplo
npm run test:modulo     # "o módulo sobe"
npm run test:cov        # com a trava; relatório em coverage/ e em /cobertura/ (área interna)
npm run lint:fronteiras # fronteiras do monólito modular
```

No Windows, rode o Jest com a letra do drive em maiúscula (`C:\...`), senão a trava por módulo não acha as pastas.

**Os testes do Produto (`test/unitario/produto/`) são o modelo a copiar** no módulo novo: service (os dois lados de cada
regra), converter, requests (o que passa e o que é recusado), facade, controller e o "módulo sobe".

A cobertura conta services, converters, facades, parâmetros e utils (`collectCoverageFrom`). Controllers e requests têm
teste como modelo, mesmo fora da conta.

**Módulo novo na trava** (`jest.config.ts`): uma linha em `projects` (`projeto('<modulo>', 'unitario/<modulo>')`) e uma em
`coverageThreshold` (`'./src/modules/<modulo>/': TRAVA`), mais o script `test:<modulo>` no `package.json`.

## Deploy (Railway ou outro provedor de contêiner)

1. Crie o banco Postgres e o serviço a partir do `Dockerfile`; health check em `GET /health`; porta `$PORT` (padrão 3030).
2. Defina no painel: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`, `DB_NAME`, `DB_SCHEMA`, `NODE_ENV=production`,
   `ACESSO_INTERNO_SENHA` (10+ caracteres), `ACESSO_INTERNO_SECRET`, `CORS_ORIGINS` (vazio) e **as chaves dos
   aplicativos** (`CHAVE_APLICATIVO_*`).
3. A imagem leva o `.env.example` como `.env`: **o que não for definido no painel vale o do exemplo**, inclusive a chave de
   desenvolvimento. Defina sempre uma chave nova em produção (`openssl rand -hex 32`).
4. Depois de publicar: área interna → Migrations → Executar pendentes → **reiniciar** o serviço. As migrations não rodam
   no start (o comando do `docker-compose.yml`, que as roda, é só para o ambiente local).

## Adicionar um módulo

1. Crie `src/modules/<assunto>/` no formato do `produto`: `<assunto>.module.ts`, `controller/`, `business/`, `model/` e,
   se outro módulo precisar dele, `public/` (Facade e DTOs).
2. Parâmetros do módulo em `<assunto>.parametros.ts`, importado pelo `<assunto>.module.ts`.
3. Migration nova em `src/shared/database/migrations/<timestamp>-<assunto>-<o-que>.ts` (classe terminando com o mesmo
   timestamp de 13 dígitos). Só a FK para `tb_aplicativos` sai do módulo.
4. Registre o módulo no `app.module.ts`; o menu (`MENU_<ASSUNTO>`) e a tag em `ORDEM_MODULOS` no `main.ts`; views em
   `paginas/<assunto>/`.
5. Testes em `test/unitario/<assunto>/`, o project e a trava no `jest.config.ts`, o script no `package.json` e a tabela e o
   `exports` no `test/modulo/app-module.spec.ts`.
6. Atualize os docs (mapa de domínios, módulos, contrato, modelo de dados).
7. Rode `npm run lint:fronteiras`, `npm run build` e `npm run test:cov`.

## Criar um projeto a partir deste template

Copie a pasta (sem `node_modules`, `dist`, `coverage`, `logs` e `.env`) e renomeie:

| O que | Onde |
|---|---|
| Nome `servico-template` | `package.json`, `package-lock.json` (`name`), `docker-compose.yml` (`name` e volume), `src/main.ts`, `paginas/shared/parciais/cabecalho.hbs`, docs |
| Portas 3030 (serviço) e 5450 (Postgres) | `.env.example`, `docker-compose.yml`, `Dockerfile` (`EXPOSE` e `HEALTHCHECK`), `src/main.ts`, `src/app.module.ts`, padrão de `API_PUBLIC_URL` em `shared/utils/parametros.ts` |
| UUID do aplicativo `7d3f1c52-9a4e-4b86-8f0d-2c61e5a7b930` e o nome `Template` | `shared/utils/aplicativos-do-ambiente.ts`, migration `shared-dados-iniciais`, specs `utils` e `aplicativo.service` |
| Variável `CHAVE_APLICATIVO_TEMPLATE` | `app.module.ts`, `aplicativos-do-ambiente.ts`, `.env.example`, os mesmos specs |
| Chave de desenvolvimento e prefixo `tpl_` | `.env.example` (e o mesmo valor no backend que chama), `shared/utils/chave-integracao.ts` e specs |
| Banco `servico_template` e schema `rocklead_template` | `.env.example`, `docker-compose.yml`, `shared/database/data-source.ts`, `shared/database/criar-schema.ts` |
| Tabela `tb_parametros_template` e classe `ParametroTemplate` | migrations do núcleo, `shared/model`, repository e quem os importa |
| Domínio público | parâmetro `API_PUBLIC_URL` (painel, ou o valor na migration `shared-dados-iniciais`) |

Depois: **crie o primeiro módulo de verdade** (seção anterior, com o `produto` como modelo) e **apague o exemplo**.
Faça tudo isso **antes da primeira publicação**.

## Apagar o exemplo Produto

Ordem: **primeiro** crie o módulo novo usando o `produto` como modelo (com os testes); **depois** apague o `produto`.

As migrations do produto saem **antes da primeira publicação** do projeto novo (assim a tabela nunca existe em produção).
No banco local, que já rodou as migrations do exemplo, zere o volume:

```bash
docker compose down -v            # apaga o banco local
docker compose up -d postgres
npm run migration:run
```

**Apagar:**

- `src/modules/produto/`
- `paginas/produto/`
- `test/unitario/produto/`
- `src/shared/database/migrations/1800300000100-produto-schema.ts`
- `src/shared/database/migrations/1800300000101-produto-dados-iniciais.ts`

**Editar:**

| Arquivo | O que tirar |
|---|---|
| `src/app.module.ts` | o `import` e a linha `ProdutoModule` |
| `src/main.ts` | o `import` de `MENU_PRODUTO`, o item no `menu`, `'produto'` em `ORDEM_MODULOS` e a citação na descrição do Swagger |
| `jest.config.ts` | o project `produto` e a trava `./src/modules/produto/` (linhas marcadas com "exemplo do template") |
| `package.json` | o script `test:produto` |
| `test/modulo/app-module.spec.ts` | os `import` de `ProdutoModule` e `ProdutoFacade`, `'tb_produtos'` e o teste "o módulo produto exporta só a Facade" |
| `README.md`, `CLAUDE.md`, `.claude/rules/*.md`, `.claude/docs/{api-contracts,data-model,integracao}.md` | o que descreve o Produto |

O `shared/` e o `interno/` não dependem do produto. Confira que nada sobrou e que continua verde:

```bash
grep -rniE "produto" src test paginas jest.config.ts package.json
npm run lint:fronteiras && npm run build && npm run test:cov
```
