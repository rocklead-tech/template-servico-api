import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * EXEMPLO do template (módulo `produto`): APAGUE este arquivo, junto com o módulo, ANTES da primeira publicação do
 * projeto criado a partir do template (README, "Apagar o exemplo Produto").
 *
 * Quatro produtos do aplicativo `Template` e a linha do parâmetro do módulo (sem valor). Inserção idempotente.
 */
const APLICATIVO_TEMPLATE = '7d3f1c52-9a4e-4b86-8f0d-2c61e5a7b930';

const PRODUTOS: [codigo: string, nome: string, descricao: string | null, preco: string, situacao: string][] = [
  ['CAN-001', 'Caneca', 'Caneca de cerâmica de 300 ml.', '39.90', 'ATIVO'],
  ['CAM-001', 'Camiseta', 'Camiseta de algodão.', '59.90', 'ATIVO'],
  ['CAD-001', 'Caderno', null, '24.50', 'ATIVO'],
  ['BON-001', 'Boné', 'Fora de linha.', '45.00', 'INATIVO'],
];

export class ProdutoDadosIniciais1800300000101 implements MigrationInterface {
  name = 'ProdutoDadosIniciais1800300000101';

  public async up(q: QueryRunner): Promise<void> {
    for (const produto of PRODUTOS) {
      await q.query(
        `INSERT INTO tb_produtos (aplicativo_id, codigo, nome, descricao, preco, situacao)
         SELECT id, $2, $3, $4, $5::numeric, $6 FROM tb_aplicativos WHERE uuid = $1::uuid
         ON CONFLICT (aplicativo_id, codigo) WHERE (excluido_em IS NULL) DO NOTHING`,
        [APLICATIVO_TEMPLATE, ...produto],
      );
    }
    await q.query(
      `INSERT INTO tb_parametros_template (aplicativo_id, chave, valor, atualizado_por)
       VALUES (NULL, 'PRODUTO_LIMITE_POR_APLICATIVO', NULL, 'migration (dados iniciais)')
       ON CONFLICT (chave) WHERE (aplicativo_id IS NULL) DO NOTHING`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(
      `DELETE FROM tb_produtos WHERE codigo = ANY($2) AND aplicativo_id = (SELECT id FROM tb_aplicativos WHERE uuid = $1::uuid)`,
      [APLICATIVO_TEMPLATE, PRODUTOS.map(([codigo]) => codigo)],
    );
    await q.query(`DELETE FROM tb_parametros_template WHERE aplicativo_id IS NULL AND chave = 'PRODUTO_LIMITE_POR_APLICATIVO'`);
  }
}
