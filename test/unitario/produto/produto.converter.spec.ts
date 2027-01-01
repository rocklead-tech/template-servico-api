import { normalizarCodigo, paraProduto, paraProdutoDto, paraProdutoResponse } from '@modules/produto/business/converter/produto.converter';
import { SituacaoProduto } from '@modules/produto/model/enums/situacao-produto';
import { Produto } from '@modules/produto/model/produto';
import { APLICATIVO_ID, ATUALIZADO_EM, CRIADO_EM, umProduto, umProdutoRequest } from './fabricas';

describe('produto.converter', () => {
  describe('normalizarCodigo', () => {
    it('tira os espaços das pontas e passa para maiúsculas (formato gravado e buscado)', () => {
      expect(normalizarCodigo('  can-001.a_b ')).toBe('CAN-001.A_B');
    });
  });

  describe('paraProduto: criação (sem produto atual)', () => {
    it('monta um produto novo do aplicativo com os textos aparados e o código em maiúsculas', () => {
      const produto = paraProduto(
        APLICATIVO_ID,
        umProdutoRequest({ codigo: ' can-001 ', nome: '  Caneca  ', descricao: '  De porcelana  ', preco: 39.9 }),
      );

      expect(produto).toBeInstanceOf(Produto);
      expect(produto).toMatchObject({
        aplicativoId: APLICATIVO_ID,
        codigo: 'CAN-001',
        nome: 'Caneca',
        descricao: 'De porcelana',
        preco: 39.9,
      });
    });

    it.each([
      ['vazia', ''],
      ['só com espaços', '   '],
      ['nula', null],
      ['ausente', undefined],
    ])('descrição %s vira null', (_caso, descricao) => {
      expect(paraProduto(APLICATIVO_ID, umProdutoRequest({ descricao })).descricao).toBeNull();
    });

    it('sem situação no corpo: nasce ATIVO', () => {
      expect(paraProduto(APLICATIVO_ID, umProdutoRequest({ situacao: undefined })).situacao).toBe(SituacaoProduto.ATIVO);
    });

    it('com situação no corpo: usa a informada', () => {
      expect(paraProduto(APLICATIVO_ID, umProdutoRequest({ situacao: SituacaoProduto.INATIVO })).situacao).toBe(SituacaoProduto.INATIVO);
    });
  });

  describe('paraProduto: alteração (PUT, sobre o produto atual)', () => {
    it('altera o próprio objeto atual, mantendo id e datas', () => {
      const atual = umProduto({ id: 7 });

      const produto = paraProduto(APLICATIVO_ID, umProdutoRequest({ nome: 'Caneca grande', preco: 49 }), atual);

      expect(produto).toBe(atual);
      expect(produto).toMatchObject({ id: 7, nome: 'Caneca grande', preco: 49, criadoEm: CRIADO_EM });
    });

    it('sem situação no corpo: mantém a situação atual (um INATIVO não volta a ATIVO sozinho)', () => {
      const atual = umProduto({ situacao: SituacaoProduto.INATIVO });

      expect(paraProduto(APLICATIVO_ID, umProdutoRequest({ situacao: undefined }), atual).situacao).toBe(SituacaoProduto.INATIVO);
    });

    it('com situação no corpo: troca pela informada', () => {
      const atual = umProduto({ situacao: SituacaoProduto.INATIVO });

      expect(paraProduto(APLICATIVO_ID, umProdutoRequest({ situacao: SituacaoProduto.ATIVO }), atual).situacao).toBe(SituacaoProduto.ATIVO);
    });

    it('descrição apagada no PUT vira null', () => {
      const atual = umProduto({ descricao: 'Antiga' });

      expect(paraProduto(APLICATIVO_ID, umProdutoRequest({ descricao: '' }), atual).descricao).toBeNull();
    });
  });

  describe('paraProdutoResponse', () => {
    it('devolve os campos do contrato, com o preço como número', () => {
      const response = paraProdutoResponse(umProduto({ descricao: 'De porcelana', preco: 39.9 }));

      expect(response).toEqual({
        id: 7,
        codigo: 'CAN-001',
        nome: 'Caneca',
        descricao: 'De porcelana',
        preco: 39.9,
        situacao: SituacaoProduto.ATIVO,
        criadoEm: CRIADO_EM,
        atualizadoEm: ATUALIZADO_EM,
      });
      expect(typeof response.preco).toBe('number');
    });

    it('não expõe o aplicativo nem a data de exclusão', () => {
      const response = paraProdutoResponse(umProduto());

      expect(response).not.toHaveProperty('aplicativoId');
      expect(response).not.toHaveProperty('excluidoEm');
    });

    it('descrição ausente na entidade sai como null (nunca undefined no JSON)', () => {
      const semDescricao = Object.assign(umProduto(), { descricao: undefined });

      expect(paraProdutoResponse(semDescricao).descricao).toBeNull();
    });
  });

  describe('paraProdutoDto', () => {
    it('devolve só o que os outros módulos enxergam: id, código, nome, preço e situação', () => {
      expect(paraProdutoDto(umProduto({ descricao: 'De porcelana' }))).toEqual({
        id: 7,
        codigo: 'CAN-001',
        nome: 'Caneca',
        preco: 39.9,
        situacao: SituacaoProduto.ATIVO,
      });
    });
  });
});
