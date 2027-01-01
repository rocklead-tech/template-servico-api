// Tipos do reply.view (o plugin é registrado no main.ts).
import '@fastify/view';
import type { FastifyRequest } from 'fastify';
import { AcessoInternoUtil } from '../../../interno/acesso-interno.util';

/** Nome do usuário do login interno (sem prefixo). */
export function nomeDoUsuarioInterno(req: FastifyRequest): string {
  return AcessoInternoUtil.autenticado(req)?.usuario ?? 'desconhecido';
}

/** Usuário do login interno (para registrar quem alterou no painel). */
export function usuarioDoPainel(req: FastifyRequest): string {
  return `painel: ${nomeDoUsuarioInterno(req)}`;
}

/** Número de página da query (1 em diante). */
export function pagina(valor: unknown): number {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

/** Id opcional da query ("" ou ausente = null). */
export function idOpcional(valor: unknown): number | null {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** Filtro das listas do painel a partir da query (`aplicativo`, `status`, `referencia`, `pagina`). */
export function filtroDaQuery(q: Record<string, string>, limite = 50): { aplicativoId?: number; status?: string; referencia?: string; pagina: number; limite: number } {
  return {
    aplicativoId: idOpcional(q.aplicativo) ?? undefined,
    status: String(q.status ?? '').trim() || undefined,
    referencia: String(q.referencia ?? '').trim().slice(0, 120) || undefined,
    pagina: pagina(q.pagina),
    limite,
  };
}

/** Links de página anterior e próxima, mantendo o filtro. */
export function navegacao(f: ReturnType<typeof filtroDaQuery>, total: number): { anterior: string | null; proxima: string | null } {
  const link = (p: number) => {
    const q = new URLSearchParams();
    if (f.aplicativoId) q.set('aplicativo', String(f.aplicativoId));
    if (f.status) q.set('status', f.status);
    if (f.referencia) q.set('referencia', f.referencia);
    q.set('pagina', String(p));
    return q.toString();
  };
  return { anterior: f.pagina > 1 ? link(f.pagina - 1) : null, proxima: f.pagina * f.limite < total ? link(f.pagina + 1) : null };
}
