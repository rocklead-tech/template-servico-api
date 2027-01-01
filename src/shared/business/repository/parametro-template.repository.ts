import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { ParametroTemplate } from '../../model/parametro-template';
import { Transacao } from './transacao.repository';

/** Valores dos parâmetros: globais (`aplicativo_id` nulo) e por aplicativo. */
@Injectable()
export class ParametroTemplateRepository {
  constructor(@InjectRepository(ParametroTemplate) private readonly repo: Repository<ParametroTemplate>) {}

  /** Todos (globais e de todos os aplicativos): é o que vai para o cache. */
  listarTodos(): Promise<ParametroTemplate[]> {
    return this.repo.find({ order: { chave: 'ASC' } });
  }

  /** Uma linha por (aplicativo, chave): procura e grava (os índices únicos são parciais, por causa do global nulo). */
  async salvar(aplicativoId: number | null, chave: string, valor: string | null, atualizadoPor: string, tx?: Transacao): Promise<void> {
    const repo = tx ? tx.getRepository(ParametroTemplate) : this.repo;
    const existente = await repo.findOne({ where: { chave, aplicativoId: aplicativoId ?? IsNull() } });
    await repo.save({ ...(existente ?? {}), aplicativoId, chave, valor, atualizadoPor });
  }
}
