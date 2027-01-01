import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/** Aplicativo dono da chave de integração da requisição (posto pelo ChaveIntegracaoGuard). */
export const AplicativoAtual = createParamDecorator((_dados: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().aplicativo);

/**
 * Quem alterou, para o registro (ex.: parâmetros). Vem do projeto (BFF), que já conferiu que é admin dele:
 * `X-Usuario-Email` ou `X-Usuario-Sub`. Confiável por causa da chave de integração.
 */
export const UsuarioDoProjeto = createParamDecorator((_dados: unknown, ctx: ExecutionContext): string => {
  const h = ctx.switchToHttp().getRequest().headers ?? {};
  const email = String(h['x-usuario-email'] ?? '').trim().slice(0, 120);
  const sub = String(h['x-usuario-sub'] ?? '').trim().slice(0, 60);
  return email || (sub ? `sub ${sub}` : 'integração');
});
