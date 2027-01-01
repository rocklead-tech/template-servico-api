import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { podeUsarBanco } from '../../database/estado-banco';

export interface Rotina {
  /** `<modulo>.<rotina>` (ex.: `estoque.limpeza`). */
  nome: string;
  intervaloMs: number;
  fn: () => Promise<unknown>;
}

export interface SituacaoRotina {
  nome: string;
  intervaloMs: number;
  rodando: boolean;
  ultimaExecucao: Date | null;
  ultimoErro: string | null;
}

/**
 * Agendador único do processo (1 pod; com mais réplicas precisa de trava). Cada módulo registra as rotinas dele no
 * `onModuleInit` (`registrar`); os timers começam no `onApplicationBootstrap`, depois de todos os módulos, e só se o
 * banco já tiver as tabelas (`podeUsarBanco`). Cada rodada só começa se a anterior da mesma rotina terminou, e a falha de
 * uma rotina vai para o log sem derrubar as outras.
 *
 * O template não liga nenhuma rotina. Para criar uma, num service do módulo (que entra nos `providers` dele):
 * ```ts
 * @Injectable()
 * export class RotinasEstoqueService implements OnModuleInit {
 *   constructor(private readonly agendador: AgendadorService) {}
 *
 *   onModuleInit(): void {
 *     this.agendador.registrar('estoque.limpeza', 60 * 60 * 1000, () => this.limpar());
 *   }
 * }
 * ```
 */
@Injectable()
export class AgendadorService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('shared/AgendadorService');
  private readonly rotinas = new Map<string, Rotina>();
  private readonly timers: NodeJS.Timeout[] = [];
  private readonly rodando = new Set<string>();
  private readonly ultimas = new Map<string, { em: Date; erro: string | null }>();
  private iniciado = false;

  /** Registra uma rotina. Nome repetido é erro de programação (lança). Registrada depois da subida: agenda na hora. */
  registrar(nome: string, intervaloMs: number, fn: () => Promise<unknown>): void {
    if (this.rotinas.has(nome)) throw new Error(`Rotina registrada duas vezes: ${nome}`);
    const rotina = { nome, intervaloMs, fn };
    this.rotinas.set(nome, rotina);
    if (this.iniciado) this.agendar(rotina);
  }

  onApplicationBootstrap(): void {
    if (this.rotinas.size && !podeUsarBanco(`Rotinas automáticas (${[...this.rotinas.keys()].join(', ')})`)) return;
    this.iniciado = true;
    this.rotinas.forEach((r) => this.agendar(r));
  }

  onModuleDestroy(): void {
    this.timers.forEach((t) => clearInterval(t));
    this.timers.length = 0;
    this.iniciado = false;
  }

  /** Roda uma rotina se ela não estiver rodando (timers, testes e o painel). */
  async executar(nome: string, fn: () => Promise<unknown>): Promise<void> {
    if (this.rodando.has(nome)) return;
    this.rodando.add(nome);
    try {
      await fn();
      this.ultimas.set(nome, { em: new Date(), erro: null });
    } catch (e) {
      const erro = (e as Error).message;
      this.ultimas.set(nome, { em: new Date(), erro });
      this.logger.error(`Rotina ${nome} falhou: ${erro}`);
    } finally {
      this.rodando.delete(nome);
    }
  }

  /** As rotinas registradas, por módulo (para a área interna). */
  situacao(): SituacaoRotina[] {
    return [...this.rotinas.values()].map((r) => ({
      nome: r.nome,
      intervaloMs: r.intervaloMs,
      rodando: this.rodando.has(r.nome),
      ultimaExecucao: this.ultimas.get(r.nome)?.em ?? null,
      ultimoErro: this.ultimas.get(r.nome)?.erro ?? null,
    }));
  }

  private agendar(r: Rotina): void {
    const t = setInterval(() => void this.executar(r.nome, r.fn), r.intervaloMs);
    t.unref?.();
    this.timers.push(t);
  }
}
