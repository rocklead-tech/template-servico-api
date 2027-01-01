import { SituacaoProduto } from '../../model/enums/situacao-produto';

/** O produto como os outros módulos o enxergam (nunca a entidade). */
export interface ProdutoDto {
  id: number;
  codigo: string;
  nome: string;
  preco: number;
  situacao: SituacaoProduto;
}
