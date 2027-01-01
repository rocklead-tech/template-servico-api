import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyReply, FastifyRequest } from 'fastify';
import { createReadStream, existsSync, readdirSync, readFileSync, statSync, openSync, readSync, closeSync, truncateSync } from 'fs';
import { extname, join, resolve, sep } from 'path';
import { DataSource } from 'typeorm';
import { conferirMigrations } from '@shared/database/estado-banco';
import { AcessoInternoConfig, ROTA_LOGIN_INTERNO, ROTA_LOGOUT_INTERNO } from './acesso-interno.config';
import { AcessoInternoUtil } from './acesso-interno.util';
import { CSS_BASE, esc, formatarBytes, formatarDuracao, paginaInterna } from './interno.layout';
import { coletarHealthInfra, coletarInfra, coletarSpecInfra, DependenciaInfra, infoBanco, infoDeploy, lerPackageProjeto, statusMigrations, versoes } from './interno.infra';

/**
 * ÁREA INTERNA (suporte aos devs): login interno + menu em "/" + páginas de diagnóstico.
 *
 * Arquivo IDÊNTICO nos 8 backends (6 servico-*, mecna-backend, roteirista-backend) em src/interno/. Ao alterar um, replique nos outros.
 * Login interno, menu, logs, migrations, envs e infra: a área interna padrão dos backends RockLead.
 * Documentação: .claude/docs/area-interna.md
 *
 * Tudo é registrado direto no Fastify (fora do Nest): não passa pelo AuthInterceptor/guards do app,
 * funciona com ou sem prefixo global "/api" e não depende de assets copiados no build.
 */

export interface LinkMenuInterno {
  titulo: string;
  url: string;
}

/** Link avulso (grupo "Projeto") ou grupo com links. URLs relativas à raiz, sem "/" inicial. */
export type ItemMenuInterno = LinkMenuInterno | { titulo: string; itens: LinkMenuInterno[] };

export interface OpcoesAreaInterna {
  /** Nome exibido no topo e na tela de login. */
  nome: string;
  descricao?: string;
  /** URL relativa do ping da API (ex.: "api"). */
  apiRaiz: string;
  /** URL relativa do Swagger (ex.: "api/docs"). Fica protegida pelo login interno. */
  swagger: string;
  /** Prefixos extras protegidos (ex.: "/paginas"). */
  rotasProtegidas?: string[];
  /** Caminhos extras protegidos só no caminho exato (ex.: "/testes.html"). */
  rotasProtegidasExatas?: string[];
  /** Menus do projeto. */
  menu?: ItemMenuInterno[];
  /** Serviços e frontends que este projeto usa: conferidos em GET /interno/infra/health (telemetria de infra). */
  dependencias?: DependenciaInfra[];
}

const PASTA_LOGS = () => join(process.cwd(), 'logs');
/** Relatório de cobertura dos testes (jest --coverage). Vai na imagem: o Dockerfile roda os testes no build. */
const PASTA_COBERTURA = () => join(process.cwd(), 'coverage');
const TIPOS_COBERTURA: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

/** Totais do coverage-summary.json (percentuais) e a data em que os testes rodaram. Null sem relatório. */
export interface ResumoCobertura {
  linhas: number;
  statements: number;
  branches: number;
  funcoes: number;
  geradoEm: Date;
}

export function lerResumoCobertura(pasta = PASTA_COBERTURA()): ResumoCobertura | null {
  const arquivo = join(pasta, 'coverage-summary.json');
  try {
    if (!existsSync(join(pasta, 'index.html')) || !existsSync(arquivo)) return null;
    const total = JSON.parse(readFileSync(arquivo, 'utf8'))?.total;
    if (!total) return null;
    return {
      linhas: total.lines?.pct ?? 0,
      statements: total.statements?.pct ?? 0,
      branches: total.branches?.pct ?? 0,
      funcoes: total.functions?.pct ?? 0,
      geradoEm: statSync(arquivo).mtime,
    };
  } catch {
    return null;
  }
}
const LIMITE_LEITURA_LOG = 5 * 1024 * 1024;
const MAX_ENTRADAS_LOG = 3000;
const REGEX_SENSIVEL = /(SECRET|SENHA|PASS|PWD|TOKEN|KEY|PRIVATE|CREDENTIAL|CERT|SALT|COOKIE|DATABASE_URL|DSN|CHAVE)/i;
const ENVS_IGNORADAS = /^(npm_|NODE_OPTIONS$|_$|SHLVL$|OLDPWD$|TERM|COLORTERM|LS_COLORS|LESS|PAGER)/;

/** Rotas que também abrem com o cabeçalho X-Infra-Token (a chave não vale para nenhuma outra). */
const ROTAS_INFRA_POR_CHAVE = ['/interno/infra/spec', '/interno/infra/health'];

const MARCA = Symbol.for('rlt.area.interna.registrada');

export function registrarAreaInterna(app: NestFastifyApplication, opcoes: OpcoesAreaInterna): void {
  const fastify: any = app.getHttpAdapter().getInstance();
  if (fastify[MARCA]) return;
  fastify[MARCA] = true;

  const exatas = ['/', '/index.html', ...(opcoes.rotasProtegidasExatas ?? []).map((r) => r.toLowerCase())];
  const prefixos = [
    '/interno',
    '/cobertura',
    `/${opcoes.swagger.replace(/^\/+/, '').toLowerCase()}`,
    ...(opcoes.rotasProtegidas ?? []).map((r) => r.toLowerCase()),
    ...AcessoInternoConfig.rotasExtras(),
  ];

  const dataSource = (): DataSource | null => {
    try {
      return app.get(DataSource, { strict: false });
    } catch {
      return null;
    }
  };

  // ── Gate ─────────────────────────────────────────────────────────────────
  if (!AcessoInternoConfig.ativo()) {
    console.warn('[acesso-interno] DESATIVADO por ACESSO_INTERNO_ATIVO=false: páginas internas públicas (só fora de produção).');
  } else {
    if (AcessoInternoConfig.tokenInfraCurto()) {
      console.warn('[acesso-interno] ACESSO_INTERNO_INFRA_TOKEN com menos de 32 caracteres: rotas de infra por chave desligadas.');
    }
    fastify.addHook('onRequest', async (req: FastifyRequest, reply: FastifyReply) => {
      const url = req.url ?? '/';
      if (!AcessoInternoUtil.rotaProtegida(url, exatas, prefixos)) return;
      if (AcessoInternoUtil.autenticado(req)) return;

      // Rotas de infra por servidor: cookie válido (acima) ou X-Infra-Token. Só GET nas duas rotas exatas.
      const chaveInfra = req.headers?.['x-infra-token'];
      if (chaveInfra !== undefined && req.method === 'GET' && ROTAS_INFRA_POR_CHAVE.includes(AcessoInternoUtil.normalizarCaminho(url))) {
        const situacao = AcessoInternoUtil.conferirTokenInfra(chaveInfra);
        if (situacao === 'aceito') return;
        if (situacao === 'recusado') console.warn(`[acesso-interno] chave de infra recusada ip=${AcessoInternoUtil.ipRequisicao(req)}`);
        return reply
          .code(401)
          .header('cache-control', 'no-store')
          .send(
            situacao === 'recusado'
              ? { dados: [], mensagem: 'Chave de infra recusada.', code: 'CHAVE_INFRA_RECUSADA' }
              : { dados: [], mensagem: 'Chave de infra não configurada neste projeto (ACESSO_INTERNO_INFRA_TOKEN).', code: 'CHAVE_INFRA_NAO_CONFIGURADA' },
          );
      }

      const caminho = url.split('?')[0];
      const aceitaHtml = ((req.headers?.accept as string) ?? '').includes('text/html');
      if (aceitaHtml || caminho === '/' || caminho === '') {
        return responderLogin(reply, opcoes, { destino: AcessoInternoUtil.sanitizarDestino(url) });
      }
      return reply
        .code(401)
        .header('cache-control', 'no-store')
        .send({ dados: [], mensagem: `Acesso interno não autenticado. Entre em ${ROTA_LOGIN_INTERNO}` });
    });
  }

  // ── Login / logout ───────────────────────────────────────────────────────
  fastify.get(ROTA_LOGIN_INTERNO, async (req: FastifyRequest, reply: FastifyReply) => {
    return responderLogin(reply, opcoes, { destino: AcessoInternoUtil.sanitizarDestino((req.query as any)?.destino) });
  });

  fastify.post(ROTA_LOGIN_INTERNO, async (req: FastifyRequest, reply: FastifyReply) => {
    const corpo: any = typeof req.body === 'string' ? Object.fromEntries(new URLSearchParams(req.body)) : req.body ?? {};
    const usuario = String(corpo.usuario ?? '');
    const senha = String(corpo.senha ?? '');
    const destino = AcessoInternoUtil.sanitizarDestino(corpo.destino);
    const ip = AcessoInternoUtil.ipRequisicao(req);

    const bloqueio = AcessoInternoConfig.motivoBloqueio();
    if (bloqueio) return responderLogin(reply, opcoes, { destino, erro: bloqueio, status: 503 });

    if (AcessoInternoUtil.bloqueado(ip)) {
      console.warn(`[acesso-interno] tentativas excedidas ip=${ip}`);
      return responderLogin(reply, opcoes, { destino, erro: 'Muitas tentativas inválidas. Aguarde alguns minutos.', status: 429 });
    }
    if (!AcessoInternoUtil.validarCredenciais(usuario, senha)) {
      AcessoInternoUtil.registrarFalha(ip);
      console.warn(`[acesso-interno] login inválido usuario="${usuario}" ip=${ip}`);
      return responderLogin(reply, opcoes, { destino, erro: 'Usuário ou senha inválidos.', status: 401 });
    }

    AcessoInternoUtil.limparTentativas(ip);
    console.log(`[acesso-interno] login usuario="${usuario}" ip=${ip}`);
    reply.header('set-cookie', AcessoInternoUtil.montarSetCookie(req, AcessoInternoUtil.gerarToken(usuario.trim()), AcessoInternoConfig.ttlSegundos()));
    return reply.redirect(`/${destino}`, 302);
  });

  fastify.get(ROTA_LOGOUT_INTERNO, async (req: FastifyRequest, reply: FastifyReply) => {
    reply.header('set-cookie', AcessoInternoUtil.montarSetCookie(req, '', 0));
    return reply.redirect(ROTA_LOGIN_INTERNO, 302);
  });

  // ── Menu interno ("/") ───────────────────────────────────────────────────
  const menuHandler = async (req: FastifyRequest, reply: FastifyReply) => {
    return html(reply, renderMenu(opcoes, AcessoInternoUtil.autenticado(req)?.usuario ?? ''));
  };
  fastify.get('/', menuHandler);
  fastify.get('/index.html', menuHandler);

  // ── Envs ─────────────────────────────────────────────────────────────────
  fastify.get('/interno/envs', async (req: FastifyRequest, reply: FastifyReply) => {
    const envs = Object.keys(process.env)
      .filter((k) => !ENVS_IGNORADAS.test(k))
      .sort()
      .map((chave) => ({ chave, ...mascararEnv(chave, process.env[chave] ?? '') }));

    if ((req.query as any)?.formato === 'json') return reply.send({ dados: envs, mensagem: 'ok' });

    const linhas = envs
      .map((e) => `<tr data-busca="${esc(e.chave.toLowerCase())}"><td class="mono">${esc(e.chave)}</td><td class="mono">${e.mascarada ? `<span class="selo aviso">oculta</span> ${esc(e.valor)}` : esc(e.valor) || '<span class="vazio">(vazio)</span>'}</td></tr>`)
      .join('');
    const corpo = `
      <div class="barra"><input type="search" id="busca" placeholder="Filtrar por nome..." autofocus>
        <span class="espaco"></span><a class="botao secundario" href="/interno/envs?formato=json" target="_blank">JSON</a></div>
      <div class="cartao" style="padding:0"><table class="tabela"><thead><tr><th style="width:34%">Variável</th><th>Valor</th></tr></thead><tbody id="linhas">${linhas}</tbody></table></div>`;
    const script = `document.getElementById('busca').addEventListener('input',function(e){var t=e.target.value.toLowerCase();document.querySelectorAll('#linhas tr').forEach(function(tr){tr.hidden=t&&tr.dataset.busca.indexOf(t)<0;});});`;
    return html(reply, paginaInterna('Variáveis de ambiente', `${envs.length} variáveis do processo. Valores sensíveis (senha, token, chave, segredo) são mascarados.`, corpo, script));
  });

  // ── Logs ─────────────────────────────────────────────────────────────────
  fastify.get('/interno/logs', async (_req: FastifyRequest, reply: FastifyReply) => {
    const arquivos = listarLogs();
    const linhas = arquivos
      .map((a) => `<tr><td class="mono">${a.gz ? esc(a.nome) : `<a href="/interno/logs/ver?arquivo=${encodeURIComponent(a.nome)}">${esc(a.nome)}</a>`}</td>
        <td>${a.nome.startsWith('error') ? '<span class="selo erro">erros</span>' : '<span class="selo">geral</span>'}</td>
        <td>${formatarBytes(a.tamanho)}</td><td>${esc(a.modificado.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }))}</td>
        <td><a href="/interno/logs/baixar?arquivo=${encodeURIComponent(a.nome)}">baixar</a></td></tr>`)
      .join('');
    const corpo = arquivos.length
      ? `<div class="cartao" style="padding:0"><table class="tabela"><thead><tr><th>Arquivo</th><th>Tipo</th><th>Tamanho</th><th>Modificado</th><th></th></tr></thead><tbody>${linhas}</tbody></table></div>`
      : `<div class="cartao"><p class="vazio">Nenhum arquivo em ${esc(PASTA_LOGS())}.</p></div>`;
    return html(reply, paginaInterna('Logs', `Arquivos do winston em <span class="mono">logs/</span> (rotação diária, 30 dias). No Railway o disco é efêmero: os arquivos somem a cada deploy — o histórico completo fica nos logs do painel do Railway.`, corpo));
  });

  fastify.get('/interno/logs/ver', async (req: FastifyRequest, reply: FastifyReply) => {
    const arquivo = validarArquivoLog((req.query as any)?.arquivo);
    if (!arquivo) return html(reply, paginaInterna('Logs', 'Arquivo inválido.', '<div class="alerta erro">Arquivo inválido.</div>'), 400);

    const { texto, truncado, tamanho } = lerFinalArquivo(join(PASTA_LOGS(), arquivo), LIMITE_LEITURA_LOG);
    const entradas = parsearLog(texto).slice(-MAX_ENTRADAS_LOG).reverse();
    const linhas = entradas
      .map((e) => `<tr data-nivel="${esc(e.nivel)}" data-busca="${esc((e.contexto + ' ' + e.mensagem).toLowerCase())}">
        <td class="mono" style="white-space:nowrap">${esc(e.data.replace('T', ' ').replace('Z', ''))}</td>
        <td><span class="selo ${e.nivel === 'error' ? 'erro' : e.nivel === 'warn' ? 'aviso' : e.nivel === 'info' ? 'ok' : ''}">${esc(e.nivel)}</span></td>
        <td class="mono">${esc(e.contexto)}</td><td class="mono" style="white-space:pre-wrap">${esc(e.mensagem)}</td></tr>`)
      .join('');
    const corpo = `
      <div class="barra">
        <a class="botao secundario" href="/interno/logs">← Arquivos</a>
        <select id="nivel"><option value="">Todos os níveis</option><option value="error">Erro</option><option value="warn">Aviso</option><option value="info">Info</option><option value="debug">Debug</option></select>
        <input type="search" id="busca" placeholder="Buscar texto ou contexto..." style="min-width:260px">
        <span id="contador" class="selo"></span><span class="espaco"></span>
        <a class="botao secundario" href="/interno/logs/baixar?arquivo=${encodeURIComponent(arquivo)}">Baixar</a>
        <form method="POST" action="/interno/logs/limpar" onsubmit="return confirm('Esvaziar ${esc(arquivo)}?')" style="margin:0">
          <input type="hidden" name="arquivo" value="${esc(arquivo)}"><button class="botao perigo" type="submit">Limpar</button></form>
      </div>
      ${truncado ? `<div class="alerta aviso">Arquivo com ${formatarBytes(tamanho)}: exibindo só o final (${formatarBytes(LIMITE_LEITURA_LOG)}). Baixe para ver tudo.</div>` : ''}
      <div class="cartao" style="padding:0"><table class="tabela"><thead><tr><th>Data (UTC)</th><th>Nível</th><th>Contexto</th><th>Mensagem</th></tr></thead><tbody id="linhas">${linhas || '<tr><td colspan="4" class="vazio">(sem conteúdo)</td></tr>'}</tbody></table></div>`;
    const script = `(function(){var n=document.getElementById('nivel'),b=document.getElementById('busca'),c=document.getElementById('contador');
      function f(){var nv=n.value,t=b.value.toLowerCase(),q=0;document.querySelectorAll('#linhas tr[data-nivel]').forEach(function(tr){var v=(!nv||tr.dataset.nivel===nv)&&(!t||tr.dataset.busca.indexOf(t)>=0);tr.hidden=!v;if(v)q++;});c.textContent=q+' entradas';}
      n.addEventListener('change',f);b.addEventListener('input',f);f();})();`;
    return html(reply, paginaInterna(`Log: ${arquivo}`, 'Mais recentes primeiro. Linhas de stack trace ficam junto da entrada.', corpo, script));
  });

  fastify.get('/interno/logs/baixar', async (req: FastifyRequest, reply: FastifyReply) => {
    const arquivo = validarArquivoLog((req.query as any)?.arquivo);
    if (!arquivo) return reply.code(400).send({ dados: [], mensagem: 'Arquivo inválido.' });
    return reply
      .header('content-disposition', `attachment; filename="${arquivo}"`)
      .type(arquivo.endsWith('.gz') ? 'application/gzip' : 'text/plain; charset=utf-8')
      .send(createReadStream(join(PASTA_LOGS(), arquivo)));
  });

  fastify.post('/interno/logs/limpar', async (req: FastifyRequest, reply: FastifyReply) => {
    const arquivo = validarArquivoLog((req.body as any)?.arquivo);
    if (arquivo && !arquivo.endsWith('.gz')) {
      truncateSync(join(PASTA_LOGS(), arquivo), 0);
      console.warn(`[acesso-interno] log esvaziado arquivo=${arquivo} usuario=${AcessoInternoUtil.autenticado(req)?.usuario}`);
    }
    return reply.redirect(`/interno/logs/ver?arquivo=${encodeURIComponent(arquivo ?? '')}`, 302);
  });

  // ── Migrations ───────────────────────────────────────────────────────────
  const paginaMigrations = async (reply: FastifyReply, alerta = '', status = 200) => {
    const ds = dataSource();
    if (!ds) return html(reply, paginaInterna('Migrations', 'DataSource do TypeORM indisponível.', '<div class="alerta erro">Sem conexão com o banco.</div>'), 503);
    const st = await statusMigrations(ds);
    const executadas = st.executadas
      .map((m) => `<tr><td>${m.id}</td><td class="mono">${esc(m.name)}</td><td class="mono">${esc(m.timestamp)}</td><td>${esc(dataDoTimestamp(m.timestamp))}</td></tr>`)
      .join('');
    const pendentes = st.pendentes.map((n) => `<tr><td class="mono">${esc(n)}</td><td><span class="selo aviso">pendente</span></td></tr>`).join('');
    const corpo = `${alerta}
      <div class="grade">
        <div class="cartao"><h3>Situação</h3><dl class="chaves">
          <dt>Executadas</dt><dd>${st.executadas.length}</dd>
          <dt>Pendentes</dt><dd>${st.pendentes.length ? `<span class="selo aviso">${st.pendentes.length}</span>` : '<span class="selo ok">0 — banco em dia</span>'}</dd>
          <dt>Tabela</dt><dd class="mono">${esc(st.tabela)}</dd></dl></div>
        <div class="cartao"><h3>Ações</h3>
          <form method="POST" action="/interno/migrations/executar" style="margin:0 0 12px" onsubmit="return confirm('Executar ${st.pendentes.length} migration(s) pendente(s)?')">
            <button class="botao" type="submit" ${st.pendentes.length ? '' : 'disabled'}>Executar pendentes</button></form>
          <form method="POST" action="/interno/migrations/reverter" style="margin:0" class="barra">
            <input type="text" name="confirmacao" placeholder='Digite REVERTER' autocomplete="off" required>
            <button class="botao perigo" type="submit" ${st.executadas.length ? '' : 'disabled'}>Reverter a última</button></form>
          <p class="subtitulo" style="margin:8px 0 0">Reverter executa o <span class="mono">down()</span> da última migration. Pode apagar dados.</p></div>
      </div>
      ${st.pendentes.length ? `<div class="cartao" style="padding:0"><table class="tabela"><thead><tr><th>Pendente</th><th></th></tr></thead><tbody>${pendentes}</tbody></table></div>` : ''}
      <div class="cartao" style="padding:0"><table class="tabela"><thead><tr><th>#</th><th>Executada</th><th>Timestamp</th><th>Data da migration</th></tr></thead>
      <tbody>${executadas || '<tr><td colspan="4" class="vazio">Nenhuma migration executada.</td></tr>'}</tbody></table></div>`;
    return html(reply, paginaInterna('Migrations', 'Migrations do TypeORM deste serviço (o app não roda migrations no start).', corpo), status);
  };

  fastify.get('/interno/migrations', async (_req: FastifyRequest, reply: FastifyReply) => paginaMigrations(reply));

  fastify.post('/interno/migrations/executar', async (req: FastifyRequest, reply: FastifyReply) => {
    const ds = dataSource();
    if (!ds) return paginaMigrations(reply);
    const usuario = AcessoInternoUtil.autenticado(req)?.usuario;
    try {
      const executadas = await ds.runMigrations({ transaction: 'each' });
      await conferirMigrations(ds);
      console.warn(`[acesso-interno] migrations executadas=${executadas.map((m) => m.name).join(',') || 'nenhuma'} usuario=${usuario}`);
      const reiniciar = executadas.length
        ? ' <strong>Reinicie o serviço</strong> (no Railway: Restart) para as rotinas da subida (parâmetros, chaves dos aplicativos, sincronizações) rodarem com as tabelas novas.'
        : '';
      return paginaMigrations(reply, `<div class="alerta ok">${executadas.length} migration(s) executada(s): ${esc(executadas.map((m) => m.name).join(', ') || 'nenhuma pendente')}.${reiniciar}</div>`);
    } catch (e: any) {
      console.error(`[acesso-interno] falha ao executar migrations: ${e?.message}`);
      return paginaMigrations(reply, `<div class="alerta erro">Falha: ${esc(e?.message)}</div>`, 500);
    }
  });

  fastify.post('/interno/migrations/reverter', async (req: FastifyRequest, reply: FastifyReply) => {
    const ds = dataSource();
    if (!ds) return paginaMigrations(reply);
    if (String((req.body as any)?.confirmacao ?? '').trim() !== 'REVERTER') {
      return paginaMigrations(reply, '<div class="alerta erro">Confirmação inválida: digite REVERTER.</div>', 400);
    }
    const usuario = AcessoInternoUtil.autenticado(req)?.usuario;
    try {
      const antes = await statusMigrations(ds);
      await ds.undoLastMigration({ transaction: 'each' });
      await conferirMigrations(ds);
      const revertida = antes.executadas[0]?.name ?? '?';
      console.warn(`[acesso-interno] migration revertida=${revertida} usuario=${usuario}`);
      return paginaMigrations(reply, `<div class="alerta aviso">Migration revertida: <span class="mono">${esc(revertida)}</span></div>`);
    } catch (e: any) {
      console.error(`[acesso-interno] falha ao reverter migration: ${e?.message}`);
      return paginaMigrations(reply, `<div class="alerta erro">Falha: ${esc(e?.message)}</div>`, 500);
    }
  });

  // ── Infra ────────────────────────────────────────────────────────────────
  fastify.get('/interno/infra', async (req: FastifyRequest, reply: FastifyReply) => {
    const [infra, banco] = await Promise.all([coletarInfra(), infoBanco(dataSource())]);
    if ((req.query as any)?.formato === 'json') return reply.send({ dados: [{ ...infra, banco }], mensagem: 'ok' });

    const c = infra.container;
    const p = infra.processo;
    const d = infra.deploy;
    const dl = (pares: [string, string][]) => `<dl class="chaves">${pares.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`;
    const corpo = `
      <div class="barra"><a class="botao secundario" href="/interno/infra">Atualizar</a><span class="espaco"></span><a class="botao secundario" href="/interno/infra?formato=json" target="_blank">JSON</a></div>
      <div class="grade">
        <div class="cartao"><h3>Container</h3>${dl([
          ['Memória', `${formatarBytes(c.memoriaUso)} de ${c.memoriaLimite ? formatarBytes(c.memoriaLimite) : 'sem limite'}${c.memoriaPercentual != null ? ` <span class="selo ${c.memoriaPercentual > 85 ? 'erro' : c.memoriaPercentual > 70 ? 'aviso' : 'ok'}">${c.memoriaPercentual}%</span>` : ''}`],
          ['Origem memória', esc(c.memoriaOrigem)],
          ['CPU (uso)', c.cpuUsoPercentual != null ? `${c.cpuUsoPercentual}% do limite` : '—'],
          ['CPU (limite)', c.cpuLimiteNucleos != null ? `${Math.round(c.cpuLimiteNucleos * 100) / 100} núcleo(s)` : 'sem limite'],
          ['Origem CPU', esc(c.cpuOrigem)],
        ])}</div>
        <div class="cartao"><h3>Processo Node</h3>${dl([
          ['Uptime', formatarDuracao(p.uptimeSegundos)],
          ['RSS', formatarBytes(p.rss)],
          ['Heap', `${formatarBytes(p.heapUsado)} / ${formatarBytes(p.heapTotal)}`],
          ['Event loop (média / p99 / máx)', `${p.eventLoopAtrasoMedioMs} / ${p.eventLoopAtrasoP99Ms} / ${p.eventLoopAtrasoMaxMs} ms`],
          ['PID', String(p.pid)],
        ])}</div>
        <div class="cartao"><h3>Banco de dados</h3>${dl([
          ['Conexão', banco.conectado ? `<span class="selo ok">ok</span> ${banco.latenciaMs} ms` : `<span class="selo erro">falha</span> ${esc(banco.erro ?? '')}`],
          ['Banco', esc(banco.banco ?? '—')],
          ['Tamanho', banco.tamanho != null ? formatarBytes(banco.tamanho) : '—'],
          ['Conexões abertas', banco.conexoes != null ? String(banco.conexoes) : '—'],
          ['Versão', `<span class="mono">${esc(banco.versao ?? '—')}</span>`],
        ])}</div>
        <div class="cartao"><h3>Deploy (Railway)</h3>${dl([
          ['Ambiente', esc(d.ambiente ?? '—')],
          ['Serviço', esc(d.servico ?? '—')],
          ['Branch', esc(d.branch ?? '—')],
          ['Commit', `<span class="mono">${esc((d.commit ?? '—').slice(0, 12))}</span>`],
          ['Mensagem', esc(d.mensagemCommit ?? '—')],
          ['Deployment', `<span class="mono">${esc(d.deploymentId ?? '—')}</span>`],
          ['Réplica / região', esc([d.replica, d.regiao].filter(Boolean).join(' · ') || '—')],
        ])}</div>
        <div class="cartao"><h3>Host</h3>${dl([
          ['Hostname', esc(infra.host.hostname)],
          ['Plataforma', esc(infra.host.plataforma)],
          ['Núcleos (host)', String(infra.host.nucleos)],
          ['Carga média', esc(infra.host.cargaMedia.join(' / '))],
          ['Uptime host', formatarDuracao(infra.host.uptimeSegundos)],
        ])}</div>
        <div class="cartao"><h3>Versões</h3>${dl(Object.entries(infra.versoes).map(([k, v]) => [k, esc(v ?? '—')]))}</div>
      </div>`;
    return html(reply, paginaInterna('Infra', 'Recursos deste container/processo. CPU amostrada por 250 ms a cada abertura.', corpo));
  });

  // ── Infra por chave (servidor a servidor) ────────────────────────────────
  // Acesso: cookie do login interno ou X-Infra-Token (hook acima). Sem Retorno/interceptor/cifra de ids.
  fastify.get('/interno/infra/spec', async (_req: FastifyRequest, reply: FastifyReply) =>
    reply.header('cache-control', 'no-store').send({ dados: [await coletarSpecInfra(dataSource())], mensagem: 'ok' }),
  );

  fastify.get('/interno/infra/health', async (_req: FastifyRequest, reply: FastifyReply) => {
    const cobertura = lerResumoCobertura();
    const resumo = cobertura ? { ...cobertura, geradoEm: cobertura.geradoEm.toISOString() } : null;
    return reply.header('cache-control', 'no-store').send({ dados: [await coletarHealthInfra(dataSource(), opcoes.dependencias ?? [], resumo)], mensagem: 'ok' });
  });

  // ── Cobertura dos testes ─────────────────────────────────────────────────
  // Relatório HTML do jest (coverage/), gerado no build da imagem. Sem ele (build local sem testes), a página avisa.
  fastify.get('/cobertura', async (_req: FastifyRequest, reply: FastifyReply) => reply.code(302).header('location', '/cobertura/').send());
  fastify.get('/cobertura/*', async (req: FastifyRequest, reply: FastifyReply) => {
    const pasta = resolve(PASTA_COBERTURA());
    let relativo = 'index.html';
    try {
      relativo = decodeURIComponent(String((req.params as any)?.['*'] ?? '')) || 'index.html';
    } catch {
      relativo = '';
    }
    const arquivo = resolve(pasta, relativo);
    const valido = !!relativo && arquivo.startsWith(pasta + sep) && existsSync(arquivo) && statSync(arquivo).isFile();
    if (!valido) {
      const semRelatorio = !existsSync(join(pasta, 'index.html'));
      return html(
        reply,
        paginaInterna(
          'Cobertura de testes',
          semRelatorio ? 'Sem relatório nesta imagem.' : 'Arquivo não encontrado.',
          semRelatorio
            ? '<div class="cartao"><p>O relatório é gerado por <span class="mono">npm run test:cov</span> no build do Docker. Localmente: <span class="mono">npm run run:test</span>.</p></div>'
            : '<div class="cartao"><p><a href="/cobertura/">Voltar ao relatório</a></p></div>',
        ),
        404,
      );
    }
    return reply
      .header('cache-control', 'no-store')
      .header('x-robots-tag', 'noindex, nofollow')
      .type(TIPOS_COBERTURA[extname(arquivo).toLowerCase()] ?? 'application/octet-stream')
      .send(createReadStream(arquivo));
  });

  console.log(`[acesso-interno] área interna registrada. Protegidas: ${[...exatas, ...prefixos].join(', ')}`);
}

// ── Helpers ────────────────────────────────────────────────────────────────

function html(reply: FastifyReply, conteudo: string, status = 200) {
  return reply
    .code(status)
    .header('cache-control', 'no-store')
    .header('x-robots-tag', 'noindex, nofollow')
    .type('text/html; charset=utf-8')
    .send(conteudo);
}

function responderLogin(reply: FastifyReply, opcoes: OpcoesAreaInterna, o: { destino?: string; erro?: string; status?: number }) {
  const bloqueio = AcessoInternoConfig.motivoBloqueio();
  const ambiente = infoDeploy().ambiente ?? '';
  return html(
    reply,
    `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Acesso interno · ${esc(opcoes.nome)}</title><style>${CSS_BASE}
body{display:flex;align-items:center;justify-content:center;min-height:100vh}
.caixa{width:100%;max-width:360px;background:#fff;border:1px solid var(--borda);border-radius:10px;padding:26px}
.caixa label{display:block;margin:0 0 4px;font-size:12px;color:var(--suave)}
.caixa input[type=text],.caixa input[type=password]{width:100%;margin-bottom:14px}
.caixa .botao{width:100%;padding:9px}
.marca-icone{display:grid;place-items:center;width:36px;height:36px;border-radius:9px;background:var(--menu);color:#fff;font-size:18px;margin-bottom:12px}
.rodape{margin:16px 0 0;font-size:11px;color:var(--suave);line-height:1.4}</style></head>
<body><form class="caixa" method="POST" action="${ROTA_LOGIN_INTERNO}" autocomplete="off">
<span class="marca-icone" aria-hidden="true">◈</span>
<h1 style="font-size:18px">Acesso interno</h1>
<p class="subtitulo" style="text-transform:uppercase;font-size:12px;letter-spacing:.5px">${esc(opcoes.nome)}${ambiente ? ` · ${esc(ambiente)}` : ''}</p>
${o.erro ? `<div class="alerta erro">${esc(o.erro)}</div>` : bloqueio ? `<div class="alerta aviso">${esc(bloqueio)}</div>` : ''}
<label for="usuario">Usuário</label><input id="usuario" name="usuario" type="text" required autofocus>
<label for="senha">Senha</label><input id="senha" name="senha" type="password" required>
<input type="hidden" name="destino" value="${esc(o.destino ?? '')}">
<button class="botao" type="submit">Entrar</button>
<p class="rodape">Área restrita aos desenvolvedores: documentação da API, variáveis de ambiente, logs, migrations e infra.</p>
</form></body></html>`,
    o.status ?? 200,
  );
}

function renderMenu(opcoes: OpcoesAreaInterna, usuario: string): string {
  const pkg = lerPackageProjeto();
  const deploy = infoDeploy();
  const v = versoes();
  const itens = opcoes.menu ?? [];
  const avulsos = itens.filter((i): i is LinkMenuInterno => 'url' in i && !!i.url);
  const grupos = itens.filter((i): i is { titulo: string; itens: LinkMenuInterno[] } => 'itens' in i && Array.isArray(i.itens));
  const link = (l: LinkMenuInterno) => `<a href="${esc(l.url)}" target="quadro">${esc(l.titulo)}</a>`;
  const descricao = opcoes.descricao ?? pkg.description ?? '';
  const cobertura = lerResumoCobertura();
  const pct = (n: number) => `<span class="selo ${n >= 90 ? 'ok' : n >= 80 ? 'aviso' : 'erro'}">${n.toFixed(1)}%</span>`;
  const dl = (pares: [string, string | null | undefined][]) =>
    `<dl class="chaves">${pares.map(([k, val]) => `<dt>${esc(k)}</dt><dd>${val ? esc(val) : '—'}</dd>`).join('')}</dl>`;

  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>${esc(opcoes.nome)} · menu interno</title>
<style>${CSS_BASE}
body{display:flex;flex-direction:column}
.topo{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:10px 20px;background:var(--cartao);border-bottom:1px solid var(--borda)}
.marca{display:flex;align-items:center;gap:12px;min-width:0}
.marca-icone{display:grid;place-items:center;flex-shrink:0;width:36px;height:36px;border-radius:9px;background:var(--menu);color:#fff;font-size:18px}
.marca-titulo{font-weight:700;font-size:16px}
.marca-sub{color:var(--suave);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.topo-direita{display:flex;align-items:center;gap:8px;color:var(--suave);font-size:12px;white-space:nowrap}
.corpo{flex:1;display:flex;min-height:0}
.menu{width:240px;flex-shrink:0;display:flex;flex-direction:column;padding:14px 10px;background:var(--menu);overflow-y:auto}
.menu a{display:block;padding:8px 12px;margin:2px 0;border-radius:6px;color:var(--menu-texto)}
.menu a:hover{background:rgba(255,255,255,.07);color:#fff;text-decoration:none}
.menu a.ativo{background:var(--destaque);color:#fff}
.menu-grupo{margin:14px 12px 4px;font-size:11px;letter-spacing:.6px;text-transform:uppercase;color:#7f8aa3}
.menu-rodape{margin-top:auto;padding-top:14px}
.menu-sair{border:1px solid rgba(255,255,255,.15)}
.area{flex:1;position:relative;min-width:0}
.quadro{position:absolute;inset:0;width:100%;height:100%;border:0;background:var(--fundo)}
.inicio{position:absolute;inset:0;overflow-y:auto;padding:22px 26px 40px}
</style></head><body>
<header class="topo">
  <div class="marca"><span class="marca-icone" aria-hidden="true">◈</span>
    <div style="min-width:0"><div class="marca-titulo">${esc(opcoes.nome)}</div><div class="marca-sub">menu interno${descricao ? ` · ${esc(descricao)}` : ''}</div></div></div>
  <div class="topo-direita"><span class="selo ok">no ar</span>${pkg.version ? `<span>v${esc(pkg.version)}</span>` : ''}${deploy.ambiente ? `<span>· ${esc(deploy.ambiente)}</span>` : ''}${usuario ? `<span>· ${esc(usuario)}</span>` : ''}</div>
</header>
<div class="corpo">
  <nav class="menu" aria-label="Menu interno">
    <div class="menu-grupo">Visão</div>
    <a href="./" data-inicio class="ativo">Início</a>
    <div class="menu-grupo">Sistema</div>
    <a href="${esc(opcoes.apiRaiz)}" target="quadro">Api Raiz</a>
    <a href="health" target="quadro">Health check</a>
    <a href="${esc(opcoes.swagger)}" target="quadro">Documentação Swagger</a>
    <a href="interno/envs" target="quadro">Dados Envs</a>
    <a href="interno/logs" target="quadro">Página de Logs</a>
    <a href="interno/migrations" target="quadro">Migrations</a>
    <a href="interno/infra" target="quadro">Infra</a>
    ${cobertura ? `<a href="cobertura/" target="quadro">Cobertura de testes</a>` : ''}
    ${avulsos.length ? `<div class="menu-grupo">Projeto</div>${avulsos.map(link).join('')}` : ''}
    ${grupos.map((g) => `<div class="menu-grupo">${esc(g.titulo)}</div>${g.itens.map(link).join('')}`).join('')}
    <div class="menu-rodape"><a href="logout-interno" target="_top" class="menu-sair">Sair do acesso interno</a></div>
  </nav>
  <main class="area">
    <section id="inicio" class="inicio">
      <h1>${esc(opcoes.nome)}</h1>
      <p class="subtitulo">Serviço no ar. Escolha um item do menu: ele abre aqui ao lado (Ctrl+clique abre em outra aba).</p>
      ${descricao ? `<div class="cartao"><h3>Sobre o projeto</h3><p>${esc(descricao)}</p></div>` : ''}
      <div class="grade">
        <div class="cartao"><h3>Versões</h3>${dl([['Package', pkg.version], ['Node', v.node], ['NestJS', v.nestjs], ['Fastify', v.fastify], ['TypeORM', v.typeorm], ['pg', v.pg]])}</div>
        <div class="cartao"><h3>Deploy</h3>${dl([['Ambiente', deploy.ambiente], ['Serviço', deploy.servico], ['Branch', deploy.branch], ['Commit', deploy.commit?.slice(0, 12)], ['Domínio', deploy.dominio]])}</div>
        ${cobertura ? `<div class="cartao"><h3>Testes unitários</h3><dl class="chaves"><dt>Linhas</dt><dd>${pct(cobertura.linhas)}</dd><dt>Branches</dt><dd>${pct(cobertura.branches)}</dd><dt>Funções</dt><dd>${pct(cobertura.funcoes)}</dd><dt>Statements</dt><dd>${pct(cobertura.statements)}</dd><dt>Rodados em</dt><dd>${esc(cobertura.geradoEm.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }))}</dd></dl><p><a href="cobertura/" target="quadro">Ver relatório</a></p></div>` : ''}
        <div class="cartao"><h3>Processo</h3>${dl([['Uptime', formatarDuracao(process.uptime())], ['Iniciado em', new Date(Date.now() - process.uptime() * 1000).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })], ['Login expira em', `${AcessoInternoConfig.ttlSegundos() / 3600} h`]])}</div>
      </div>
    </section>
    <iframe id="quadro" name="quadro" class="quadro" title="Conteúdo do menu" hidden></iframe>
  </main>
</div>
<script>
(function () {
  var quadro = document.getElementById('quadro'), inicio = document.getElementById('inicio'), menu = document.querySelectorAll('.menu a');
  function marcar(href) { menu.forEach(function (a) { a.classList.toggle('ativo', href ? a.getAttribute('href') === href && a.target === 'quadro' : a.hasAttribute('data-inicio')); }); }
  function abrir(href) { inicio.hidden = true; quadro.hidden = false; if (quadro.getAttribute('src') !== href) quadro.setAttribute('src', href); marcar(href); history.replaceState(null, '', '#' + encodeURIComponent(href)); }
  function voltar() { quadro.hidden = true; inicio.hidden = false; marcar(null); history.replaceState(null, '', location.pathname + location.search); }
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest('a[target="quadro"], a[data-inicio]');
    if (!a || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    if (a.hasAttribute('data-inicio')) return voltar();
    var href = a.getAttribute('href');
    if (quadro.getAttribute('src') === href) quadro.contentWindow.location.href = href;
    abrir(href);
  });
  var salvo = location.hash ? decodeURIComponent(location.hash.slice(1)) : '';
  if (Array.prototype.some.call(menu, function (a) { return a.target === 'quadro' && a.getAttribute('href') === salvo; })) abrir(salvo);
})();
</script></body></html>`;
}

function mascararEnv(chave: string, valor: string): { valor: string; mascarada: boolean } {
  if (REGEX_SENSIVEL.test(chave)) {
    return { valor: valor ? `definida (${valor.length} caracteres)` : '(vazia)', mascarada: true };
  }
  // URL com credencial embutida (postgres://user:senha@host)
  const semSenha = valor.replace(/(\w+:\/\/[^:/\s]+:)[^@\s]+@/g, '$1•••@');
  return { valor: semSenha, mascarada: semSenha !== valor };
}

function listarLogs(): { nome: string; tamanho: number; modificado: Date; gz: boolean }[] {
  const pasta = PASTA_LOGS();
  if (!existsSync(pasta)) return [];
  return readdirSync(pasta)
    .filter((n) => /\.(log|gz)$/.test(n))
    .map((nome) => {
      const s = statSync(join(pasta, nome));
      return { nome, tamanho: s.size, modificado: s.mtime, gz: nome.endsWith('.gz') };
    })
    .sort((a, b) => b.modificado.getTime() - a.modificado.getTime());
}

function validarArquivoLog(valor: unknown): string | null {
  if (typeof valor !== 'string' || !/^[\w.-]+\.(log|gz)$/.test(valor) || valor.includes('..')) return null;
  return existsSync(join(PASTA_LOGS(), valor)) ? valor : null;
}

function lerFinalArquivo(caminho: string, limite: number): { texto: string; truncado: boolean; tamanho: number } {
  const tamanho = statSync(caminho).size;
  const inicio = Math.max(0, tamanho - limite);
  const fd = openSync(caminho, 'r');
  try {
    const buffer = Buffer.alloc(tamanho - inicio);
    readSync(fd, buffer, 0, buffer.length, inicio);
    let texto = buffer.toString('utf8');
    if (inicio > 0) texto = texto.slice(texto.indexOf('\n') + 1);
    return { texto, truncado: inicio > 0, tamanho };
  } finally {
    closeSync(fd);
  }
}

/** Formato do winston dos projetos: "2026-11-21T10:00:00.000Z info: [Contexto] mensagem {meta}" + linhas de stack. */
function parsearLog(texto: string): { data: string; nivel: string; contexto: string; mensagem: string }[] {
  const entradas: { data: string; nivel: string; contexto: string; mensagem: string }[] = [];
  const regex = /^(\d{4}-\d{2}-\d{2}T[\d:.]+Z?) (\w+): (?:\[([^\]]+)\] )?(.*)$/;
  for (const linha of texto.split('\n')) {
    if (!linha.trim()) continue;
    const m = regex.exec(linha);
    if (m) {
      entradas.push({ data: m[1], nivel: m[2].toLowerCase(), contexto: m[3] ?? '', mensagem: m[4] });
    } else if (entradas.length) {
      entradas[entradas.length - 1].mensagem += `\n${linha}`;
    } else {
      entradas.push({ data: '', nivel: 'outro', contexto: '', mensagem: linha });
    }
  }
  return entradas;
}

function dataDoTimestamp(ts: string | number): string {
  const n = Number(ts);
  if (!isFinite(n) || n < 1_000_000_000_000 || n > 4_000_000_000_000) return '—';
  return new Date(n).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}
