export interface Paginacao {
  pagina: number;
  limite: number;
  total: number;
  totalPaginas: number;
}

export interface Retorno<T> {
  dados: T[];
  paginacao: Paginacao | Record<string, never>;
  mensagem: string;
}

export function criarRetorno<T>(
  dados: T | T[],
  mensagem = '',
  paginacao?: Paginacao,
): Retorno<T> {
  return {
    dados: Array.isArray(dados) ? dados : [dados],
    paginacao: paginacao ?? {},
    mensagem,
  };
}

export function criarRetornoLista<T>(
  dados: T[],
  total: number,
  pagina: number,
  limite: number,
  mensagem = '',
): Retorno<T> {
  return {
    dados,
    paginacao: {
      pagina,
      limite,
      total,
      totalPaginas: Math.ceil(total / limite),
    },
    mensagem,
  };
}

export function criarRetornoVazio(mensagem = ''): Retorno<never> {
  return {
    dados: [],
    paginacao: {},
    mensagem,
  };
}
