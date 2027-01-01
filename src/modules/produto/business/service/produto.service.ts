import { Injectable, Logger } from '@nestjs/common';
import { VariaveisAmbienteService } from '@shared/business/service/variaveis-ambiente.service';
import { ConflitoException } from '@shared/exception/conflito.exception';
import { NegocioException } from '@shared/exception/negocio.exception';
import { ProdutoRequest } from '../../controller/request/produto.request';
import { ProdutoResponse } from '../../controller/response/produto.response';
import { ProdutoNaoEncontradoException } from '../../exception/produto-nao-encontrado.exception';
import { SituacaoProduto } from '../../model/enums/situacao-produto';
import { Produto } from '../../model/produto';
import { ProdutoDto } from '../../public/dtos/produto.dto';
import { normalizarCodigo, paraProduto, paraProdutoDto, paraProdutoResponse } from '../converter/produto.converter';
import { FiltroProdutos, ProdutoRepository, violouCodigoUnico } from '../repository/produto.repository';

/** Maior `integer` do Postgres: um id acima disso não existe (e derrubaria a consulta). */
const MAIOR_ID = 2_147_483_647;

export interface PaginaProdutos {
  produtos: ProdutoResponse[];
  total: number;
  pagina: number;
  limite: number;
}

@Injectable()
export class ProdutoService {
  private readonly logger = new Logger(`produto/${ProdutoService.name}`);

  constructor(
    private readonly repo: ProdutoRepository,
    private readonly variaveis: VariaveisAmbienteService,
  ) {}

  async listar(aplicativoId: number, filtro: FiltroProdutos): Promise<PaginaProdutos> {
    const [produtos, total] = await this.repo.listar(aplicativoId, filtro);
    return { produtos: produtos.map(paraProdutoResponse), total, pagina: filtro.pagina, limite: filtro.limite };
  }

  async buscar(aplicativoId: number, id: number): Promise<ProdutoResponse> {
    return paraProdutoResponse(await this.obter(aplicativoId, id));
  }

  /** R1: código único no aplicativo. R5: limite de produtos por aplicativo (parâmetro; 0 = sem limite). */
  async criar(aplicativoId: number, dados: ProdutoRequest): Promise<ProdutoResponse> {
    await this.conferirCodigoLivre(aplicativoId, dados.codigo);
    await this.conferirLimite(aplicativoId);
    const salvo = await this.gravar(paraProduto(aplicativoId, dados));
    this.logger.log(`Produto criado id=${salvo.id} aplicativo=${aplicativoId}`);
    return paraProdutoResponse(salvo);
  }

  async atualizar(aplicativoId: number, id: number, dados: ProdutoRequest): Promise<ProdutoResponse> {
    const atual = await this.obter(aplicativoId, id);
    await this.conferirCodigoLivre(aplicativoId, dados.codigo, atual.id);
    return paraProdutoResponse(await this.gravar(paraProduto(aplicativoId, dados, atual)));
  }

  async alterarSituacao(aplicativoId: number, id: number, situacao: SituacaoProduto): Promise<ProdutoResponse> {
    const atual = await this.obter(aplicativoId, id);
    atual.situacao = situacao;
    return paraProdutoResponse(await this.gravar(atual));
  }

  /** Exclusão lógica: some de tudo e libera o código (R3). */
  async excluir(aplicativoId: number, id: number): Promise<void> {
    await this.obter(aplicativoId, id);
    await this.repo.excluir(aplicativoId, id);
    this.logger.log(`Produto excluído id=${id} aplicativo=${aplicativoId}`);
  }

  async buscarDto(aplicativoId: number, id: number): Promise<ProdutoDto | null> {
    if (!this.idPossivel(id)) return null;
    const produto = await this.repo.buscarPorId(aplicativoId, id);
    return produto ? paraProdutoDto(produto) : null;
  }

  async buscarVariosDto(aplicativoId: number, ids: number[]): Promise<ProdutoDto[]> {
    const validos = [...new Set(ids)].filter((id) => this.idPossivel(id));
    if (!validos.length) return [];
    return (await this.repo.buscarPorIds(aplicativoId, validos)).map(paraProdutoDto);
  }

  private idPossivel(id: number): boolean {
    return Number.isInteger(id) && id > 0 && id <= MAIOR_ID;
  }

  private async obter(aplicativoId: number, id: number): Promise<Produto> {
    const produto = this.idPossivel(id) ? await this.repo.buscarPorId(aplicativoId, id) : null;
    if (!produto) throw new ProdutoNaoEncontradoException();
    return produto;
  }

  private async conferirCodigoLivre(aplicativoId: number, codigo: string, ignorarId?: number): Promise<void> {
    const outro = await this.repo.buscarPorCodigo(aplicativoId, normalizarCodigo(codigo));
    if (outro && outro.id !== ignorarId) throw this.codigoEmUso();
  }

  /**
   * Conta e depois grava, sem trava: duas criações ao mesmo tempo podem passar do limite em 1 (aceito no exemplo). Se a
   * sua regra não tolerar isso, conte e grave na mesma transação com trava (`TransacaoRepository` + `SELECT ... FOR UPDATE`).
   */
  private async conferirLimite(aplicativoId: number): Promise<void> {
    const limite = this.variaveis.inteiro('PRODUTO_LIMITE_POR_APLICATIVO', aplicativoId);
    if (limite > 0 && (await this.repo.contar(aplicativoId)) >= limite) {
      throw new NegocioException(`Limite de ${limite} produto(s) atingido.`, 'PRODUTO_LIMITE_ATINGIDO');
    }
  }

  /** A corrida entre duas gravações com o mesmo código passa da conferência e para no índice único: também 409. */
  private async gravar(produto: Produto): Promise<Produto> {
    try {
      return await this.repo.salvar(produto);
    } catch (erro) {
      if (violouCodigoUnico(erro)) throw this.codigoEmUso();
      throw erro;
    }
  }

  private codigoEmUso(): ConflitoException {
    return new ConflitoException('Já existe um produto com este código.', 'PRODUTO_CODIGO_EM_USO');
  }
}
