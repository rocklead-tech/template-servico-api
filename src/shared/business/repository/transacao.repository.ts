import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

/** Handle opaco de transação: o service só repassa aos métodos dos repositories (parâmetro `tx`). */
export type Transacao = EntityManager;

/**
 * Único ponto em que a camada de serviço abre uma transação.
 * O service NÃO usa o handle diretamente: só o repassa aos repositories (`repo.metodo(..., tx)`).
 * Nos testes, basta um fake: `{ executar: (fn) => fn({} as Transacao) }`.
 */
@Injectable()
export class TransacaoRepository {
  constructor(private readonly dataSource: DataSource) {}

  executar<T>(fn: (tx: Transacao) => Promise<T>): Promise<T> {
    return this.dataSource.transaction(fn);
  }
}
