import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { FastifyReply } from 'fastify';
import { BaseException } from './base.exception';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(`shared/${GlobalExceptionFilter.name}`);

  catch(excecao: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const resposta = ctx.getResponse<FastifyReply>();

    let statusCode = 500;
    let mensagem = 'Ocorreu um erro inesperado. Tente novamente.';
    // Campos extras de exceções com corpo próprio (ex.: `code` e dados que o projeto cliente trata).
    let extras: Record<string, unknown> = {};

    if (excecao instanceof BaseException) {
      statusCode = excecao.getStatus();
      const corpo = excecao.getResponse() as any;
      mensagem = corpo.mensagem ?? excecao.message;
      if (corpo.code) extras = { code: corpo.code };
    } else if (excecao instanceof HttpException) {
      statusCode = excecao.getStatus();
      const corpo = excecao.getResponse();
      if (typeof corpo === 'object' && corpo !== null) {
        const { mensagem: m, message, statusCode: _s, error: _e, ...resto } = corpo as any;
        mensagem = m ?? message ?? excecao.message;
        extras = resto;
      } else {
        mensagem = String(corpo);
      }
    }

    // 503 do provedor é esperado (fora do ar ou recusou): vai como aviso, sem a pilha.
    if (statusCode >= 500 && statusCode !== 503) {
      const stack = (excecao as Error)?.stack ?? String(excecao);
      this.logger.error(`Erro inesperado: ${(excecao as Error)?.message ?? String(excecao)}`, stack);
    } else {
      this.logger.warn(`Erro de cliente [${statusCode}]: ${mensagem}`);
    }

    resposta.status(statusCode).send({ dados: [], mensagem, ...extras });
  }
}
