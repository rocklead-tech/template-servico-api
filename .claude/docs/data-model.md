# Modelo de dados do servico-template

Postgres 16, schema próprio (`DB_SCHEMA`, local `rocklead_template`). `synchronize: false`; tudo por migration em
`src/shared/database/migrations/`. Instantes em `timestamptz`.

Colunas comuns (`ModeloBase`): `id` (serial), `criado_em`, `atualizado_em`, `excluido_em` (exclusão lógica).

## `tb_aplicativos` (shared): o tenant

| Coluna | Tipo | Observação |
|---|---|---|
| `uuid` | uuid, único | o mesmo do aplicativo no servico-autenticacao |
| `nome` | varchar(120) | |
| `chave_hash` | varchar(64), único, null | SHA-256 da chave de integração |
| `chave_prefixo` | varchar(16), null | para reconhecer a chave em uso |
| `chave_gerada_em` | timestamptz, null | |

## `tb_parametros_template` (shared)

`aplicativo_id` (null = global; FK com `ON DELETE CASCADE`), `chave` varchar(80), `valor` text null, `atualizado_por`
varchar(160). Índices únicos parciais: `(aplicativo_id, chave)` por aplicativo e `(chave)` global.

## `tb_produtos` (módulo `produto`, EXEMPLO)

| Coluna | Tipo | Observação |
|---|---|---|
| `aplicativo_id` | integer, FK `tb_aplicativos` | tenant |
| `codigo` | varchar(40) | maiúsculas |
| `nome` | varchar(120) | |
| `descricao` | varchar(1000), null | |
| `preco` | numeric(12,2), `CHECK >= 0` | vira número na entidade |
| `situacao` | varchar(10), `CHECK IN ('ATIVO','INATIVO')` | padrão `ATIVO` |

- `UQ_produtos_codigo`: único parcial `(aplicativo_id, codigo) WHERE excluido_em IS NULL`.
- `IDX_produtos_aplicativo_nome`: `(aplicativo_id, nome)`.

## Migrations

| Arquivo | Conteúdo |
|---|---|
| `1800300000000-shared-schema` | `tb_aplicativos`, `tb_parametros_template` |
| `1800300000001-shared-dados-iniciais` | aplicativo `Template`; linha de `API_PUBLIC_URL` sem valor |
| `1800300000100-produto-schema` | EXEMPLO: `tb_produtos` |
| `1800300000101-produto-dados-iniciais` | EXEMPLO: 4 produtos (idempotente) e a linha do parâmetro do módulo |

Tabela de controle: `tb_migrations`.
