import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLICO_KEY } from '../decorator/publico.decorator';
import { AplicativoService } from '../business/service/aplicativo.service';

/**
 * Toda rota `/api/*` que não seja `@Publico()` exige a chave de integração do aplicativo (cabeçalho X-Api-Key).
 * O aplicativo encontrado vai em `request.aplicativo` (o "tenant": nunca vem do corpo). O painel (`/paginas/*`) usa
 * o login interno, não a chave.
 */
@Injectable()
export class ChaveIntegracaoGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly aplicativos: AplicativoService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    if (!String(request.url ?? '').startsWith('/api/')) return true;
    const publico = this.reflector.getAllAndOverride<boolean>(IS_PUBLICO_KEY, [context.getHandler(), context.getClass()]);
    if (publico) return true;
    request.aplicativo = await this.aplicativos.autenticar(request.headers['x-api-key']);
    return true;
  }
}
