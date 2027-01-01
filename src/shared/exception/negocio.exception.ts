import { BaseException } from './base.exception';

export class NegocioException extends BaseException {
  constructor(mensagem: string, code?: string) {
    super(mensagem, 422, code);
  }
}
