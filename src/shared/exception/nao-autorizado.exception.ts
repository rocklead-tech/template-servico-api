import { BaseException } from './base.exception';

export class NaoAutorizadoException extends BaseException {
  constructor(mensagem = 'Token ausente ou inválido.') {
    super(mensagem, 401);
  }
}
