import { HttpException } from '@nestjs/common';

/** Exceção do projeto. `code` (opcional) vai no corpo do erro para o projeto tratar sem ler o texto (ex.: `CODIGO_EM_USO`). */
export class BaseException extends HttpException {
  constructor(mensagem: string, statusCode: number, code?: string) {
    super({ mensagem, statusCode, ...(code ? { code } : {}) }, statusCode);
  }
}
