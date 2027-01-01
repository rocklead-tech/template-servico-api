import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

/** Um parâmetro alterado. `valor` vazio ou null = tirar o valor deste nível. */
export class ParametroAlteracaoRequest {
  @IsString() @Matches(/^[A-Z][A-Z0-9_]{1,79}$/, { message: 'Chave inválida.' })
  chave: string;

  @IsOptional() @IsString() @MaxLength(2000)
  valor?: string | null;
}
