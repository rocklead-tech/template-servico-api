import { BaseException } from './base.exception';

export class ConflitoException extends BaseException {
  constructor(mensagem: string, code?: string) {
    super(mensagem, 409, code);
  }
}
