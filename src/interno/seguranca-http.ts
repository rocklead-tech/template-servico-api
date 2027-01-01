import { randomBytes } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

/**
 * Proteções HTTP básicas, sem dependência nova.
 * Arquivo IDÊNTICO em mecna-backend e servico-autenticacao (src/interno/). Ao alterar um, replique no outro.
 */

/** Cabeçalhos de segurança em TODA resposta (API, área interna, Swagger, páginas). Não sobrescreve o que já veio. */
export function registrarCabecalhosSeguranca(fastify: any): void {
  fastify.addHook('onSend', async (req: any, reply: any, payload: unknown) => {
    const definir = (nome: string, valor: string) => {
      if (!reply.hasHeader(nome)) reply.header(nome, valor);
    };
    definir('X-Content-Type-Options', 'nosniff');
    // Ninguém embute as páginas (área interna, login) num iframe de OUTRO site (clickjacking). SAMEORIGIN, não DENY:
    // o menu interno abre as páginas dele (logs, infra, cobertura...) num iframe do próprio serviço.
    definir('X-Frame-Options', 'SAMEORIGIN');
    definir('Referrer-Policy', 'strict-origin-when-cross-origin');
    definir('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    // HSTS só quando chegou por HTTPS (no Railway, pelo proxy).
    const proto = String(req.headers?.['x-forwarded-proto'] ?? req.protocol ?? '').split(',')[0].trim();
    if (proto === 'https') definir('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    return payload;
  });
}

/** Segredo de cookie: o da env ou um aleatório por processo (nunca um valor fixo conhecido no código). */
export function segredoCookie(): string {
  return process.env.COOKIE_SECRET || randomBytes(32).toString('hex');
}

/**
 * Em produção, avisa (sem travar a subida) quando um segredo está com o MESMO valor do .env.example,
 * que fica no repositório (privado) e vai na imagem como .env: é conhecido por quem tem acesso a eles, igual em
 * todo ambiente e fraco. Não é servido por URL nenhuma. Use depois do ConfigModule carregar o .env.
 */
export function avisarSegredosDeExemplo(): void {
  if (process.env.NODE_ENV !== 'production') return;
  const arquivo = join(process.cwd(), '.env.example');
  if (!existsSync(arquivo)) return;
  const exemplo = new Map<string, string>();
  for (const linha of readFileSync(arquivo, 'utf8').split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && m[2]) exemplo.set(m[1], m[2].replace(/^["']|["']$/g, ''));
  }
  const expostos = [...exemplo.entries()]
    .filter(([chave, valor]) => /SECRET|SENHA|PASS|API_KEY|TOKEN/.test(chave) && valor && process.env[chave] === valor)
    .map(([chave]) => chave);
  if (expostos.length) {
    console.error(
      `\n[SEGURANÇA] Em PRODUÇÃO com segredo(s) iguais ao valor de exemplo do .env.example: ${expostos.join(', ')}.\n` +
        `            Defina valores próprios no painel do Railway. Ver task "Variáveis de produção" no backlog.\n`,
    );
  }
}
