import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, QueryFailedError, Repository } from 'typeorm';
import { escaparLike } from '@shared/utils/like';
import { SituacaoProduto } from '../../model/enums/situacao-produto';
import { Produto } from '../../model/produto';

export interface FiltroProdutos {
  busca?: string;
  situacao?: SituacaoProduto;
  pagina: number;
  limite: number;
}

/** A gravação bateu no índice único do código (duas requisições ao mesmo tempo com o mesmo código)? */
export function violouCodigoUnico(erro: unknown): boolean {
  if (!(erro instanceof QueryFailedError)) return false;
  const causa = erro.driverError as { code?: string; constraint?: string };
  return causa.code === '23505' && causa.constraint === 'UQ_produtos_codigo';
}

/** Toda consulta filtra o aplicativo; os excluídos ficam de fora (exclusão lógica do TypeORM). */
@Injectable()
export class ProdutoRepository {
  constructor(@InjectRepository(Produto) private readonly repo: Repository<Produto>) {}

  /** Por nome e depois id. Devolve a página e o total do filtro. */
  listar(aplicativoId: number, filtro: FiltroProdutos): Promise<[Produto[], number]> {
    const consulta = this.repo.createQueryBuilder('p').where('p.aplicativoId = :aplicativoId', { aplicativoId });
    if (filtro.situacao) consulta.andWhere('p.situacao = :situacao', { situacao: filtro.situacao });
    if (filtro.busca) {
      consulta.andWhere('(p.nome ILIKE :busca OR p.codigo ILIKE :busca)', { busca: `%${escaparLike(filtro.busca)}%` });
    }
    return consulta
      .orderBy('p.nome', 'ASC')
      .addOrderBy('p.id', 'ASC')
      .skip((filtro.pagina - 1) * filtro.limite)
      .take(filtro.limite)
      .getManyAndCount();
  }

  buscarPorId(aplicativoId: number, id: number): Promise<Produto | null> {
    return this.repo.findOne({ where: { id, aplicativoId } });
  }

  buscarPorIds(aplicativoId: number, ids: number[]): Promise<Produto[]> {
    return this.repo.find({ where: { id: In(ids), aplicativoId }, order: { nome: 'ASC', id: 'ASC' } });
  }

  buscarPorCodigo(aplicativoId: number, codigo: string): Promise<Produto | null> {
    return this.repo.findOne({ where: { codigo, aplicativoId } });
  }

  contar(aplicativoId: number): Promise<number> {
    return this.repo.count({ where: { aplicativoId } });
  }

  salvar(produto: Produto): Promise<Produto> {
    return this.repo.save(produto);
  }

  async excluir(aplicativoId: number, id: number): Promise<void> {
    await this.repo.softDelete({ id, aplicativoId });
  }
}
