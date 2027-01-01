import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { AplicativoService } from '@shared/business/service/aplicativo.service';
import { idOpcional, pagina } from '@shared/controller/paginas/painel.util';
import { ProdutoService } from '../../business/service/produto.service';
import { SituacaoProduto } from '../../model/enums/situacao-produto';

const POR_PAGINA = 20;

/** Painel `/paginas/produtos` (login interno): os produtos de cada aplicativo, só leitura. */
@ApiExcludeController()
@Controller('paginas/produtos')
export class PainelProdutosController {
  constructor(
    private readonly produtos: ProdutoService,
    private readonly aplicativos: AplicativoService,
  ) {}

  @Get()
  async listar(@Query() query: Record<string, string>, @Res() reply: FastifyReply) {
    const aplicativos = await this.aplicativos.listar();
    const aplicativoId = idOpcional(query.aplicativo) ?? aplicativos[0]?.id ?? null;
    const busca = String(query.busca ?? '')
      .trim()
      .slice(0, 120);
    const situacao = Object.values(SituacaoProduto).find((s) => String(s) === query.situacao);
    const atual = pagina(query.pagina);
    const resultado = aplicativoId
      ? await this.produtos.listar(aplicativoId, { busca, situacao, pagina: atual, limite: POR_PAGINA })
      : { produtos: [], total: 0 };

    const link = (p: number) =>
      new URLSearchParams({ aplicativo: aplicativoId ? String(aplicativoId) : '', busca, situacao: situacao ?? '', pagina: String(p) }).toString();

    return reply.view('produto/lista', {
      aplicativos,
      aplicativoId,
      busca,
      situacao: situacao ?? '',
      situacoes: Object.values(SituacaoProduto),
      produtos: resultado.produtos,
      total: resultado.total,
      pagina: atual,
      anterior: atual > 1 ? link(atual - 1) : null,
      proxima: atual * POR_PAGINA < resultado.total ? link(atual + 1) : null,
    });
  }
}
