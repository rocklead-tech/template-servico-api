import { Aplicativo } from '@shared/model/aplicativo';
import { ProdutoService } from '@modules/produto/business/service/produto.service';
import { ProdutoController } from '@modules/produto/controller/produto.controller';
import { ListarProdutosRequest } from '@modules/produto/controller/request/listar-produtos.request';
import { ProdutoResponse } from '@modules/produto/controller/response/produto.response';
import { SituacaoProduto } from '@modules/produto/model/enums/situacao-produto';
import { ProdutoNaoEncontradoException } from '@modules/produto/exception/produto-nao-encontrado.exception';
import { erroComCodigo, mockDe } from '../../util/mock';
import { APLICATIVO_ID, ATUALIZADO_EM, CRIADO_EM, umProdutoRequest } from './fabricas';

/** O aplicativo que o `ChaveIntegracaoGuard` identificou pela X-Api-Key (o controller só usa o id). */
const APP = { id: APLICATIVO_ID } as Aplicativo;

const RESPONSE: ProdutoResponse = {
  id: 7,
  codigo: 'CAN-001',
  nome: 'Caneca',
  descricao: null,
  preco: 39.9,
  situacao: SituacaoProduto.ATIVO,
  criadoEm: CRIADO_EM,
  atualizadoEm: ATUALIZADO_EM,
};

function criar() {
  const service = mockDe<ProdutoService>();
  return { controller: new ProdutoController(service as unknown as ProdutoService), service };
}

/** O controller não tem regra: chama o service com o aplicativo da chave e envelopa em `Retorno<T>` com a mensagem. */
describe('ProdutoController (/api/produtos)', () => {
  it('GET /: lista paginada no envelope, com o total de páginas', async () => {
    const { controller, service } = criar();
    const filtro = Object.assign(new ListarProdutosRequest(), { busca: 'can', pagina: 2, limite: 10 });
    service.listar.mockResolvedValue({ produtos: [RESPONSE], total: 21, pagina: 2, limite: 10 });

    await expect(controller.listar(APP, filtro)).resolves.toEqual({
      dados: [RESPONSE],
      paginacao: { pagina: 2, limite: 10, total: 21, totalPaginas: 3 },
      mensagem: '',
    });
    expect(service.listar).toHaveBeenCalledWith(APLICATIVO_ID, filtro);
  });

  it('GET /:id: o produto numa lista de um item, sem mensagem', async () => {
    const { controller, service } = criar();
    service.buscar.mockResolvedValue(RESPONSE);

    await expect(controller.buscar(APP, 7)).resolves.toEqual({ dados: [RESPONSE], paginacao: {}, mensagem: '' });
    expect(service.buscar).toHaveBeenCalledWith(APLICATIVO_ID, 7);
  });

  it('GET /:id: o erro do service (404) sobe para o filtro global como veio', async () => {
    const { controller, service } = criar();
    service.buscar.mockRejectedValue(new ProdutoNaoEncontradoException());

    await expect(controller.buscar(APP, 7)).rejects.toMatchObject(erroComCodigo('PRODUTO_NAO_ENCONTRADO', 404));
  });

  it('POST /: "Produto cadastrado."', async () => {
    const { controller, service } = criar();
    const dados = umProdutoRequest();
    service.criar.mockResolvedValue(RESPONSE);

    await expect(controller.criar(APP, dados)).resolves.toEqual({ dados: [RESPONSE], paginacao: {}, mensagem: 'Produto cadastrado.' });
    expect(service.criar).toHaveBeenCalledWith(APLICATIVO_ID, dados);
  });

  it('PUT /:id: "Produto atualizado."', async () => {
    const { controller, service } = criar();
    const dados = umProdutoRequest({ nome: 'Caneca grande' });
    service.atualizar.mockResolvedValue(RESPONSE);

    await expect(controller.atualizar(APP, 7, dados)).resolves.toMatchObject({ dados: [RESPONSE], mensagem: 'Produto atualizado.' });
    expect(service.atualizar).toHaveBeenCalledWith(APLICATIVO_ID, 7, dados);
  });

  it.each([
    [SituacaoProduto.ATIVO, 'Produto ativado.'],
    [SituacaoProduto.INATIVO, 'Produto inativado.'],
  ])('PATCH /:id/situacao para %s: "%s"', async (situacao, mensagem) => {
    const { controller, service } = criar();
    service.alterarSituacao.mockResolvedValue({ ...RESPONSE, situacao });

    await expect(controller.alterarSituacao(APP, 7, { situacao })).resolves.toMatchObject({ dados: [{ situacao }], mensagem });
    expect(service.alterarSituacao).toHaveBeenCalledWith(APLICATIVO_ID, 7, situacao);
  });

  it('DELETE /:id: sem dados e "Produto excluído."', async () => {
    const { controller, service } = criar();
    service.excluir.mockResolvedValue(undefined);

    await expect(controller.excluir(APP, 7)).resolves.toEqual({ dados: [], paginacao: {}, mensagem: 'Produto excluído.' });
    expect(service.excluir).toHaveBeenCalledWith(APLICATIVO_ID, 7);
  });
});
