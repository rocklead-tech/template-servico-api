import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * EXEMPLO do template (módulo `produto`): APAGUE este arquivo, junto com o módulo, ANTES da primeira publicação do
 * projeto criado a partir do template (README, "Apagar o exemplo Produto").
 *
 * O código é único por aplicativo entre os produtos não excluídos.
 */
export class ProdutoSchema1800300000100 implements MigrationInterface {
  name = 'ProdutoSchema1800300000100';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE "tb_produtos" (
        "id" SERIAL NOT NULL,
        "criado_em" timestamptz NOT NULL DEFAULT now(),
        "atualizado_em" timestamptz NOT NULL DEFAULT now(),
        "excluido_em" timestamptz,
        "aplicativo_id" integer NOT NULL,
        "codigo" varchar(40) NOT NULL,
        "nome" varchar(120) NOT NULL,
        "descricao" varchar(1000),
        "preco" numeric(12,2) NOT NULL,
        "situacao" varchar(10) NOT NULL DEFAULT 'ATIVO',
        CONSTRAINT "tb_produtos_pkey" PRIMARY KEY (id),
        CONSTRAINT "tb_produtos_aplicativo_id_fkey" FOREIGN KEY (aplicativo_id) REFERENCES tb_aplicativos(id),
        CONSTRAINT "CK_produtos_preco" CHECK (preco >= 0),
        CONSTRAINT "CK_produtos_situacao" CHECK (situacao IN ('ATIVO', 'INATIVO'))
      )`);
    await q.query(`CREATE UNIQUE INDEX "UQ_produtos_codigo" ON tb_produtos (aplicativo_id, codigo) WHERE (excluido_em IS NULL)`);
    await q.query(`CREATE INDEX "IDX_produtos_aplicativo_nome" ON tb_produtos (aplicativo_id, nome)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "tb_produtos" CASCADE`);
  }
}
