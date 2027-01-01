import type { FastifyReply } from 'fastify';
import { AplicativoService } from '@shared/business/service/aplicativo.service';
import { Aplicativo } from '@shared/model/aplicativo';
import { ProdutoService } from '@modules/produto/business/service/produto.service';
import { PainelProdutosController } from '@modules/produto/controller/paginas/painel-produtos.controller';
import { SituacaoProduto } from '@modules/produto/model/enums/situacao-produto';
import { mockDe } from '../../util/mock';

const APLICATIVOS = [{ id: 3, nome: 'Template' } as Aplicativo, { id: 4, nome: 'Outro' } as Aplicativo];

/**
 * Monta o painel com os aplicativos cadastrados e o total de produtos que o service devolve. O `reply.view` é
 * mockado: o teste olha o que vai para a view `produto/lista`.
 */
function criar({ aplicativos = APLICATIVOS, total = 0 }: { aplicativos?: Aplicativo[]; total?: number } = {}) {
  const produtos = mockDe<ProdutoService>();
  produtos.listar.mockImplementation((_app: number, f: { pagina: number; limite: number }) =>
    Promise.resolve({ produtos: [], total, pagina: f.pagina, limite: f.limite }),
  );
  const aplicativosService = mockDe<AplicativoService>();
  aplicativosService.listar.mockResolvedValue(aplicativos);
  const reply = { view: jest.fn((_view: string, dados: Record<string, unknown>) => dados) };
  const controller = new PainelProdutosController(
    produtos as unknown as ProdutoService,
    aplicativosService as unknown as AplicativoService,
  );

  /** Abre a página com esta query e devolve o que foi para a view. */
  const abrir = async (query: Record<string, string> = {}) => {
    await controller.listar(query, reply as unknown as FastifyReply);
    expect(reply.view).toHaveBeenCalledWith('produto/lista', expect.any(Object));
    return reply.view.mock.calls[0][1];
  };
  return { abrir, produtos };
}

describe('PainelProdutosController (/paginas/produtos, só leitura)', () => {
  it('sem aplicativo na query: mostra o primeiro aplicativo, página 1, 20 por página, sem filtros', async () => {
    const { abrir, produtos } = criar();

    const tela = await abrir();

    expect(produtos.listar).toHaveBeenCalledWith(3, { busca: '', situacao: undefined, pagina: 1, limite: 20 });
    expect(tela).toMatchObject({
      aplicativos: APLICATIVOS,
      aplicativoId: 3,
      busca: '',
      situacao: '',
      situacoes: [SituacaoProduto.ATIVO, SituacaoProduto.INATIVO],
      pagina: 1,
      anterior: null,
      proxima: null,
    });
  });

  it('nenhum aplicativo cadastrado: lista vazia, sem consultar os produtos', async () => {
    const { abrir, produtos } = criar({ aplicativos: [] });

    const tela = await abrir();

    expect(produtos.listar).not.toHaveBeenCalled();
    expect(tela).toMatchObject({ aplicativoId: null, produtos: [], total: 0, anterior: null, proxima: null });
  });

  it('com filtros: aplicativo escolhido, busca aparada, situação e página da query', async () => {
    const { abrir, produtos } = criar({ total: 45 });

    const tela = await abrir({ aplicativo: '4', busca: '  caneca  ', situacao: 'INATIVO', pagina: '2' });

    expect(produtos.listar).toHaveBeenCalledWith(4, { busca: 'caneca', situacao: SituacaoProduto.INATIVO, pagina: 2, limite: 20 });
    expect(tela).toMatchObject({ aplicativoId: 4, busca: 'caneca', situacao: 'INATIVO', total: 45, pagina: 2 });
  });

  it('links de página anterior e próxima mantêm o filtro', async () => {
    const { abrir } = criar({ total: 45 });

    const tela = await abrir({ aplicativo: '4', busca: 'caneca', situacao: 'INATIVO', pagina: '2' });

    expect(tela.anterior).toBe('aplicativo=4&busca=caneca&situacao=INATIVO&pagina=1');
    expect(tela.proxima).toBe('aplicativo=4&busca=caneca&situacao=INATIVO&pagina=3');
  });

  it('na última página não há link de próxima (3 × 20 cobre os 45)', async () => {
    const { abrir } = criar({ total: 45 });

    const tela = await abrir({ aplicativo: '4', pagina: '3' });

    expect(tela.proxima).toBeNull();
    expect(tela.anterior).toBe('aplicativo=4&busca=&situacao=&pagina=2');
  });

  it('página exatamente cheia: 2 × 20 = 40 de 40, sem próxima', async () => {
    const { abrir } = criar({ total: 40 });

    await expect(abrir({ pagina: '2' })).resolves.toMatchObject({ proxima: null });
  });

  it('query inválida é ignorada: aplicativo e página que não são números, situação fora da lista', async () => {
    const { abrir, produtos } = criar();

    const tela = await abrir({ aplicativo: 'abc', situacao: 'EXCLUIDO', pagina: '-2' });

    expect(produtos.listar).toHaveBeenCalledWith(3, { busca: '', situacao: undefined, pagina: 1, limite: 20 });
    expect(tela).toMatchObject({ aplicativoId: 3, situacao: '', pagina: 1 });
  });

  it('busca com mais de 120 caracteres é cortada em 120 (o mesmo limite da API)', async () => {
    const { abrir, produtos } = criar();

    await abrir({ busca: 'a'.repeat(150) });

    expect(produtos.listar).toHaveBeenCalledWith(3, expect.objectContaining({ busca: 'a'.repeat(120) }));
  });
});
