import { DataSource } from 'typeorm';
import { garantirSchema, opcoesDeSchema, schemaDoBanco } from '@shared/database/schema-banco';

/** Schema do banco (DB_SCHEMA): igual nos quatro backends. */
describe('schema do banco (DB_SCHEMA)', () => {
  it.each(['public', 'loja', 'servico_template', '_x1'])('aceita "%s"', (s) => {
    expect(schemaDoBanco(` ${s} `)).toBe(s);
  });

  it.each(['', '   ', undefined, null, 'Loja', '1abc', 'meu-schema', 'a b', 'x;drop table y', 'a'.repeat(64)])('recusa %p', (s) => {
    expect(() => schemaDoBanco(s as string)).toThrow(/DB_SCHEMA inválido/);
  });

  it('fixa o schema no TypeORM e o search_path de cada conexão (só o schema, sem o public), mantendo o extra', () => {
    expect(opcoesDeSchema('loja')).toEqual({ schema: 'loja', extra: { options: '-c search_path=loja' } });
    expect(opcoesDeSchema('loja', { family: 4 })).toEqual({ schema: 'loja', extra: { family: 4, options: '-c search_path=loja' } });
  });

  function banco(existe: boolean, atual: string | null) {
    const query = jest.fn(async (sql: string) => {
      if (sql.includes('pg_namespace')) return existe ? [{ '?column?': 1 }] : [];
      if (sql.includes('current_schema')) return [{ atual }];
      return [];
    });
    return { ds: { query } as unknown as DataSource, query };
  }

  it('schema que já existe: não cria e confere que a conexão está nele', async () => {
    const { ds, query } = banco(true, 'loja');
    await garantirSchema(ds, 'loja');
    expect(query).toHaveBeenCalledWith('SELECT 1 FROM pg_namespace WHERE nspname = $1', ['loja']);
    expect(query.mock.calls.some(([sql]) => String(sql).startsWith('CREATE SCHEMA'))).toBe(false);
  });

  it('banco novo: cria o schema', async () => {
    const { ds, query } = banco(false, 'loja');
    await garantirSchema(ds, 'loja');
    expect(query).toHaveBeenCalledWith('CREATE SCHEMA IF NOT EXISTS "loja"');
  });

  it('conexão fora do schema (pooler ignorou o search_path): não sobe', async () => {
    await expect(garantirSchema(banco(true, 'public').ds, 'loja')).rejects.toThrow(/schema "public", e não no DB_SCHEMA "loja"/);
    await expect(garantirSchema(banco(true, null).ds, 'loja')).rejects.toThrow(/schema "nenhum"/);
  });
});
