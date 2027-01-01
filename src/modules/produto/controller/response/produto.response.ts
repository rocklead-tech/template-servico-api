import { SituacaoProduto } from '../../model/enums/situacao-produto';

export interface ProdutoResponse {
  id: number;
  codigo: string;
  nome: string;
  descricao: string | null;
  preco: number;
  situacao: SituacaoProduto;
  criadoEm: Date;
  atualizadoEm: Date;
}
