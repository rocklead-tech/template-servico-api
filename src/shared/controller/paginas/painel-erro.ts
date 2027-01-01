import { HttpException } from '@nestjs/common';

/** Mensagem de uma exceção para mostrar no painel. */
export function mensagemDoErro(e: unknown): string {
  if (e instanceof HttpException) {
    const corpo = e.getResponse() as { mensagem?: string; message?: string | string[] } | string;
    if (typeof corpo === 'string') return corpo;
    const m = corpo.mensagem ?? corpo.message;
    return Array.isArray(m) ? m.join(' ') : String(m ?? e.message);
  }
  return (e as Error)?.message ?? 'Erro inesperado.';
}
