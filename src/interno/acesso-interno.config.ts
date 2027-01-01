import { createHash, randomBytes } from 'crypto';

/**
 * Configuração do ACESSO INTERNO (páginas de suporte/diagnóstico para devs).
 *
 * Arquivo IDÊNTICO nos 8 backends (6 servico-*, mecna-backend, roteirista-backend) em src/interno/. Ao alterar um, replique nos outros.
 * Área interna padrão dos backends RockLead, adaptada ao Railway.
 *
 * Por que lê process.env direto (e não ConfigService):
 * é chamada de um hook "onRequest" cru do Fastify e no bootstrap, fora do container de DI do Nest.
 * No Railway as variáveis do painel já estão no process.env antes do Node subir.
 *
 * Envs:
 * - ACESSO_INTERNO_USUARIO   (fallback ADMIN_USUARIO; default "admin")
 * - ACESSO_INTERNO_SENHA     (fallback ADMIN_SENHA;   default "admin" SOMENTE fora de produção)
 * - ACESSO_INTERNO_SECRET    segredo do HMAC do cookie (16+ caracteres). Sem ele em produção, gera um
 *                            aleatório por processo (login cai a cada deploy/restart — aceitável com 1 pod).
 * - ACESSO_INTERNO_TTL_HORAS validade do login (default 8)
 * - ACESSO_INTERNO_ATIVO     "false" libera as páginas internas — IGNORADO em produção
 * - ACESSO_INTERNO_ROTAS_EXTRAS rotas extras protegidas, separadas por vírgula (ex.: "/relatorios")
 * - ACESSO_INTERNO_INFRA_TOKEN chave (32+ caracteres) das rotas de infra por servidor (GET /interno/infra/spec e
 *                            /interno/infra/health, cabeçalho X-Infra-Token), usada pelo painel de telemetria de infra do
 *                            servico-log-auditoria. Vazia ou curta: essas rotas só abrem com o login interno.
 */

export const COOKIE_ACESSO_INTERNO = 'rlt-acesso-interno';
export const ROTA_LOGIN_INTERNO = '/login-interno';
export const ROTA_LOGOUT_INTERNO = '/logout-interno';

const SEMENTE_SECRET = 'rockleadtech-acesso-interno';
const TAMANHO_MINIMO_TOKEN_INFRA = 32;

export class AcessoInternoConfig {
  private static secretCache: string | null = null;

  /** Valor da env tratado: vazio, "null", "undefined" e placeholder "__CHAVE__" contam como ausente. */
  private static env(chave: string): string {
    const texto = (process.env[chave] ?? '').toString().trim();
    if (texto === '' || texto === 'null' || texto === 'undefined' || /^__.+__$/.test(texto)) return '';
    return texto;
  }

  static producao(): boolean {
    return this.env('NODE_ENV').toLowerCase() === 'production';
  }

  static ativo(): boolean {
    if (this.producao()) return true;
    return !['false', '0', 'nao', 'não', 'off'].includes(this.env('ACESSO_INTERNO_ATIVO').toLowerCase());
  }

  static usuario(): string {
    return this.env('ACESSO_INTERNO_USUARIO') || this.env('ADMIN_USUARIO') || 'admin';
  }

  /** Senha configurada. Em produção não existe default: sem env, ninguém entra. */
  static senha(): string {
    const valor = this.env('ACESSO_INTERNO_SENHA') || this.env('ADMIN_SENHA');
    if (valor) return valor;
    return this.producao() ? '' : 'admin';
  }

  /**
   * Motivo para RECUSAR qualquer login (fail-closed), ou null se a configuração é aceitável.
   * Em produção: senha ausente, igual a "admin" ou curta demais.
   */
  static motivoBloqueio(): string | null {
    const senha = this.senha();
    if (!senha) return 'Acesso interno sem senha configurada. Defina ACESSO_INTERNO_SENHA no ambiente.';
    if (this.producao() && (senha === 'admin' || senha.length < 10)) {
      return 'Senha do acesso interno fraca para produção. Defina ACESSO_INTERNO_SENHA com 10+ caracteres.';
    }
    return null;
  }

  static ttlSegundos(): number {
    const horas = parseInt(this.env('ACESSO_INTERNO_TTL_HORAS'), 10);
    return (isNaN(horas) || horas <= 0 ? 8 : horas) * 60 * 60;
  }

  static maxTentativas(): number {
    return 6;
  }

  static janelaTentativasSegundos(): number {
    return 5 * 60;
  }

  static secret(): string {
    if (this.secretCache) return this.secretCache;

    const env = this.env('ACESSO_INTERNO_SECRET');
    if (env.length >= 16) {
      this.secretCache = env;
    } else if (this.producao()) {
      this.secretCache = randomBytes(32).toString('hex');
      console.warn('[acesso-interno] ACESSO_INTERNO_SECRET ausente/curta: usando segredo aleatório por processo (login expira a cada deploy).');
    } else {
      this.secretCache = createHash('sha256').update(`${SEMENTE_SECRET}|${process.cwd()}`).digest('hex');
    }
    return this.secretCache;
  }

  /** Chave das rotas de infra por servidor. Com menos de 32 caracteres conta como não configurada (''). */
  static tokenInfra(): string {
    const valor = this.env('ACESSO_INTERNO_INFRA_TOKEN');
    return valor.length >= TAMANHO_MINIMO_TOKEN_INFRA ? valor : '';
  }

  /** Variável definida, porém curta demais (as rotas por chave ficam desligadas): vira aviso na subida. */
  static tokenInfraCurto(): boolean {
    const valor = this.env('ACESSO_INTERNO_INFRA_TOKEN');
    return valor !== '' && valor.length < TAMANHO_MINIMO_TOKEN_INFRA;
  }

  static rotasExtras(): string[] {
    return this.env('ACESSO_INTERNO_ROTAS_EXTRAS')
      .split(',')
      .map((r) => r.trim().toLowerCase())
      .filter((r) => r !== '')
      .map((r) => (r.startsWith('/') ? r : `/${r}`))
      .map((r) => (r.length > 1 && r.endsWith('/') ? r.slice(0, -1) : r));
  }
}
