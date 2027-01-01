import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { Reflector } from '@nestjs/core';
import { IS_PUBLICO_KEY } from '../decorator/publico.decorator';
import { AcessoInternoUtil } from '../../interno/acesso-interno.util';
import { ROTA_LOGIN_INTERNO } from '../../interno/acesso-interno.config';

/**
 * Painel (/paginas/*): exige o login interno (cookie assinado da área interna).
 */
@Injectable()
export class PainelInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();

    if (!request.url?.startsWith('/paginas/')) return next.handle();

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLICO_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return next.handle();

    // Defesa em profundidade: o hook da área interna já bloqueia /paginas/* sem o cookie do login interno.
    if (!AcessoInternoUtil.autenticado(request)) {
      const reply = context.switchToHttp().getResponse();
      const destino = AcessoInternoUtil.sanitizarDestino(request.url);
      reply.status(302).redirect(`${ROTA_LOGIN_INTERNO}?destino=${encodeURIComponent(destino)}`);
      return new Observable((obs) => obs.complete());
    }

    return next.handle();
  }
}
