import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, ValidateNested } from 'class-validator';
import { ParametroAlteracaoRequest } from './parametro-alteracao.request';

export class SalvarParametrosRequest {
  @IsArray() @ArrayMinSize(1, { message: 'Nada para salvar.' }) @ArrayMaxSize(100)
  @ValidateNested({ each: true }) @Type(() => ParametroAlteracaoRequest)
  alteracoes: ParametroAlteracaoRequest[];
}
