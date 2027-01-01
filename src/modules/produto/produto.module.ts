import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { GrupoMenu } from '@shared/controller/paginas/registro-painel';

import './produto.parametros';
import { ProdutoRepository } from './business/repository/produto.repository';
import { ProdutoService } from './business/service/produto.service';
import { PainelProdutosController } from './controller/paginas/painel-produtos.controller';
import { ProdutoController } from './controller/produto.controller';
import { Produto } from './model/produto';
import { ProdutoFacade } from './public/produto.facade';

/** Itens do módulo no menu da área interna (montado no `main.ts`). */
export const MENU_PRODUTO: GrupoMenu = {
  titulo: 'Produtos (exemplo)',
  itens: [{ titulo: 'Produtos', url: 'paginas/produtos' }],
};

/**
 * EXEMPLO DO TEMPLATE: serve de modelo para o módulo do projeto novo e depois é APAGADO (README, "Apagar o exemplo
 * Produto"). Não construa regra de verdade aqui nem dependa da `ProdutoFacade`.
 *
 * A única porta para os outros módulos é a `ProdutoFacade`.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Produto])],
  controllers: [ProdutoController, PainelProdutosController],
  providers: [ProdutoRepository, ProdutoService, ProdutoFacade],
  exports: [ProdutoFacade],
})
export class ProdutoModule {}
