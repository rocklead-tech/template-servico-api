import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AplicativoAtual } from '@shared/decorator/aplicativo-atual.decorator';
import { Aplicativo } from '@shared/model/aplicativo';
import { criarRetorno, criarRetornoLista, criarRetornoVazio } from '@shared/utils/retorno';
import { ProdutoService } from '../business/service/produto.service';
import { SituacaoProduto } from '../model/enums/situacao-produto';
import { AlterarSituacaoProdutoRequest } from './request/alterar-situacao-produto.request';
import { ListarProdutosRequest } from './request/listar-produtos.request';
import { ProdutoRequest } from './request/produto.request';

@ApiTags('produto · produtos')
@ApiHeader({ name: 'X-Api-Key', required: true, description: 'Chave de integração do aplicativo' })
@Controller('api/produtos')
export class ProdutoController {
  constructor(private readonly produtos: ProdutoService) {}

  @Get()
  @ApiOperation({ summary: 'Lista paginada, por nome (filtros: busca e situação)' })
  async listar(@AplicativoAtual() app: Aplicativo, @Query() filtro: ListarProdutosRequest) {
    const { produtos, total, pagina, limite } = await this.produtos.listar(app.id, filtro);
    return criarRetornoLista(produtos, total, pagina, limite);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Um produto' })
  async buscar(@AplicativoAtual() app: Aplicativo, @Param('id', ParseIntPipe) id: number) {
    return criarRetorno(await this.produtos.buscar(app.id, id));
  }

  @Post()
  @ApiOperation({ summary: 'Cadastra um produto' })
  async criar(@AplicativoAtual() app: Aplicativo, @Body() dados: ProdutoRequest) {
    return criarRetorno(await this.produtos.criar(app.id, dados), 'Produto cadastrado.');
  }

  @Put(':id')
  @ApiOperation({ summary: 'Altera um produto' })
  async atualizar(@AplicativoAtual() app: Aplicativo, @Param('id', ParseIntPipe) id: number, @Body() dados: ProdutoRequest) {
    return criarRetorno(await this.produtos.atualizar(app.id, id, dados), 'Produto atualizado.');
  }

  @Patch(':id/situacao')
  @ApiOperation({ summary: 'Ativa ou inativa um produto' })
  async alterarSituacao(
    @AplicativoAtual() app: Aplicativo,
    @Param('id', ParseIntPipe) id: number,
    @Body() dados: AlterarSituacaoProdutoRequest,
  ) {
    const produto = await this.produtos.alterarSituacao(app.id, id, dados.situacao);
    return criarRetorno(produto, dados.situacao === SituacaoProduto.ATIVO ? 'Produto ativado.' : 'Produto inativado.');
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Exclui um produto (exclusão lógica)' })
  async excluir(@AplicativoAtual() app: Aplicativo, @Param('id', ParseIntPipe) id: number) {
    await this.produtos.excluir(app.id, id);
    return criarRetornoVazio('Produto excluído.');
  }
}
