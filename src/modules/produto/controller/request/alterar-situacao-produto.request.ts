import { IsEnum } from 'class-validator';
import { SituacaoProduto } from '../../model/enums/situacao-produto';

export class AlterarSituacaoProdutoRequest {
  @IsEnum(SituacaoProduto)
  situacao: SituacaoProduto;
}
