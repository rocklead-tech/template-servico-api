import { BaseException } from '@shared/exception/base.exception';

/** 404 para o que não existe, foi excluído ou é de outro aplicativo (a resposta não diz qual dos três). */
export class ProdutoNaoEncontradoException extends BaseException {
  constructor() {
    super('Produto não encontrado.', 404, 'PRODUTO_NAO_ENCONTRADO');
  }
}
