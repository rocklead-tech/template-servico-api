import { ParametroResponse } from './parametro.response';

export interface GrupoParametrosResponse {
  id: string;
  titulo: string;
  descricao: string;
  parametros: ParametroResponse[];
}
