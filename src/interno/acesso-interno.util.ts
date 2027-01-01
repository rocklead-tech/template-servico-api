import { createHash, createHmac, timingSafeEqual } from 'crypto';
import { FastifyRequest } from 'fastify';
import { AcessoInternoConfig, COOKIE_ACESSO_INTERNO } from './acesso-interno.config';

/**
 * Token, cookie, rotas protegidas e controle de tentativas do acesso interno.
 * Stateless de propósito: roda no hook do Fastify, fora do Nest, sem sessão/Redis.
 *
 * Arquivo IDÊNTICO nos 8 backends (6 servico-*, mecna-backend, roteirista-backend) em src/interno/. Ao alterar um, replique nos outros.
 * Parte da área interna padrão dos backends RockLead.
 */

interface TokenInterno {
  /** usuário */
  u: string;
  /** expiração (epoch em segundos) */
  e: number;
}

interface ControleTentativa {
  tentativas: number;
  primeira: number;
}

export class AcessoInternoUtil {
  private static tentativas = new Map<string, ControleTentativa>();

  // ── Token ────────────────────────────────────────────────────────────────

  static gerarToken(usuario: string): string {
    const dados: TokenInterno = { u: usuario, e: Math.floor(Date.now() / 1000) + AcessoInternoConfig.ttlSegundos() };
    const payload = Buffer.from(JSON.stringify(dados), 'utf8').toString('base64url');
    return `${payload}.${this.assinar(payload)}`;
  }

  static validarToken(token: string | null): { usuario: string } | null {
    if (!token) return null;
    const partes = token.split('.');
    if (partes.length !== 2) return null;
    const [payload, assinatura] = partes;
    if (!this.compararSeguro(assinatura, this.assinar(payload))) return null;
    try {
      const dados: TokenInterno = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      if (!dados?.u || !dados?.e || dados.e < Math.floor(Date.now() / 1000)) return null;
      return { usuario: dados.u };
    } catch {
      return null;
    }
  }

  private static assinar(payload: string): string {
    return createHmac('sha256', AcessoInternoConfig.secret()).update(payload).digest('base64url');
  }

  /** Comparação em tempo constante (normaliza o tamanho via hash). */
  static compararSeguro(a: string, b: string): boolean {
    const ha = createHash('sha256').update(a ?? '').digest();
    const hb = createHash('sha256').update(b ?? '').digest();
    return timingSafeEqual(ha, hb);
  }

  /**
   * Confere a chave das rotas de infra por servidor (cabeçalho X-Infra-Token) em tempo constante.
   * Sem chave configurada (ou com menos de 32 caracteres): 'nao-configurado'. Valor que não é texto: 'recusado'.
   */
  static conferirTokenInfra(valor: unknown): 'aceito' | 'recusado' | 'nao-configurado' {
    const configurada = AcessoInternoConfig.tokenInfra();
    if (!configurada) return 'nao-configurado';
    if (typeof valor !== 'string') return 'recusado';
    return this.compararSeguro(valor, configurada) ? 'aceito' : 'recusado';
  }

  static validarCredenciais(usuario: string, senha: string): boolean {
    const senhaConfigurada = AcessoInternoConfig.senha();
    if (!senhaConfigurada) return false;
    const usuarioOk = this.compararSeguro((usuario ?? '').trim(), AcessoInternoConfig.usuario());
    const senhaOk = this.compararSeguro(senha ?? '', senhaConfigurada);
    return usuarioOk && senhaOk;
  }

  // ── Cookie ───────────────────────────────────────────────────────────────

  /** Lê o cookie direto do header (não depende de @fastify/cookie). */
  static lerCookie(req: FastifyRequest, nome: string): string | null {
    const header = req?.headers?.cookie;
    if (!header) return null;
    for (const parte of header.split(';')) {
      const idx = parte.indexOf('=');
      if (idx < 0) continue;
      if (parte.substring(0, idx).trim() === nome) {
        const valor = parte.substring(idx + 1).trim();
        try {
          return decodeURIComponent(valor);
        } catch {
          return valor;
        }
      }
    }
    return null;
  }

  /** Header Set-Cookie. ttl 0 expira (logout). Secure só quando a requisição chegou por https. */
  static montarSetCookie(req: FastifyRequest, valor: string, ttlSegundos: number): string {
    const partes = [`${COOKIE_ACESSO_INTERNO}=${encodeURIComponent(valor ?? '')}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
    if (ttlSegundos > 0) {
      partes.push(`Max-Age=${ttlSegundos}`);
    } else {
      partes.push('Max-Age=0', 'Expires=Thu, 01 Jan 1970 00:00:00 GMT');
    }
    if (this.requisicaoSegura(req)) partes.push('Secure');
    return partes.join('; ');
  }

  static requisicaoSegura(req: FastifyRequest): boolean {
    const encaminhado = ((req?.headers?.['x-forwarded-proto'] as string) ?? '').split(',')[0].trim().toLowerCase();
    if (encaminhado) return encaminhado === 'https';
    return req?.protocol === 'https';
  }

  static autenticado(req: FastifyRequest): { usuario: string } | null {
    return this.validarToken(this.lerCookie(req, COOKIE_ACESSO_INTERNO));
  }

  // ── Rotas ────────────────────────────────────────────────────────────────

  /**
   * Canonicaliza o caminho antes de comparar com as rotas protegidas: o roteador resolve
   * percent-encoding e barras repetidas, então "/api/%64ocs", "//api/docs" ou "/x/../api/docs"
   * chegariam na rota sem passar pelo login.
   */
  static normalizarCaminho(urlCompleta: string): string {
    let caminho = (urlCompleta || '/').split('?')[0].split('#')[0];
    for (let i = 0; i < 3; i++) {
      let decodificado: string;
      try {
        decodificado = decodeURIComponent(caminho);
      } catch {
        break;
      }
      if (decodificado === caminho) break;
      caminho = decodificado;
    }
    caminho = caminho.replace(/\\/g, '/').toLowerCase();
    const segmentos: string[] = [];
    for (const parte of caminho.split('/')) {
      if (parte === '' || parte === '.') continue;
      if (parte === '..') {
        segmentos.pop();
        continue;
      }
      segmentos.push(parte);
    }
    return '/' + segmentos.join('/');
  }

  /**
   * Casa o caminho contra as rotas: exatas (só o caminho) ou prefixos (o caminho, subrotas "/..."
   * e variações "-json"/"-yaml", como as do Swagger).
   */
  static rotaProtegida(urlCompleta: string, exatas: string[], prefixos: string[]): boolean {
    const url = this.normalizarCaminho(urlCompleta);
    if (url.endsWith('.hbs')) return true;
    if (exatas.includes(url)) return true;
    return prefixos.some((p) => url === p || url.startsWith(`${p}/`) || url.startsWith(`${p}-`));
  }

  // ── Tentativas de login ──────────────────────────────────────────────────

  /**
   * IP do cliente para o limite de tentativas. Usa o ÚLTIMO valor do X-Forwarded-For: é o que o proxy
   * do Railway acrescenta; os anteriores vêm do cliente e podem ser forjados para burlar o bloqueio.
   */
  static ipRequisicao(req: FastifyRequest): string {
    const lista = ((req?.headers?.['x-forwarded-for'] as string) ?? '').split(',').map((v) => v.trim()).filter(Boolean);
    return lista[lista.length - 1] || req?.ip || 'desconhecido';
  }

  static bloqueado(ip: string): boolean {
    const controle = this.tentativas.get(ip);
    if (!controle) return false;
    if (this.expirou(controle)) {
      this.tentativas.delete(ip);
      return false;
    }
    return controle.tentativas >= AcessoInternoConfig.maxTentativas();
  }

  static registrarFalha(ip: string): void {
    if (this.tentativas.size > 5000) this.tentativas.clear();
    const controle = this.tentativas.get(ip);
    if (!controle || this.expirou(controle)) {
      this.tentativas.set(ip, { tentativas: 1, primeira: Date.now() });
      return;
    }
    controle.tentativas++;
  }

  static limparTentativas(ip: string): void {
    this.tentativas.delete(ip);
  }

  private static expirou(controle: ControleTentativa): boolean {
    return Date.now() - controle.primeira > AcessoInternoConfig.janelaTentativasSegundos() * 1000;
  }

  /** Destino pós-login: só caminho relativo do próprio host (evita open redirect / injeção de header). */
  static sanitizarDestino(valor: unknown): string {
    if (typeof valor !== 'string') return '';
    const destino = valor.trim().replace(/^\/+/, '');
    if (!destino) return '';
    if (destino.includes('://') || destino.includes('..') || destino.includes('\\')) return '';
    if (!/^[A-Za-z0-9._~\-/?=&%+#]*$/.test(destino)) return '';
    return destino;
  }
}
