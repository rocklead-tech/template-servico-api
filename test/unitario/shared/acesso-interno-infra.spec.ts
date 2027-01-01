import { readFile } from 'fs/promises';
import type { DataSource } from 'typeorm';
import { AcessoInternoConfig } from '../../../src/interno/acesso-interno.config';
import { AcessoInternoUtil } from '../../../src/interno/acesso-interno.util';
import {
  coletarHealthInfra,
  coletarInfra,
  coletarSpecInfra,
  DependenciaInfra,
  verificarDependencia,
} from '../../../src/interno/interno.infra';

/**
 * Rotas de infra por chave (GET /interno/infra/spec e /interno/infra/health): a conferência da chave (A-R2), o working
 * set da memória (A-R4), a janela do event loop (A-R5), o health das dependências (A-R6) e o banco fora (A-R7).
 * O hook do Fastify é conferido de ponta a ponta nos testes de cenário do projeto.
 *
 * Arquivo igual em todos os backends, como o src/interno/.
 */

jest.mock('fs/promises', () => ({ ...jest.requireActual('fs/promises'), readFile: jest.fn() }));

const readFileMock = readFile as unknown as jest.Mock;
const CGROUP = '/sys/fs/cgroup';
const MIB = 1024 * 1024;
const CHAVE = 'teste-infra-0123456789abcdef0123456789abcdef';

/** Arquivos do cgroup presentes no teste; os outros dão ENOENT (como fora de container). */
function arquivosCgroup(arquivos: Record<string, string>): void {
  readFileMock.mockImplementation(async (caminho: string) => {
    if (caminho in arquivos) return arquivos[caminho];
    throw Object.assign(new Error(`ENOENT: ${caminho}`), { code: 'ENOENT' });
  });
}

/** DataSource falso: responde às consultas do infoBanco e do statusMigrations. */
function dataSourceOk(executadas: string[] = ['B', 'A'], conhecidas: string[] = ['A', 'B', 'C']): DataSource {
  const query = jest.fn(async (sql: string) => {
    if (sql === 'SELECT 1') return [{ '?column?': 1 }];
    if (sql.includes('current_database()')) {
      return [{ banco: 'postgres', versao: 'PostgreSQL 15.8, compiled by gcc', tamanho: '52428800', conexoes: '9' }];
    }
    if (sql.includes('FROM "migrations"')) return executadas.map((name, i) => ({ id: executadas.length - i, timestamp: '1', name }));
    throw new Error(`consulta inesperada: ${sql}`);
  });
  return { isInitialized: true, query, options: {}, migrations: conhecidas.map((name) => ({ name })) } as unknown as DataSource;
}

function dataSourceFora(mensagem = 'conexão recusada'): DataSource {
  return {
    isInitialized: true,
    query: jest.fn().mockRejectedValue(new Error(mensagem)),
    options: {},
    migrations: [],
  } as unknown as DataSource;
}

function dependencia(parcial: Partial<DependenciaInfra> = {}): DependenciaInfra {
  return {
    tipo: 'servico',
    nome: 'servico-autenticacao',
    descricao: 'Login e usuários (SSO)',
    parametro: 'SERVICO_AUTENTICACAO_URL',
    url: () => 'https://sso.exemplo.test',
    ...parcial,
  };
}

function urlDe(entrada: unknown): string {
  return entrada instanceof Request ? entrada.url : String(entrada);
}

describe('acesso interno · rotas de infra por chave', () => {
  const tokenOriginal = process.env.ACESSO_INTERNO_INFRA_TOKEN;

  beforeEach(() => {
    arquivosCgroup({});
  });

  afterEach(() => {
    if (tokenOriginal === undefined) delete process.env.ACESSO_INTERNO_INFRA_TOKEN;
    else process.env.ACESSO_INTERNO_INFRA_TOKEN = tokenOriginal;
  });

  describe('A-R2 · conferirTokenInfra', () => {
    it('chave configurada e igual: aceito, comparando em tempo constante', () => {
      // Arrange
      process.env.ACESSO_INTERNO_INFRA_TOKEN = CHAVE;
      const comparar = jest.spyOn(AcessoInternoUtil, 'compararSeguro');

      // Act
      const situacao = AcessoInternoUtil.conferirTokenInfra(CHAVE);

      // Assert
      expect(situacao).toBe('aceito');
      expect(comparar).toHaveBeenCalledWith(CHAVE, CHAVE);
    });

    it('chave diferente: recusado', () => {
      process.env.ACESSO_INTERNO_INFRA_TOKEN = CHAVE;

      expect(AcessoInternoUtil.conferirTokenInfra(`${CHAVE}x`)).toBe('recusado');
      expect(AcessoInternoUtil.conferirTokenInfra('')).toBe('recusado');
    });

    it('chave não configurada (ausente, vazia ou placeholder): nao-configurado, mesmo com cabeçalho', () => {
      delete process.env.ACESSO_INTERNO_INFRA_TOKEN;
      expect(AcessoInternoUtil.conferirTokenInfra(CHAVE)).toBe('nao-configurado');

      process.env.ACESSO_INTERNO_INFRA_TOKEN = '   ';
      expect(AcessoInternoUtil.conferirTokenInfra(CHAVE)).toBe('nao-configurado');

      process.env.ACESSO_INTERNO_INFRA_TOKEN = '__ACESSO_INTERNO_INFRA_TOKEN__';
      expect(AcessoInternoUtil.conferirTokenInfra('__ACESSO_INTERNO_INFRA_TOKEN__')).toBe('nao-configurado');
    });

    it('chave com 31 caracteres: nao-configurado (e vira aviso na subida); com 32: vale', () => {
      // Arrange
      const curta = 'a'.repeat(31);
      const minima = 'b'.repeat(32);

      // Act + Assert
      process.env.ACESSO_INTERNO_INFRA_TOKEN = curta;
      expect(AcessoInternoConfig.tokenInfra()).toBe('');
      expect(AcessoInternoConfig.tokenInfraCurto()).toBe(true);
      expect(AcessoInternoUtil.conferirTokenInfra(curta)).toBe('nao-configurado');

      process.env.ACESSO_INTERNO_INFRA_TOKEN = minima;
      expect(AcessoInternoConfig.tokenInfra()).toBe(minima);
      expect(AcessoInternoConfig.tokenInfraCurto()).toBe(false);
      expect(AcessoInternoUtil.conferirTokenInfra(minima)).toBe('aceito');
    });

    it('sem a variável não há aviso de chave curta', () => {
      delete process.env.ACESSO_INTERNO_INFRA_TOKEN;

      expect(AcessoInternoConfig.tokenInfraCurto()).toBe(false);
    });

    it('cabeçalho repetido (array) ou valor que não é texto: recusado', () => {
      process.env.ACESSO_INTERNO_INFRA_TOKEN = CHAVE;

      expect(AcessoInternoUtil.conferirTokenInfra([CHAVE, CHAVE])).toBe('recusado');
      expect(AcessoInternoUtil.conferirTokenInfra(undefined)).toBe('recusado');
      expect(AcessoInternoUtil.conferirTokenInfra(123)).toBe('recusado');
    });
  });

  describe('A-R4 · memória pelo working set', () => {
    it('cgroup v2: memory.current − inactive_file, com o percentual do memory.max', async () => {
      // Arrange
      arquivosCgroup({
        [`${CGROUP}/memory.current`]: String(300 * MIB),
        [`${CGROUP}/memory.stat`]: `anon 1234\nactive_file 999\ninactive_file ${100 * MIB}\nfile 5`,
        [`${CGROUP}/memory.max`]: String(512 * MIB),
      });

      // Act
      const spec = await coletarSpecInfra(null);

      // Assert
      expect(spec.container.memoriaOrigem).toBe('container (cgroup v2)');
      expect(spec.container.memoriaUsoBytes).toBe(200 * MIB);
      expect(spec.container.memoriaLimiteBytes).toBe(512 * MIB);
      expect(spec.container.memoriaPercentual).toBe(39.1);
    });

    it('cgroup v2 sem limite (memory.max = "max"): uso pelo working set e percentual nulo', async () => {
      arquivosCgroup({
        [`${CGROUP}/memory.current`]: String(300 * MIB),
        [`${CGROUP}/memory.stat`]: `inactive_file ${50 * MIB}`,
        [`${CGROUP}/memory.max`]: 'max',
      });

      const spec = await coletarSpecInfra(null);

      expect(spec.container.memoriaUsoBytes).toBe(250 * MIB);
      expect(spec.container.memoriaLimiteBytes).toBeNull();
      expect(spec.container.memoriaPercentual).toBeNull();
    });

    it('cache inativo maior que o uso: working set fica em 0', async () => {
      arquivosCgroup({
        [`${CGROUP}/memory.current`]: String(10 * MIB),
        [`${CGROUP}/memory.stat`]: `inactive_file ${20 * MIB}`,
        [`${CGROUP}/memory.max`]: String(512 * MIB),
      });

      const spec = await coletarSpecInfra(null);

      expect(spec.container.memoriaUsoBytes).toBe(0);
      expect(spec.container.memoriaPercentual).toBe(0);
    });

    it('cgroup v1: usage_in_bytes − total_inactive_file; limite "sem limite" do v1 vira nulo', async () => {
      arquivosCgroup({
        [`${CGROUP}/memory/memory.usage_in_bytes`]: String(400 * MIB),
        [`${CGROUP}/memory/memory.stat`]: `cache 1\ninactive_file 7\ntotal_inactive_file ${150 * MIB}`,
        [`${CGROUP}/memory/memory.limit_in_bytes`]: '9223372036854771712',
      });

      const spec = await coletarSpecInfra(null);

      expect(spec.container.memoriaOrigem).toBe('container (cgroup v1)');
      expect(spec.container.memoriaUsoBytes).toBe(250 * MIB);
      expect(spec.container.memoriaLimiteBytes).toBeNull();
    });

    it('a página /interno/infra usa o mesmo working set', async () => {
      arquivosCgroup({
        [`${CGROUP}/memory.current`]: String(300 * MIB),
        [`${CGROUP}/memory.stat`]: `inactive_file ${100 * MIB}`,
        [`${CGROUP}/memory.max`]: String(400 * MIB),
      });

      const infra = await coletarInfra();

      expect(infra.container.memoriaUso).toBe(200 * MIB);
      expect(infra.container.memoriaPercentual).toBe(50);
    });

    it('sem cgroup: memória do host, com a origem informada', async () => {
      const spec = await coletarSpecInfra(null);

      expect(spec.container.memoriaOrigem).toBe('host');
      expect(spec.container.memoriaUsoBytes).toBeGreaterThan(0);
      expect(spec.container.memoriaLimiteBytes).toBeGreaterThan(0);
      expect(spec.container.cpuOrigem).toBe('host');
    });
  });

  describe('A-R5 · event loop do spec', () => {
    it('cada leitura zera a janela: o "desde" da segunda chamada é o instante da primeira', async () => {
      // Arrange + Act
      const primeira = await coletarSpecInfra(null);
      const segunda = await coletarSpecInfra(null);

      // Assert
      expect(new Date(segunda.eventLoop.desde).getTime()).toBeGreaterThan(new Date(primeira.eventLoop.desde).getTime());
      expect(new Date(segunda.eventLoop.desde).getTime()).toBeGreaterThanOrEqual(new Date(primeira.coletadoEm).getTime());
      expect(new Date(segunda.eventLoop.desde).getTime()).toBeLessThanOrEqual(new Date(segunda.coletadoEm).getTime());
      for (const valor of [segunda.eventLoop.atrasoMedioMs, segunda.eventLoop.atrasoP99Ms, segunda.eventLoop.atrasoMaximoMs]) {
        expect(valor).toBeGreaterThanOrEqual(0);
        expect(Math.round(valor * 10) / 10).toBe(valor);
      }
    });
  });

  describe('A-R6 · health das dependências', () => {
    it('serviço com 200 em /health: sucesso, só a origem e sem chave no pedido', async () => {
      // Arrange
      const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('ok', { status: 200 }));

      // Act
      const item = await verificarDependencia(dependencia({ url: () => 'https://sso.exemplo.test/api/v1?x=1' }));

      // Assert
      expect(item).toEqual({
        tipo: 'servico',
        nome: 'servico-autenticacao',
        descricao: 'Login e usuários (SSO)',
        parametro: 'SERVICO_AUTENTICACAO_URL',
        url: 'https://sso.exemplo.test',
        configurado: true,
        sucesso: true,
        latenciaMs: expect.any(Number),
        mensagem: 'HTTP 200',
        banco: null,
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [destino, opcoes] = fetchMock.mock.calls[0];
      expect(urlDe(destino)).toBe('https://sso.exemplo.test/health');
      expect(opcoes).toEqual(expect.objectContaining({ method: 'GET', redirect: 'follow' }));
      expect(JSON.stringify(opcoes?.headers ?? {})).not.toMatch(/infra/i);
    });

    it('frontend: GET na raiz, com a url lida de forma assíncrona', async () => {
      const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('<html></html>', { status: 200 }));

      const item = await verificarDependencia(
        dependencia({ tipo: 'frontend', nome: 'template-frontend', parametro: 'FRONTEND_URL', url: async () => 'https://app.exemplo.test/login' }),
      );

      expect(item.sucesso).toBe(true);
      expect(item.url).toBe('https://app.exemplo.test');
      expect(urlDe(fetchMock.mock.calls[0][0])).toBe('https://app.exemplo.test/');
    });

    it('resposta 503: falha com "HTTP 503" e latência medida', async () => {
      jest.spyOn(global, 'fetch').mockResolvedValue(new Response('fora', { status: 503 }));

      const item = await verificarDependencia(dependencia());

      expect(item.configurado).toBe(true);
      expect(item.sucesso).toBe(false);
      expect(item.mensagem).toBe('HTTP 503');
      expect(item.latenciaMs).toEqual(expect.any(Number));
    });

    it('outro 2xx ou 3xx final (204) não conta como sucesso', async () => {
      jest.spyOn(global, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));

      const item = await verificarDependencia(dependencia());

      expect(item.sucesso).toBe(false);
      expect(item.mensagem).toBe('HTTP 204');
    });

    it('AbortError ou TimeoutError: "Tempo esgotado" com o prazo em segundos', async () => {
      const fetchMock = jest.spyOn(global, 'fetch');
      fetchMock.mockRejectedValueOnce(Object.assign(new Error('This operation was aborted'), { name: 'AbortError' }));
      fetchMock.mockRejectedValueOnce(Object.assign(new Error('The operation timed out'), { name: 'TimeoutError' }));

      const abortado = await verificarDependencia(dependencia());
      const expirado = await verificarDependencia(dependencia(), 2000);

      expect(abortado).toEqual(expect.objectContaining({ sucesso: false, configurado: true, mensagem: 'Tempo esgotado (5 s)' }));
      expect(abortado.latenciaMs).toEqual(expect.any(Number));
      expect(expirado.mensagem).toBe('Tempo esgotado (2 s)');
    });

    it('erro de rede: a mensagem da causa', async () => {
      jest.spyOn(global, 'fetch').mockRejectedValue(new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND sso.exemplo.test') }));

      const item = await verificarDependencia(dependencia());

      expect(item.sucesso).toBe(false);
      expect(item.mensagem).toBe('getaddrinfo ENOTFOUND sso.exemplo.test');
    });

    it.each([
      ['vazia', () => ''],
      ['nula', () => null],
      ['inválida', () => 'nao-e-url'],
      ['sem http(s)', () => 'ftp://arquivos.exemplo.test'],
      [
        'que lança',
        () => {
          throw new Error('parâmetro indisponível');
        },
      ],
    ])('url %s: configurado false, sem chamada e sem latência', async (_caso, url) => {
      // Arrange
      const fetchMock = jest.spyOn(global, 'fetch');

      // Act
      const item = await verificarDependencia(dependencia({ url }));

      // Assert
      expect(fetchMock).not.toHaveBeenCalled();
      expect(item).toEqual(
        expect.objectContaining({
          url: null,
          configurado: false,
          sucesso: false,
          latenciaMs: null,
          mensagem: 'Endereço não configurado (SERVICO_AUTENTICACAO_URL)',
        }),
      );
    });

    it('ordem: falhas primeiro, depois banco, serviços e frontend, e por nome; uma falha não derruba as outras', async () => {
      // Arrange
      jest.spyOn(global, 'fetch').mockImplementation(async (entrada) => {
        const destino = urlDe(entrada);
        if (destino.startsWith('https://pagamentos.')) throw new TypeError('fetch failed', { cause: new Error('ECONNREFUSED') });
        return new Response('ok', { status: 200 });
      });
      const deps: DependenciaInfra[] = [
        dependencia({ tipo: 'frontend', nome: 'template-frontend', parametro: 'FRONTEND_URL', url: () => 'https://app.exemplo.test' }),
        dependencia({ nome: 'servico-mensageria', parametro: 'SERVICO_MENSAGERIA_URL', url: () => 'https://mensageria.exemplo.test' }),
        dependencia({ nome: 'servico-pagamentos', parametro: 'SERVICO_PAGAMENTOS_URL', url: () => 'https://pagamentos.exemplo.test' }),
        dependencia({ nome: 'servico-autenticacao', url: () => 'https://sso.exemplo.test' }),
        dependencia({ nome: 'servico-dados-basicos', parametro: 'SERVICO_DADOS_BASICOS_URL', url: () => '' }),
      ];

      // Act
      const health = await coletarHealthInfra(dataSourceOk(), deps);

      // Assert
      expect(health.dependencias.map((d) => d.nome)).toEqual([
        'servico-dados-basicos',
        'servico-pagamentos',
        'banco',
        'servico-autenticacao',
        'servico-mensageria',
        'template-frontend',
      ]);
      expect(health.dependencias.map((d) => d.sucesso)).toEqual([false, false, true, true, true, true]);
      expect(health.versaoContrato).toBe(1);
      expect(health.cobertura).toBeNull();
      expect(new Date(health.verificadoEm).toISOString()).toBe(health.verificadoEm);
    });

    it('banco no ar: item "banco" com os dados do Postgres; a cobertura passa adiante', async () => {
      const cobertura = { linhas: 95.2, statements: 94.8, branches: 91, funcoes: 96.1, geradoEm: '2026-12-20T10:00:00.000Z' };

      const health = await coletarHealthInfra(dataSourceOk(), [], cobertura);

      expect(health.dependencias).toEqual([
        {
          tipo: 'banco',
          nome: 'banco',
          descricao: 'Banco de dados deste projeto (Postgres)',
          parametro: null,
          url: null,
          configurado: true,
          sucesso: true,
          latenciaMs: expect.any(Number),
          mensagem: 'ok',
          banco: { nome: 'postgres', versao: 'PostgreSQL 15.8', tamanhoBytes: 52428800, conexoes: 9 },
        },
      ]);
      expect(health.cobertura).toEqual(cobertura);
    });
  });

  describe('A-R7 · banco fora', () => {
    it('spec: conectado false com o erro, latência e migrations nulas', async () => {
      // Arrange
      const ds = dataSourceFora('connect ECONNREFUSED 127.0.0.1:5432');

      // Act
      const spec = await coletarSpecInfra(ds);

      // Assert
      expect(spec.banco).toEqual({ conectado: false, latenciaMs: null, erro: 'connect ECONNREFUSED 127.0.0.1:5432' });
      expect(spec.migrations).toBeNull();
    });

    it('spec sem DataSource: conectado false e migrations nulas', async () => {
      const spec = await coletarSpecInfra(null);

      expect(spec.banco).toEqual({ conectado: false, latenciaMs: null, erro: 'DataSource não inicializado' });
      expect(spec.migrations).toBeNull();
    });

    it('health: o item do banco vem com sucesso false e a mensagem do erro', async () => {
      const health = await coletarHealthInfra(dataSourceFora(), []);

      expect(health.dependencias).toHaveLength(1);
      expect(health.dependencias[0]).toEqual(
        expect.objectContaining({ tipo: 'banco', configurado: true, sucesso: false, latenciaMs: null, mensagem: 'conexão recusada', banco: null }),
      );
    });

    it('banco no ar: spec com latência e o resumo das migrations (executadas, pendentes e a última)', async () => {
      const spec = await coletarSpecInfra(dataSourceOk(['B', 'A'], ['A', 'B', 'C']));

      expect(spec.banco).toEqual({ conectado: true, latenciaMs: expect.any(Number), erro: null });
      expect(spec.migrations).toEqual({ executadas: 2, pendentes: 1, ultima: 'B' });
      expect(spec.versaoContrato).toBe(1);
      expect(spec.projeto).toEqual({ nome: expect.any(String), versao: expect.any(String) });
      expect(new Date(spec.processo.iniciadoEm).toISOString()).toBe(spec.processo.iniciadoEm);
    });
  });
});
