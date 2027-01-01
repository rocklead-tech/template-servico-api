import { Transform } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { aparar, paraInteiro } from '@shared/controller/request/validadores';
import { SituacaoProduto } from '../../model/enums/situacao-produto';

/** Query da listagem. */
export class ListarProdutosRequest {
  /** Parte do nome ou do código, sem diferenciar maiúsculas. */
  @Transform(aparar)
  @IsOptional()
  @IsString()
  @MaxLength(120)
  busca?: string;

  @IsOptional()
  @IsEnum(SituacaoProduto)
  situacao?: SituacaoProduto;

  @Transform(paraInteiro)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  pagina: number = 1;

  @Transform(paraInteiro)
  @IsInt()
  @Min(1)
  @Max(100)
  limite: number = 10;
}
