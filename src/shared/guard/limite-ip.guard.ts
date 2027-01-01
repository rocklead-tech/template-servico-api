import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { FastifyRequest } from 'fastify';
import { ipDoRequest } from '../utils/ip-request';

/**
 * Limite de requisições por IP (`@Throttle` na rota). Atrás do proxy do Railway o IP real é o último valor do
 * `X-Forwarded-For` (`ipDoRequest`), não o do proxy.
 */
@Injectable()
export class LimiteIpGuard extends ThrottlerGuard {
  protected getTracker(req: Record<string, unknown>): Promise<string> {
    return Promise.resolve(ipDoRequest(req as unknown as FastifyRequest) ?? 'desconhecido');
  }
}
