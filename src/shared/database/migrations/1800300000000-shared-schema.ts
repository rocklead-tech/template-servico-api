import { MigrationInterface, QueryRunner } from 'typeorm';

/** Núcleo (`shared`): aplicativos (o tenant de todos os módulos) e parâmetros. */
export class SharedSchema1800300000000 implements MigrationInterface {
  name = 'SharedSchema1800300000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE "tb_aplicativos" (
        "id" SERIAL NOT NULL,
        "criado_em" timestamptz NOT NULL DEFAULT now(),
        "atualizado_em" timestamptz NOT NULL DEFAULT now(),
        "excluido_em" timestamptz,
        "uuid" uuid NOT NULL,
        "nome" varchar(120) NOT NULL,
        "chave_hash" varchar(64),
        "chave_prefixo" varchar(16),
        "chave_gerada_em" timestamptz,
        CONSTRAINT "tb_aplicativos_pkey" PRIMARY KEY (id)
      )`);
    await q.query(`CREATE UNIQUE INDEX "UQ_aplicativos_chave" ON tb_aplicativos (chave_hash)`);
    await q.query(`CREATE UNIQUE INDEX "UQ_aplicativos_uuid" ON tb_aplicativos (uuid)`);

    await q.query(`
      CREATE TABLE "tb_parametros_template" (
        "id" SERIAL NOT NULL,
        "criado_em" timestamptz NOT NULL DEFAULT now(),
        "atualizado_em" timestamptz NOT NULL DEFAULT now(),
        "excluido_em" timestamptz,
        "aplicativo_id" integer,
        "chave" varchar(80) NOT NULL,
        "valor" text,
        "atualizado_por" varchar(160),
        CONSTRAINT "tb_parametros_template_pkey" PRIMARY KEY (id),
        CONSTRAINT "tb_parametros_template_aplicativo_id_fkey" FOREIGN KEY (aplicativo_id) REFERENCES tb_aplicativos(id) ON DELETE CASCADE
      )`);
    await q.query(
      `CREATE UNIQUE INDEX "UQ_parametros_template_aplicativo" ON tb_parametros_template (aplicativo_id, chave) WHERE (aplicativo_id IS NOT NULL)`,
    );
    await q.query(`CREATE UNIQUE INDEX "UQ_parametros_template_global" ON tb_parametros_template (chave) WHERE (aplicativo_id IS NULL)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "tb_parametros_template" CASCADE`);
    await q.query(`DROP TABLE IF EXISTS "tb_aplicativos" CASCADE`);
  }
}
