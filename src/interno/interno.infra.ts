import { readFile } from 'fs/promises';
import { readFileSync } from 'fs';
import { join } from 'path';
import { cpus, hostname, loadavg, platform, arch, release, totalmem, freemem, uptime } from 'os';
import { monitorEventLoopDelay } from 'perf_hooks';
import type { DataSource } from 'typeorm';

/**
 * Métricas de infra para a página interna "Infra" e para as rotas de infra por chave
 * (GET /interno/infra/spec e /interno/infra/health) — versão enxuta, sem biblioteca externa.
 * No container (Railway) a fonte é o cgroup (v2, fallback v1);
 * sem cgroup, o host/processo — sempre informando a origem.
 *
 * Arquivo IDÊNTICO nos 8 backends (6 servico-*, mecna-backend, roteirista-backend) em src/interno/.
 */

const CGROUP = '/sys/fs/cgroup';
const SEM_LIMITE_V1 = 9_000_000_000_000_000;
const JANELA_CPU_MS = 250;
const RESOLUCAO_EVENT_LOOP_MS = 10;
const TIMEOUT_BANCO_MS = 3000;
const VERSAO_CONTRATO_INFRA = 1;

const atrasoLoop = monitorEventLoopDelay({ resolution: 20 });
atrasoLoop.enable();

/** Histograma do spec: lido e zerado a cada coletarSpecInfra (mede o intervalo desde a leitura anterior). */
const atrasoLoopSpec = monitorEventLoopDelay({ resolution: RESOLUCAO_EVENT_LOOP_MS });
atrasoLoopSpec.enable();
let atrasoLoopSpecDesde = new Date();

async function lerTexto(caminho: string): Promise<string | null> {
  try {
    return (await readFile(caminho, 'utf8')).trim();
  } catch {
    return null;
  }
}

async function lerNumero(caminho: string): Promise<number | null> {
  const t = await lerTexto(caminho);
  if (t == null || t === 'max') return null;
  const n = Number(t);
  return isFinite(n) ? n : null;
}

/** Lê uma chave de arquivos "chave valor" por linha (memory.stat). */
async function lerStat(caminho: string, chave: string): Promise<number | null> {
  const texto = await lerTexto(caminho);
  const linha = texto?.split('\n').find((l) => l.startsWith(`${chave} `));
  if (!linha) return null;
  const n = Number(linha.split(' ')[1]);
  return isFinite(n) ? n : null;
}

/** Memória do container pelo working set (uso − cache inativo), o mesmo critério do OOMKill. */
async function memoriaContainer(): Promise<{ origem: string; limite: number | null; uso: number | null }> {
  const usoV2 = await lerNumero(`${CGROUP}/memory.current`);
  if (usoV2 != null) {
    const inativo = await lerStat(`${CGROUP}/memory.stat`, 'inactive_file');
    return { origem: 'container (cgroup v2)', limite: await lerNumero(`${CGROUP}/memory.max`), uso: Math.max(usoV2 - (inativo ?? 0), 0) };
  }
  const usoV1 = await lerNumero(`${CGROUP}/memory/memory.usage_in_bytes`);
  if (usoV1 != null) {
    const inativo = await lerStat(`${CGROUP}/memory/memory.stat`, 'total_inactive_file');
    const lim = await lerNumero(`${CGROUP}/memory/memory.limit_in_bytes`);
    return {
      origem: 'container (cgroup v1)',
      limite: lim != null && lim < SEM_LIMITE_V1 ? lim : null,
      uso: Math.max(usoV1 - (inativo ?? 0), 0),
    };
  }
  return { origem: 'host', limite: totalmem(), uso: totalmem() - freemem() };
}

async function limiteCpu(): Promise<{ origem: string; nucleos: number | null }> {
  const max = await lerTexto(`${CGROUP}/cpu.max`);
  if (max) {
    const [quota, periodo] = max.split(' ');
    if (quota !== 'max' && Number(periodo) > 0) return { origem: 'container (cgroup v2)', nucleos: Number(quota) / Number(periodo) };
    return { origem: 'container (cgroup v2, sem limite)', nucleos: null };
  }
  const quota = await lerNumero(`${CGROUP}/cpu/cpu.cfs_quota_us`);
  const periodo = await lerNumero(`${CGROUP}/cpu/cpu.cfs_period_us`);
  if (quota != null && quota > 0 && periodo) return { origem: 'container (cgroup v1)', nucleos: quota / periodo };
  return { origem: 'host', nucleos: cpus().length };
}

/** Tempo de CPU acumulado (µs): do container (cgroup) ou, sem cgroup, do processo. */
async function cpuMicros(): Promise<number> {
  const stat = await lerTexto(`${CGROUP}/cpu.stat`);
  const linha = stat?.split('\n').find((l) => l.startsWith('usage_usec'));
  if (linha) return Number(linha.split(' ')[1]);
  const v1 = await lerNumero(`${CGROUP}/cpuacct/cpuacct.usage`);
  if (v1 != null) return v1 / 1000;
  const u = process.cpuUsage();
  return u.user + u.system;
}

/** Uso de CPU em % do limite, amostrado por `janelaMs`. */
async function usoCpuPercentual(janelaMs = JANELA_CPU_MS): Promise<number | null> {
  const inicio = await cpuMicros();
  const t0 = process.hrtime.bigint();
  await new Promise((r) => setTimeout(r, janelaMs));
  const fim = await cpuMicros();
  const decorridoUs = Number(process.hrtime.bigint() - t0) / 1000;
  const { nucleos } = await limiteCpu();
  const base = nucleos ?? cpus().length;
  if (!decorridoUs || !base) return null;
  return Math.round(((fim - inicio) / decorridoUs / base) * 1000) / 10;
}

function versaoPacote(nome: string): string | null {
  try {
    return JSON.parse(readFileSync(join(process.cwd(), 'node_modules', nome, 'package.json'), 'utf8')).version;
  } catch {
    return null;
  }
}

export function lerPackageProjeto(): { name?: string; version?: string; description?: string } {
  try {
    return JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8'));
  } catch {
    return {};
  }
}

/** Variáveis que o Railway injeta em todo deploy (vazias fora dele). */
export function infoDeploy(): Record<string, string | null> {
  const e = (k: string) => process.env[k] || null;
  return {
    ambiente: e('RAILWAY_ENVIRONMENT_NAME') ?? e('NODE_ENV'),
    servico: e('RAILWAY_SERVICE_NAME'),
    deploymentId: e('RAILWAY_DEPLOYMENT_ID'),
    replica: e('RAILWAY_REPLICA_ID'),
    regiao: e('RAILWAY_REPLICA_REGION'),
    commit: e('RAILWAY_GIT_COMMIT_SHA'),
    branch: e('RAILWAY_GIT_BRANCH'),
    mensagemCommit: e('RAILWAY_GIT_COMMIT_MESSAGE'),
    autor: e('RAILWAY_GIT_AUTHOR'),
    dominio: e('RAILWAY_PUBLIC_DOMAIN'),
  };
}

export function versoes(): Record<string, string | null> {
  return {
    node: process.versions.node,
    nestjs: versaoPacote('@nestjs/core'),
    fastify: versaoPacote('fastify'),
    typeorm: versaoPacote('typeorm'),
    pg: versaoPacote('pg'),
  };
}

export async function coletarInfra() {
  const [memoria, cpu, usoCpu] = await Promise.all([memoriaContainer(), limiteCpu(), usoCpuPercentual()]);
  const mem = process.memoryUsage();
  const atrasoMs = (v: number) => Math.round((v / 1e6) * 10) / 10;
  return {
    container: {
      memoriaOrigem: memoria.origem,
      memoriaUso: memoria.uso,
      memoriaLimite: memoria.limite,
      memoriaPercentual: memoria.uso != null && memoria.limite ? Math.round((memoria.uso / memoria.limite) * 1000) / 10 : null,
      cpuOrigem: cpu.origem,
      cpuLimiteNucleos: cpu.nucleos,
      cpuUsoPercentual: usoCpu,
    },
    processo: {
      pid: process.pid,
      uptimeSegundos: Math.round(process.uptime()),
      rss: mem.rss,
      heapUsado: mem.heapUsed,
      heapTotal: mem.heapTotal,
      externo: mem.external,
      eventLoopAtrasoMedioMs: atrasoMs(atrasoLoop.mean),
      eventLoopAtrasoP99Ms: atrasoMs(atrasoLoop.percentile(99)),
      eventLoopAtrasoMaxMs: atrasoMs(atrasoLoop.max),
    },
    host: {
      hostname: hostname(),
      plataforma: `${platform()} ${release()} (${arch()})`,
      nucleos: cpus().length,
      cargaMedia: loadavg().map((v) => Math.round(v * 100) / 100),
      uptimeSegundos: Math.round(uptime()),
    },
    versoes: versoes(),
    deploy: infoDeploy(),
  };
}

// ── Banco ────────────────────────────────────────────────────────────────────

function comTimeout<T>(promessa: Promise<T>, ms: number, mensagem: string): Promise<T> {
  let timer: NodeJS.Timeout;
  const limite = new Promise<never>((_, rejeitar) => {
    timer = setTimeout(() => rejeitar(new Error(mensagem)), ms);
  });
  return Promise.race([promessa, limite]).finally(() => clearTimeout(timer));
}

export async function infoBanco(ds: DataSource | null) {
  if (!ds?.isInitialized) return { conectado: false, erro: 'DataSource não inicializado' } as any;
  const t0 = Date.now();
  try {
    await ds.query('SELECT 1');
    const latenciaMs = Date.now() - t0;
    const [info] = await ds.query(
      `SELECT current_database() AS banco, version() AS versao, pg_database_size(current_database()) AS tamanho,
              (SELECT count(*) FROM pg_stat_activity WHERE datname = current_database()) AS conexoes`,
    );
    return { conectado: true, latenciaMs, banco: info.banco, versao: String(info.versao).split(',')[0], tamanho: Number(info.tamanho), conexoes: Number(info.conexoes) };
  } catch (e: any) {
    return { conectado: false, erro: e?.message };
  }
}

export async function statusMigrations(ds: DataSource) {
  const tabela = (ds.options as any).migrationsTableName || 'migrations';
  let executadas: { id: number; timestamp: string; name: string }[] = [];
  try {
    executadas = await ds.query(`SELECT id, "timestamp", name FROM "${tabela}" ORDER BY id DESC`);
  } catch {
    executadas = [];
  }
  const nomesExecutados = new Set(executadas.map((m) => m.name));
  const pendentes = ds.migrations.map((m: any) => m.name || m.constructor.name).filter((n: string) => !nomesExecutados.has(n));
  return { tabela, executadas, pendentes };
}

// ── Rotas de infra por chave ────────────────────────────────────────────────

export interface DependenciaInfra {
  tipo: 'servico' | 'frontend';
  nome: string;
  descricao: string;
  parametro: string;
  url: () => string | null | Promise<string | null>;
}

export interface DependenciaVerificada {
  tipo: 'banco' | 'servico' | 'frontend';
  nome: string;
  descricao: string;
  parametro: string | null;
  url: string | null;
  configurado: boolean;
  sucesso: boolean;
  latenciaMs: number | null;
  mensagem: string;
  banco: { nome: string; versao: string; tamanhoBytes: number; conexoes: number } | null;
}

export interface CoberturaInfra {
  linhas: number;
  statements: number;
  branches: number;
  funcoes: number;
  geradoEm: string;
}

const arredondar1 = (v: number) => Math.round(v * 10) / 10;
const atrasoMsSpec = (ns: number) => (isFinite(ns) ? arredondar1(Math.max(0, ns / 1e6 - RESOLUCAO_EVENT_LOOP_MS)) : 0);
const numeroOuNulo = (v: number | null | undefined) => (v == null || !isFinite(v) ? null : v);

function projetoInfra(): { nome: string | null; versao: string | null } {
  const pkg = lerPackageProjeto();
  return { nome: pkg.name ?? null, versao: pkg.version ?? null };
}

function lerEventLoopSpec() {
  const leitura = {
    atrasoMedioMs: atrasoMsSpec(atrasoLoopSpec.mean),
    atrasoP99Ms: atrasoMsSpec(atrasoLoopSpec.percentile(99)),
    atrasoMaximoMs: atrasoMsSpec(atrasoLoopSpec.max),
    desde: atrasoLoopSpecDesde.toISOString(),
  };
  atrasoLoopSpec.reset();
  atrasoLoopSpecDesde = new Date();
  return leitura;
}

async function bancoEMigrations(ds: DataSource | null) {
  if (!ds?.isInitialized) {
    return { banco: { conectado: false, latenciaMs: null, erro: 'DataSource não inicializado' as string | null }, migrations: null };
  }
  const t0 = Date.now();
  try {
    await comTimeout(ds.query('SELECT 1'), TIMEOUT_BANCO_MS, 'Tempo esgotado (3 s)');
  } catch (e: any) {
    return { banco: { conectado: false, latenciaMs: null, erro: String(e?.message ?? 'Falha ao consultar o banco') as string | null }, migrations: null };
  }
  const latenciaMs = Date.now() - t0;
  try {
    const st = await comTimeout(statusMigrations(ds), TIMEOUT_BANCO_MS, 'Tempo esgotado (3 s)');
    return {
      banco: { conectado: true, latenciaMs, erro: null as string | null },
      migrations: { executadas: st.executadas.length, pendentes: st.pendentes.length, ultima: st.executadas[0]?.name ?? null },
    };
  } catch {
    return { banco: { conectado: true, latenciaMs, erro: null as string | null }, migrations: null };
  }
}

/** Spec de infra do projeto (GET /interno/infra/spec): sem chamada externa, só container, processo e banco. */
export async function coletarSpecInfra(ds: DataSource | null) {
  const [memoria, cpu, usoCpu, bancoMigrations] = await Promise.all([memoriaContainer(), limiteCpu(), usoCpuPercentual(), bancoEMigrations(ds)]);
  const mem = process.memoryUsage();
  const uptimeSegundos = Math.round(process.uptime());
  return {
    versaoContrato: VERSAO_CONTRATO_INFRA,
    coletadoEm: new Date().toISOString(),
    projeto: projetoInfra(),
    container: {
      cpuUsoPercentual: numeroOuNulo(usoCpu),
      cpuLimiteNucleos: cpu.nucleos != null ? Math.round(cpu.nucleos * 100) / 100 : null,
      cpuOrigem: cpu.origem,
      cpuJanelaMs: JANELA_CPU_MS,
      memoriaUsoBytes: numeroOuNulo(memoria.uso),
      memoriaLimiteBytes: numeroOuNulo(memoria.limite),
      memoriaPercentual: memoria.uso != null && memoria.limite ? arredondar1((memoria.uso / memoria.limite) * 100) : null,
      memoriaOrigem: memoria.origem,
    },
    processo: {
      pid: process.pid,
      uptimeSegundos,
      iniciadoEm: new Date(Date.now() - uptimeSegundos * 1000).toISOString(),
      rssBytes: mem.rss,
      heapUsadoBytes: mem.heapUsed,
      heapTotalBytes: mem.heapTotal,
      externoBytes: mem.external,
    },
    eventLoop: lerEventLoopSpec(),
    host: {
      hostname: hostname(),
      plataforma: `${platform()} ${release()} (${arch()})`,
      nucleos: cpus().length,
      cargaMedia: loadavg().map((v) => Math.round(v * 100) / 100),
      uptimeSegundos: Math.round(uptime()),
    },
    versoes: versoes(),
    deploy: infoDeploy(),
    banco: bancoMigrations.banco,
    migrations: bancoMigrations.migrations,
  };
}

function origemDe(valor: string | null | undefined): string | null {
  const texto = (valor ?? '').toString().trim();
  if (!texto) return null;
  try {
    const url = new URL(texto);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.origin : null;
  } catch {
    return null;
  }
}

/** Confere uma dependência (serviço: GET /health; frontend: GET /). Nunca lança e nunca envia chave. */
export async function verificarDependencia(dep: DependenciaInfra, timeoutMs = 5000): Promise<DependenciaVerificada> {
  const base: DependenciaVerificada = {
    tipo: dep.tipo,
    nome: dep.nome,
    descricao: dep.descricao,
    parametro: dep.parametro,
    url: null,
    configurado: false,
    sucesso: false,
    latenciaMs: null,
    mensagem: `Endereço não configurado (${dep.parametro})`,
    banco: null,
  };
  let origem: string | null = null;
  try {
    origem = origemDe(await dep.url());
  } catch {
    origem = null;
  }
  if (!origem) return base;

  const t0 = Date.now();
  try {
    const resposta = await fetch(`${origem}${dep.tipo === 'frontend' ? '/' : '/health'}`, {
      method: 'GET',
      redirect: 'follow',
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const latenciaMs = Date.now() - t0;
    try {
      await resposta.body?.cancel();
    } catch {
      // corpo já consumido ou fechado
    }
    return { ...base, url: origem, configurado: true, sucesso: resposta.status === 200, latenciaMs, mensagem: `HTTP ${resposta.status}` };
  } catch (e: any) {
    const latenciaMs = Date.now() - t0;
    const expirou = e?.name === 'AbortError' || e?.name === 'TimeoutError';
    const mensagem = expirou ? `Tempo esgotado (${Math.round(timeoutMs / 1000)} s)` : String(e?.cause?.message ?? e?.message ?? 'Falha de rede');
    return { ...base, url: origem, configurado: true, sucesso: false, latenciaMs, mensagem };
  }
}

async function verificarBanco(ds: DataSource | null): Promise<DependenciaVerificada> {
  const base: DependenciaVerificada = {
    tipo: 'banco',
    nome: 'banco',
    descricao: 'Banco de dados deste projeto (Postgres)',
    parametro: null,
    url: null,
    configurado: true,
    sucesso: false,
    latenciaMs: null,
    mensagem: 'DataSource não inicializado',
    banco: null,
  };
  if (!ds?.isInitialized) return base;
  try {
    const info = await comTimeout(infoBanco(ds), TIMEOUT_BANCO_MS, 'Tempo esgotado (3 s)');
    if (!info.conectado) return { ...base, mensagem: String(info.erro ?? 'Falha ao consultar o banco') };
    return {
      ...base,
      sucesso: true,
      latenciaMs: info.latenciaMs,
      mensagem: 'ok',
      banco: { nome: info.banco, versao: info.versao, tamanhoBytes: info.tamanho, conexoes: info.conexoes },
    };
  } catch (e: any) {
    return { ...base, mensagem: String(e?.message ?? 'Falha ao consultar o banco') };
  }
}

const ORDEM_TIPO: Record<DependenciaVerificada['tipo'], number> = { banco: 0, servico: 1, frontend: 2 };

/** Health do projeto (GET /interno/infra/health): banco + dependências em paralelo; falhas primeiro. */
export async function coletarHealthInfra(ds: DataSource | null, deps: DependenciaInfra[], cobertura: CoberturaInfra | null = null) {
  const dependencias = await Promise.all([verificarBanco(ds), ...deps.map((d) => verificarDependencia(d))]);
  dependencias.sort(
    (a, b) => Number(a.sucesso) - Number(b.sucesso) || ORDEM_TIPO[a.tipo] - ORDEM_TIPO[b.tipo] || a.nome.localeCompare(b.nome),
  );
  return {
    versaoContrato: VERSAO_CONTRATO_INFRA,
    verificadoEm: new Date().toISOString(),
    projeto: projetoInfra(),
    dependencias,
    cobertura,
  };
}
