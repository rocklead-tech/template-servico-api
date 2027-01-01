import { ProdutoRequest } from '../../controller/request/produto.request';
import { ProdutoResponse } from '../../controller/response/produto.response';
import { SituacaoProduto } from '../../model/enums/situacao-produto';
import { Produto } from '../../model/produto';
import { ProdutoDto } from '../../public/dtos/produto.dto';

/** O código é gravado em maiúsculas (e a busca de duplicado usa o mesmo formato). */
export function normalizarCodigo(codigo: string): string {
  return codigo.trim().toUpperCase();
}

/** Dados do Request aplicados sobre o que já existe (`atual`), ou um produto novo do aplicativo. */
export function paraProduto(aplicativoId: number, dados: ProdutoRequest, atual?: Produto): Produto {
  return Object.assign(atual ?? new Produto(), {
    aplicativoId,
    codigo: normalizarCodigo(dados.codigo),
    nome: dados.nome.trim(),
    descricao: dados.descricao?.trim() || null,
    preco: dados.preco,
    situacao: dados.situacao ?? atual?.situacao ?? SituacaoProduto.ATIVO,
  });
}

export function paraProdutoResponse(produto: Produto): ProdutoResponse {
  return {
    id: produto.id,
    codigo: produto.codigo,
    nome: produto.nome,
    descricao: produto.descricao ?? null,
    preco: produto.preco,
    situacao: produto.situacao,
    criadoEm: produto.criadoEm,
    atualizadoEm: produto.atualizadoEm,
  };
}

export function paraProdutoDto(produto: Produto): ProdutoDto {
  return { id: produto.id, codigo: produto.codigo, nome: produto.nome, preco: produto.preco, situacao: produto.situacao };
}
