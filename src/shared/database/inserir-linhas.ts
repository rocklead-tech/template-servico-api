import { QueryRunner } from 'typeorm';

/** Uma linha de dados iniciais: cada valor como texto (ou null), convertido para o tipo da coluna no SQL. */
export type Linha = (string | null)[];

/**
 * INSERT de várias linhas com parâmetros (`$1::tipo`), em lotes de 200, sem montar SQL com o valor. Fica fora da pasta
 * `migrations/` (o TypeORM carrega tudo o que estiver lá como migration).
 */
export async function inserir(q: QueryRunner, tabela: string, colunas: [string, string][], linhas: Linha[]): Promise<void> {
  for (let i = 0; i < linhas.length; i += 200) {
    const lote = linhas.slice(i, i + 200);
    const valores = lote.map((_, l) => `(${colunas.map(([, tipo], c) => `$${l * colunas.length + c + 1}::${tipo}`).join(', ')})`);
    await q.query(`INSERT INTO "${tabela}" (${colunas.map(([nome]) => `"${nome}"`).join(', ')}) VALUES ${valores.join(', ')}`, lote.flat());
  }
}
