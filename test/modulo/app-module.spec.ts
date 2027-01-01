import { Test } from '@nestjs/testing';
import { DataSource, DataSourceOptions } from 'typeorm';

// Variáveis que o Joi do AppModule exige (valores fictícios: nada conecta).
Object.assign(process.env, {
  DB_HOST: 'banco-que-nao-existe',
  DB_USER: 'x',
  DB_PASS: 'x',
  DB_NAME: 'x',
  DB_SCHEMA: 'public',
});

// Sem banco: o DataSource só monta os metadados das entidades (pega entidade mal mapeada), sem conectar.
jest.mock('@shared/database/schema-banco', () => {
  const real = jest.requireActual('@shared/database/schema-banco');
  return {
    ...real,
    conectarNoSchema: async (opcoes: DataSourceOptions) => {
      const ds = new DataSource(opcoes);
      await (ds as unknown as { buildMetadatas(): Promise<void> }).buildMetadatas();
      // O TypeOrmModule chama initialize() (conectar) se não estiver iniciado, e destroy() ao fechar.
      Object.assign(ds, { isInitialized: true, destroy: async () => undefined });
      return ds;
    },
  };
});

import { AppModule } from '../../src/app.module';
import { SharedModule } from '@shared/shared.module';
import { AplicativoService } from '@shared/business/service/aplicativo.service';
import { VariaveisAmbienteService } from '@shared/business/service/variaveis-ambiente.service';
import { ProdutoModule } from '@modules/produto/produto.module';
import { ProdutoFacade } from '@modules/produto/public/produto.facade';

/**
 * "O módulo sobe": o AppModule resolve a injeção de dependências de todos os providers e controllers (provider faltando,
 * ciclo, entidade mal mapeada) antes do deploy. Também confere a fronteira: o núcleo exporta só o que os módulos
 * podem injetar, e cada módulo exporta só a Facade.
 */
describe('AppModule', () => {
  it('sobe: providers e controllers resolvem, com as entidades de todos os módulos', async () => {
    const app = await Test.createTestingModule({ imports: [AppModule] }).compile();
    expect(app.get(AplicativoService)).toBeDefined();
    expect(app.get(VariaveisAmbienteService)).toBeDefined();
    const ds = app.get(DataSource);
    expect(ds.entityMetadatas.map((m) => m.tableName).sort()).toEqual([
      'tb_aplicativos',
      'tb_parametros_template',
      'tb_produtos',
    ]);
    await app.close();
  }, 60_000);

  it('o núcleo exporta só a transação, as variáveis, os aplicativos, o agendador e o registro do painel', () => {
    const nomes = (Reflect.getMetadata('exports', SharedModule) as { name: string }[]).map((e) => e.name).sort();
    expect(nomes).toEqual(['AgendadorService', 'AplicativoService', 'RegistroPainel', 'TransacaoRepository', 'VariaveisAmbienteService']);
  });

  it('o módulo produto exporta só a Facade', () => {
    expect(Reflect.getMetadata('exports', ProdutoModule)).toEqual([ProdutoFacade]);
  });
});
