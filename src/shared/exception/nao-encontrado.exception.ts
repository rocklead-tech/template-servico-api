import { BaseException } from './base.exception';

export class NaoEncontradoException extends BaseException {
  constructor(recurso: string, id: string | number) {
    super(`Não encontrado: ${recurso} ${id}.`, 404);
  }
}
