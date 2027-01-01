import type { FastifyRequest } from 'fastify';

/** IP do cliente atrás do proxy do Railway (último valor do X-Forwarded-For, que o proxy acrescenta). */
export function ipDoRequest(req: FastifyRequest): string | null {
  const xff = String(req.headers['x-forwarded-for'] ?? '').split(',').map((p) => p.trim()).filter(Boolean);
  return (xff[xff.length - 1] ?? req.ip ?? null)?.slice(0, 60) ?? null;
}
