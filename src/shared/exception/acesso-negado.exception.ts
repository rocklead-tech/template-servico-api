import { BaseException } from './base.exception';

export class AcessoNegadoException extends BaseException {
  constructor(mensagem = 'Acesso negado. Permissão insuficiente.', code?: string) {
    super(mensagem, 403, code);
  }
}
