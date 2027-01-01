import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Aplicativo } from '../../model/aplicativo';

@Injectable()
export class AplicativoRepository {
  constructor(@InjectRepository(Aplicativo) private readonly repo: Repository<Aplicativo>) {}

  listar(): Promise<Aplicativo[]> {
    return this.repo.find({ order: { nome: 'ASC' } });
  }

  buscarPorId(id: number): Promise<Aplicativo | null> {
    return this.repo.findOne({ where: { id } });
  }

  buscarPorUuid(uuid: string): Promise<Aplicativo | null> {
    return this.repo.findOne({ where: { uuid } });
  }

  buscarPorChaveHash(chaveHash: string): Promise<Aplicativo | null> {
    return this.repo.findOne({ where: { chaveHash } });
  }

  salvar(dados: Partial<Aplicativo>): Promise<Aplicativo> {
    return this.repo.save(dados);
  }
}
