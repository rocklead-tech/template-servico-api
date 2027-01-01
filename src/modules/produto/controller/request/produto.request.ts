import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { aparar, apararOuNulo, EhValorMonetario } from '@shared/controller/request/validadores';
import { SituacaoProduto } from '../../model/enums/situacao-produto';

/** Corpo do cadastro (POST) e da alteração (PUT). */
export class ProdutoRequest {
  @Transform(aparar)
  @IsString()
  @Length(1, 40)
  @Matches(/^[A-Za-z0-9._-]+$/, { message: 'codigo aceita só letras, números, ponto, traço e sublinhado' })
  codigo: string;

  @Transform(aparar)
  @IsString()
  @Length(2, 120)
  nome: string;

  @Transform(apararOuNulo)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  descricao?: string | null;

  @EhValorMonetario(9_999_999_999.99)
  preco: number;

  /** Ausente: na criação vale ATIVO; na alteração, mantém a atual. */
  @IsOptional()
  @IsEnum(SituacaoProduto)
  situacao?: SituacaoProduto;
}
