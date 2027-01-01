import { AlterarSituacaoProdutoRequest } from '@modules/produto/controller/request/alterar-situacao-produto.request';
import { validarRequest } from '../../util/validacao';

describe('AlterarSituacaoProdutoRequest (corpo do PATCH /api/produtos/:id/situacao)', () => {
  it.each([['ATIVO'], ['INATIVO']])('situação %p é aceita', async (situacao) => {
    await expect(validarRequest(AlterarSituacaoProdutoRequest, { situacao })).resolves.toMatchObject({ campos: [] });
  });

  it.each([
    ['fora da lista', 'EXCLUIDO'],
    ['em minúsculas', 'inativo'],
    ['vazia', ''],
    ['ausente', undefined],
  ])('situação %s é recusada (obrigatória)', async (_caso, situacao) => {
    await expect(validarRequest(AlterarSituacaoProdutoRequest, { situacao })).resolves.toMatchObject({ campos: ['situacao'] });
  });
});
