import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  bancoPronto,
  conferirMigrations,
  definirPendentesParaTeste,
  migrationsPendentes,
  podeLerTabela,
  podeUsarBanco,
  tabelasExistentes,
} from '@shared/database/estado-banco';

/** Banco sem as tabelas (migrations pendentes): igual nos sete backends. */
describe('estado do banco (migrations pendentes)', () => {
  let aviso: jest.SpyInstance;

  function ds(tabelaExiste: boolean, executadas: string[] = [], tabelas: string[] = []): DataSource {
    const query = jest.fn(async (sql: string) => {
      if (sql.includes('to_regclass')) return [{ existe: tabelaExiste }];
      if (sql.includes('information_schema.tables')) return tabelas.map((table_name) => ({ table_name }));
      return executadas.map((name) => ({ name }));
    });
    return { options: { migrationsTableName: 'migrations_x' }, migrations: [{ name: 'A1' }, { name: 'B2' }], query } as unknown as DataSource;
  }

  const consultouTabelas = (banco: DataSource) =>
    (banco.query as jest.Mock).mock.calls.some(([sql]) => String(sql).includes('information_schema.tables'));

  beforeEach(() => {
    aviso = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    definirPendentesParaTeste([]);
  });

  afterEach(() => {
    aviso.mockRestore();
    definirPendentesParaTeste([]);
  });

  it('banco novo (sem a tabela de migrations): todas pendentes, sem ler a tabela', async () => {
    const banco = ds(false);
    expect(await migrationsPendentes(banco)).toEqual(['A1', 'B2']);
    expect(banco.query).toHaveBeenCalledTimes(1);
    expect(banco.query).toHaveBeenCalledWith('SELECT to_regclass($1) IS NOT NULL AS existe', ['migrations_x']);
  });

  it('só as que não estão na tabela de migrations', async () => {
    expect(await migrationsPendentes(ds(true, ['A1']))).toEqual(['B2']);
    expect(await migrationsPendentes(ds(true, ['A1', 'B2']))).toEqual([]);
  });

  it('sem nome de tabela configurado, usa "migrations"', async () => {
    const banco = ds(false);
    (banco as unknown as { options: object }).options = {};
    await migrationsPendentes(banco);
    expect(banco.query).toHaveBeenCalledWith(expect.any(String), ['migrations']);
  });

  it('ao subir com migration pendente: avisa (WARN) e bloqueia as rotinas automáticas', async () => {
    await conferirMigrations(ds(false));
    expect(bancoPronto()).toBe(false);
    expect(aviso).toHaveBeenCalledWith(expect.stringContaining('2 migration(s) pendente(s) (A1, B2)'));
    expect(aviso).toHaveBeenCalledWith(expect.stringContaining('reinicie o serviço'));
  });

  it('com tudo rodado: libera sem avisar', async () => {
    await conferirMigrations(ds(true, ['A1', 'B2']));
    expect(bancoPronto()).toBe(true);
    expect(podeUsarBanco('Rotina')).toBe(true);
    expect(aviso).not.toHaveBeenCalled();
  });

  it('podeUsarBanco: recusa e avisa uma vez por rotina', () => {
    definirPendentesParaTeste(['A1']);
    expect(podeUsarBanco('Rotina X')).toBe(false);
    expect(podeUsarBanco('Rotina X')).toBe(false);
    expect(podeUsarBanco('Rotina Y')).toBe(false);
    expect(aviso).toHaveBeenCalledTimes(2);
    expect(aviso).toHaveBeenCalledWith(expect.stringContaining('Rotina X: não rodou'));
  });

  it('depois de rodar as migrations (área interna), libera e volta a avisar se faltar de novo', async () => {
    definirPendentesParaTeste(['A1']);
    podeUsarBanco('Rotina X');
    await conferirMigrations(ds(true, ['A1', 'B2']));
    expect(podeUsarBanco('Rotina X')).toBe(true);
    await conferirMigrations(ds(true, ['A1']));
    aviso.mockClear();
    expect(podeUsarBanco('Rotina X')).toBe(false);
    expect(aviso).toHaveBeenCalledTimes(1);
  });

  describe('tabelasExistentes', () => {
    it('lista as tabelas do schema atual, em um Set', async () => {
      const banco = ds(true, [], ['tb_a', 'tb_b']);
      expect(await tabelasExistentes(banco)).toEqual(new Set(['tb_a', 'tb_b']));
      expect(banco.query).toHaveBeenCalledWith(expect.stringContaining('current_schema()'));
    });

    it('schema vazio: Set vazio', async () => {
      expect((await tabelasExistentes(ds(true))).size).toBe(0);
    });
  });

  describe('conferirMigrations e as tabelas', () => {
    it('com pendentes: consulta as tabelas existentes', async () => {
      const banco = ds(true, ['A1'], ['tb_parametros_x']);
      await conferirMigrations(banco);
      expect(consultouTabelas(banco)).toBe(true);
      expect(podeLerTabela('tb_parametros_x', 'Leitura')).toBe(true);
    });

    it('sem pendentes: não consulta as tabelas', async () => {
      const banco = ds(true, ['A1', 'B2'], ['tb_parametros_x']);
      await conferirMigrations(banco);
      expect(consultouTabelas(banco)).toBe(false);
      expect(bancoPronto()).toBe(true);
    });

    it('depois de rodar tudo, esquece as tabelas guardadas', async () => {
      await conferirMigrations(ds(true, ['A1'], ['tb_x']));
      await conferirMigrations(ds(true, ['A1', 'B2']));
      definirPendentesParaTeste(['Z']);
      expect(podeLerTabela('tb_x', 'Leitura')).toBe(false);
    });
  });

  describe('podeLerTabela', () => {
    it('banco pronto: lê, sem avisar', () => {
      definirPendentesParaTeste([]);
      expect(podeLerTabela('tb_parametros_x', 'Leitura')).toBe(true);
      expect(aviso).not.toHaveBeenCalled();
    });

    it('migration pendente e a tabela existe: lê, sem avisar', () => {
      definirPendentesParaTeste(['A1'], ['tb_parametros_x']);
      expect(podeLerTabela('tb_parametros_x', 'Leitura')).toBe(true);
      expect(aviso).not.toHaveBeenCalled();
    });

    it('migration pendente e a tabela não existe (banco novo): recusa e avisa uma vez só', () => {
      definirPendentesParaTeste(['A1'], ['tb_outra']);
      expect(podeLerTabela('tb_parametros_x', 'Leitura')).toBe(false);
      expect(podeLerTabela('tb_parametros_x', 'Leitura')).toBe(false);
      expect(aviso).toHaveBeenCalledTimes(1);
      expect(aviso).toHaveBeenCalledWith(expect.stringContaining('Leitura: não rodou'));
    });

    it('a tabela existente não libera as rotinas automáticas (podeUsarBanco)', () => {
      definirPendentesParaTeste(['A1'], ['tb_parametros_x']);
      expect(podeLerTabela('tb_parametros_x', 'Leitura')).toBe(true);
      expect(podeUsarBanco('Rotina X')).toBe(false);
    });
  });

  describe('definirPendentesParaTeste', () => {
    it('sem o 2º parâmetro: nenhuma tabela existe', () => {
      definirPendentesParaTeste(['A1']);
      expect(podeLerTabela('tb_x', 'Leitura')).toBe(false);
    });

    it('com tabelas: troca as anteriores e zera os avisos', () => {
      definirPendentesParaTeste(['A1'], ['tb_x']);
      expect(podeLerTabela('tb_y', 'Leitura')).toBe(false);
      definirPendentesParaTeste(['A1'], ['tb_y']);
      expect(podeLerTabela('tb_x', 'Leitura')).toBe(false);
      expect(podeLerTabela('tb_y', 'Leitura')).toBe(true);
      expect(aviso).toHaveBeenCalledTimes(2);
    });
  });
});
