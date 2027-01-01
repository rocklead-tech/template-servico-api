import { DataSource, DataSourceOptions } from 'typeorm';
import { conferirMigrations } from './estado-banco';

/**
 * Schema do Postgres deste serviço (`DB_SCHEMA`).
 *
 * No servidor, cada serviço tem o próprio schema (não é o `public`). O schema fica fixo em TODA conexão, em duas camadas:
 * 1. `schema` do TypeORM: entidades, repositórios e a tabela de migrations saem com o nome do schema na frente;
 * 2. `search_path` de cada conexão do pool (parâmetro `options` do Postgres, aplicado quando a conexão abre): o SQL puro
 *    (migrations e consultas com `query()`) também cai nele.
 *
 * Só o schema no `search_path`, sem o `public`: uma tabela que falta dá erro, em vez de ler a de outro serviço que divida
 * o banco. Não use extensão instalada no `public` (unaccent, uuid-ossp); as funções do `pg_catalog` valem sempre.
 */
const NOME_VALIDO = /^[a-z_][a-z0-9_]{0,62}$/;

/** O schema do ambiente, conferido: só minúsculas, números e `_` (vai no SQL sem parâmetro). */
export function schemaDoBanco(valor: string | null | undefined): string {
  const schema = (valor ?? '').trim();
  if (!NOME_VALIDO.test(schema)) {
    throw new Error(`DB_SCHEMA inválido ou vazio ("${schema}"): use letras minúsculas, números e _ (ex.: rocklead_template).`);
  }
  return schema;
}

/** Opções do TypeORM que fixam o schema (no app.module e no data-source do CLI). `extra` junta com o que já houver. */
export function opcoesDeSchema(
  valor: string | null | undefined,
  extra: Record<string, unknown> = {},
): { schema: string; extra: Record<string, unknown> } {
  const schema = schemaDoBanco(valor);
  return { schema, extra: { ...extra, options: `-c search_path=${schema}` } };
}

/**
 * Ao subir: cria o schema se ainda não existir (banco novo) e confere que a conexão está mesmo nele. Se o caminho do
 * banco ignorar o `search_path` (ex.: um pooler em modo transação que descarta o `options`), o serviço NÃO sobe: gravar
 * no schema errado é pior que ficar fora do ar.
 */
export async function garantirSchema(ds: DataSource, schema: string): Promise<void> {
  const existe = await ds.query('SELECT 1 FROM pg_namespace WHERE nspname = $1', [schema]);
  if (!existe.length) await ds.query(`CREATE SCHEMA IF NOT EXISTS "${schemaDoBanco(schema)}"`);
  const [linha] = await ds.query('SELECT current_schema() AS atual');
  if (linha?.atual !== schema) {
    throw new Error(
      `A conexão com o banco está no schema "${linha?.atual ?? 'nenhum'}", e não no DB_SCHEMA "${schema}". ` +
        'Confira se o pooler aceita o parâmetro "options" da conexão (ou defina o search_path do usuário no banco).',
    );
  }
}

/**
 * `dataSourceFactory` do `TypeOrmModule.forRootAsync`: conecta, garante o schema e confere as migrations antes de
 * qualquer uso do banco (banco sem tabelas: o serviço sobe e avisa; ver `estado-banco.ts`).
 */
export async function conectarNoSchema(opcoes?: DataSourceOptions): Promise<DataSource> {
  if (!opcoes) throw new Error('Opções do banco ausentes.');
  const ds = await new DataSource(opcoes).initialize();
  await garantirSchema(ds, schemaDoBanco((opcoes as { schema?: string }).schema));
  await conferirMigrations(ds);
  return ds;
}
