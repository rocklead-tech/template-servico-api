import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ParametroTemplateRepository } from '../repository/parametro-template.repository';
import { TransacaoRepository } from '../repository/transacao.repository';
import { paraGruposDeParametros, ValorEfetivo } from '../converter/parametro.converter';
import { GrupoParametrosResponse } from '../../controller/response/grupo-parametros.response';
import { NegocioException } from '../../exception/negocio.exception';
import { ParametroTemplate } from '../../model/parametro-template';
import { aceitaEscopo, normalizarValor, PARAMETROS_POR_CHAVE, validarParametro } from '../../utils/parametros';
import { podeLerTabela } from '../../database/estado-banco';

const VALIDADE_CACHE_MS = 60_000;
const GLOBAL = 'g';

export interface AlteracaoParametro {
  chave: string;
  valor?: string | null;
}

/**
 * **Única porta de leitura das variáveis no código de negócio** (no lugar do `ConfigService`/`process.env`).
 *
 * `get('CHAVE', aplicativoId)`, nesta ordem (conforme o escopo do catálogo):
 *   1. valor do **aplicativo** (`tb_parametros_template`, escopo `aplicativo` ou `ambos`);
 *   2. valor **global** (mesma tabela, `aplicativo_id` nulo; escopo `global` ou `ambos`);
 *   3. **ambiente** (painel do Railway, `.env`), só para escopo `global` ou `ambos`;
 *   4. **padrão** do catálogo (`shared/utils/parametros.ts e <modulo>.parametros.ts`).
 * Só as chaves do catálogo são lidas do banco; fora dele, só o ambiente. Tudo com `trim`; vazio, `undefined` e "null"
 * viram `null`. Valor fora do formato é ignorado (com aviso no log). Cache em memória (1 pod), refeito ao salvar e a
 * cada minuto.
 */
@Injectable()
export class VariaveisAmbienteService implements OnModuleInit {
  private readonly logger = new Logger(`shared/${VariaveisAmbienteService.name}`);
  private valores = new Map<string, string>();
  private carregadoEm = 0;
  private recarregando: Promise<void> | null = null;
  private readonly avisados = new Set<string>();

  constructor(
    private readonly repo: ParametroTemplateRepository,
    private readonly config: ConfigService,
    private readonly transacao: TransacaoRepository,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.recarregar();
  }

  /** Valor da variável para o aplicativo (ou o global, sem aplicativo), ou null. */
  get(chave: string, aplicativoId: number | null = null): string | null {
    if (Date.now() - this.carregadoEm > VALIDADE_CACHE_MS && !this.recarregando) void this.recarregar();
    return this.resolver(chave, aplicativoId).valor;
  }

  /** Inteiro do catálogo (os parâmetros numéricos sempre têm padrão). */
  inteiro(chave: string, aplicativoId: number | null = null): number {
    return Number(this.get(chave, aplicativoId));
  }

  recarregar(): Promise<void> {
    if (this.recarregando) return this.recarregando;
    this.recarregando = (async () => {
      try {
        if (!podeLerTabela('tb_parametros_template', 'Leitura dos parâmetros no banco (valem o ambiente e o padrão)')) return;
        this.valores = this.valoresValidos(await this.repo.listarTodos());
      } catch (e) {
        this.logger.error(`Não foi possível ler os parâmetros no banco; valem o ambiente e o padrão: ${(e as Error).message}`);
      } finally {
        this.carregadoEm = Date.now();
        this.recarregando = null;
      }
    })();
    return this.recarregando;
  }

  // ── Telas (painel e BFF dos projetos) ──────────────────────────────────

  /** Parâmetros de um nível: global (`aplicativoId` null) ou de um aplicativo, com o valor que vale e a origem. */
  async listar(aplicativoId: number | null): Promise<GrupoParametrosResponse[]> {
    const todas = await this.repo.listarTodos();
    this.valores = this.valoresValidos(todas);
    this.carregadoEm = Date.now();
    const doNivel = todas.filter((l) => (l.aplicativoId ?? null) === aplicativoId);
    return paraGruposDeParametros(aplicativoId, doNivel, (chave) => this.resolver(chave, aplicativoId));
  }

  /** Confere sem gravar (o BFF do projeto valida aqui e no próprio backend antes de gravar nos dois). */
  validar(aplicativoId: number | null, alteracoes: AlteracaoParametro[]): Map<string, string | null> {
    const erros: string[] = [];
    const porChave = new Map<string, string | null>();
    for (const a of alteracoes) {
      const def = PARAMETROS_POR_CHAVE.get(a.chave);
      if (!def || !aceitaEscopo(def, aplicativoId)) {
        erros.push(`Parâmetro desconhecido: ${a.chave}.`);
        continue;
      }
      if (porChave.has(a.chave)) {
        erros.push(`${def.rotulo}: enviado mais de uma vez.`);
        continue;
      }
      const r = validarParametro(def, a.valor);
      if ('erro' in r) erros.push(r.erro);
      else porChave.set(a.chave, r.valor);
    }
    if (erros.length) throw new NegocioException(erros.join(' '));
    if (!porChave.size) throw new NegocioException('Nada para salvar.');
    return porChave;
  }

  /** Grava tudo ou nada. O log diz quem e quais chaves, nunca os valores. */
  async salvar(aplicativoId: number | null, alteracoes: AlteracaoParametro[], quem: string): Promise<GrupoParametrosResponse[]> {
    const porChave = this.validar(aplicativoId, alteracoes);
    const autor = normalizarValor(quem) ?? 'desconhecido';
    await this.transacao.executar(async (tx) => {
      for (const [chave, valor] of porChave) await this.repo.salvar(aplicativoId, chave, valor, autor, tx);
    });
    this.logger.log(`Parâmetros ${aplicativoId === null ? 'globais' : `do aplicativo=${aplicativoId}`} alterados por ${autor}: ${[...porChave.keys()].join(', ')}`);
    return this.listar(aplicativoId);
  }

  // ── Interno ────────────────────────────────────────────────────────────

  private resolver(chave: string, aplicativoId: number | null): ValorEfetivo {
    const def = PARAMETROS_POR_CHAVE.get(chave);
    if (def) {
      if (aplicativoId !== null && def.escopo !== 'global') {
        const doAplicativo = this.valores.get(`${aplicativoId}:${chave}`);
        if (doAplicativo !== undefined) return { valor: doAplicativo, origem: 'aplicativo' };
      }
      if (def.escopo !== 'aplicativo') {
        const global = this.valores.get(`${GLOBAL}:${chave}`);
        if (global !== undefined) return { valor: global, origem: 'global' };
      }
    }
    if (!def || def.escopo !== 'aplicativo') {
      const doAmbiente = normalizarValor(this.config.get(chave));
      if (doAmbiente !== null) {
        if (!def) return { valor: doAmbiente, origem: 'ambiente' };
        const r = validarParametro(def, doAmbiente);
        if ('valor' in r && r.valor !== null) return { valor: r.valor, origem: 'ambiente' };
        this.avisarUmaVez(chave, `${chave} no ambiente está fora do formato e foi ignorada (vale o padrão).`);
      }
    }
    const padrao = normalizarValor(def?.padrao);
    return { valor: padrao, origem: padrao === null ? 'vazio' : 'padrao' };
  }

  private valoresValidos(linhas: ParametroTemplate[]): Map<string, string> {
    const mapa = new Map<string, string>();
    for (const l of linhas) {
      const def = PARAMETROS_POR_CHAVE.get(l.chave);
      const nivel = l.aplicativoId ?? null;
      if (!def || !aceitaEscopo(def, nivel)) continue;
      const r = validarParametro(def, l.valor);
      if ('valor' in r) {
        if (r.valor !== null) mapa.set(`${nivel ?? GLOBAL}:${l.chave}`, r.valor);
      } else {
        this.avisarUmaVez(`banco:${nivel}:${l.chave}`, `${l.chave} no banco (aplicativo=${nivel ?? 'global'}) está fora do formato e foi ignorada.`);
      }
    }
    return mapa;
  }

  private avisarUmaVez(id: string, mensagem: string): void {
    if (this.avisados.has(id)) return;
    this.avisados.add(id);
    this.logger.warn(mensagem);
  }
}
