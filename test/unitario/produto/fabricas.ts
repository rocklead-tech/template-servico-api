import { ProdutoRequest } from '@modules/produto/controller/request/produto.request';
import { SituacaoProduto } from '@modules/produto/model/enums/situacao-produto';
import { Produto } from '@modules/produto/model/produto';

/**
 * Dados de teste do módulo `produto` (não é spec: o Jest só roda `*.spec.ts`). Cada teste parte de um valor válido e
 * muda só o campo que importa para a regra, o que deixa claro o que está sendo testado.
 */

/** Aplicativo (tenant) dono dos produtos dos testes. */
export const APLICATIVO_ID = 1;

/** Outro aplicativo: o repository não acha os produtos do primeiro para ele (R2). */
export const OUTRO_APLICATIVO_ID = 2;

/** Maior `integer` do Postgres: o último id que pode existir. */
export const MAIOR_ID = 2_147_483_647;

export const CRIADO_EM = new Date('2026-12-31T12:00:00.000Z');
export const ATUALIZADO_EM = new Date('2026-12-31T13:00:00.000Z');

/** Entidade como o repository devolve (preço já convertido em número pelo transformer). */
export function umProduto(campos: Partial<Produto> = {}): Produto {
  return Object.assign(new Produto(), {
    id: 7,
    aplicativoId: APLICATIVO_ID,
    codigo: 'CAN-001',
    nome: 'Caneca',
    descricao: null,
    preco: 39.9,
    situacao: SituacaoProduto.ATIVO,
    criadoEm: CRIADO_EM,
    atualizadoEm: ATUALIZADO_EM,
    excluidoEm: null,
    ...campos,
  });
}

/** Corpo válido do POST/PUT, já validado pelo ValidationPipe. */
export function umProdutoRequest(campos: Partial<ProdutoRequest> = {}): ProdutoRequest {
  return Object.assign(new ProdutoRequest(), { codigo: 'CAN-001', nome: 'Caneca', preco: 39.9, ...campos });
}
