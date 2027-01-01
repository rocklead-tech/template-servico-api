import { EscopoParametro, OpcaoParametro, TipoParametro } from '../../utils/parametros';

/** De onde vem o valor que está valendo: do aplicativo, do global (painel), do ambiente, o padrão ou nenhum. */
export type OrigemParametro = 'aplicativo' | 'global' | 'ambiente' | 'padrao' | 'vazio';

/** Um parâmetro na tela. Segredo nunca volta: só `preenchido` e a máscara com o final. */
export interface ParametroResponse {
  chave: string;
  rotulo: string;
  descricao: string;
  tipo: TipoParametro;
  escopo: EscopoParametro;
  unidade: string | null;
  min: number | null;
  max: number | null;
  opcoes: OpcaoParametro[];
  formato: string | null;
  mensagemFormato: string | null;
  valor: string | null;
  preenchido: boolean;
  mascara: string | null;
  origem: OrigemParametro;
  padrao: string | null;
  atualizadoPor: string | null;
  atualizadoEm: Date | null;
}
