import { GrupoParametrosResponse } from '../../controller/response/grupo-parametros.response';
import { OrigemParametro, ParametroResponse } from '../../controller/response/parametro.response';
import { ParametroTemplate } from '../../model/parametro-template';
import { aceitaEscopo, CATALOGO_PARAMETROS, DefinicaoParametro, GRUPOS_PARAMETROS, mascararSegredo } from '../../utils/parametros';

export interface ValorEfetivo {
  valor: string | null;
  origem: OrigemParametro;
}

function paraParametro(def: DefinicaoParametro, efetivo: ValorEfetivo, linha: ParametroTemplate | undefined): ParametroResponse {
  const segredo = def.tipo === 'segredo';
  const gravadaAqui = linha?.valor != null;
  return {
    chave: def.chave,
    rotulo: def.rotulo,
    descricao: def.descricao,
    tipo: def.tipo,
    escopo: def.escopo,
    unidade: def.unidade ?? null,
    min: def.min ?? null,
    max: def.max ?? null,
    opcoes: def.opcoes ?? [],
    formato: def.formato?.source ?? null,
    mensagemFormato: def.mensagemFormato ?? null,
    valor: segredo ? null : efetivo.valor,
    preenchido: efetivo.valor !== null,
    mascara: segredo ? mascararSegredo(efetivo.valor) : null,
    origem: efetivo.origem,
    padrao: segredo ? null : def.padrao ?? null,
    atualizadoPor: gravadaAqui ? linha!.atualizadoPor : null,
    atualizadoEm: gravadaAqui ? linha!.atualizadoEm : null,
  };
}

/**
 * Grupos de parâmetros de um nível (global = `aplicativoId` null, ou um aplicativo), só com os parâmetros que aceitam
 * aquele nível, na ordem do catálogo. `linhas` são as do próprio nível (quem alterou e quando).
 */
export function paraGruposDeParametros(
  aplicativoId: number | null,
  linhas: ParametroTemplate[],
  efetivo: (chave: string) => ValorEfetivo,
): GrupoParametrosResponse[] {
  const porChave = new Map(linhas.map((l) => [l.chave, l]));
  return GRUPOS_PARAMETROS.map((g) => ({
    id: g.id,
    titulo: g.titulo,
    descricao: g.descricao,
    parametros: CATALOGO_PARAMETROS.filter((d) => d.grupo === g.id && aceitaEscopo(d, aplicativoId)).map((d) =>
      paraParametro(d, efetivo(d.chave), porChave.get(d.chave)),
    ),
  })).filter((g) => g.parametros.length > 0);
}
