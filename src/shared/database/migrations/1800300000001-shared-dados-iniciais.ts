import { MigrationInterface, QueryRunner } from 'typeorm';
import { inserir, Linha } from '../inserir-linhas';

/**
 * Dados iniciais do núcleo: o aplicativo `Template` (a chave vem do ambiente, na subida, por
 * `CHAVE_APLICATIVO_TEMPLATE`) e a linha de cada parâmetro global do núcleo, sem valor (vale o ambiente ou o padrão).
 */
const APLICATIVOS: [string, string][] = [
  ['uuid', 'uuid'],
  ['nome', 'varchar(120)'],
];
const APLICATIVOS_LINHAS: Linha[] = [['7d3f1c52-9a4e-4b86-8f0d-2c61e5a7b930', 'Template']];

const PARAMETROS: [string, string][] = [
  ['aplicativo_id', 'integer'],
  ['chave', 'varchar(80)'],
  ['valor', 'text'],
  ['atualizado_por', 'varchar(160)'],
];
const PARAMETROS_LINHAS: Linha[] = [[null, 'API_PUBLIC_URL', null, 'migration (dados iniciais)']];

export class SharedDadosIniciais1800300000001 implements MigrationInterface {
  name = 'SharedDadosIniciais1800300000001';

  public async up(q: QueryRunner): Promise<void> {
    await inserir(q, 'tb_aplicativos', APLICATIVOS, APLICATIVOS_LINHAS);
    await inserir(q, 'tb_parametros_template', PARAMETROS, PARAMETROS_LINHAS);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM "tb_parametros_template"`);
    await q.query(`DELETE FROM "tb_aplicativos"`);
  }
}
