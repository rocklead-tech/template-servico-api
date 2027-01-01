import { QueryFailedError } from 'typeorm';
import { VariaveisAmbienteService } from '@shared/business/service/variaveis-ambiente.service';
import { ProdutoRepository } from '@modules/produto/business/repository/produto.repository';
import { ProdutoService } from '@modules/produto/business/service/produto.service';
import { SituacaoProduto } from '@modules/produto/model/enums/situacao-produto';
import { Produto } from '@modules/produto/model/produto';
import { erro, erroComCodigo, mockDe } from '../../util/mock';
import { silenciarLogs } from '../../util/silenciar';
import { APLICATIVO_ID, ATUALIZADO_EM, CRIADO_EM, MAIOR_ID, OUTRO_APLICATIVO_ID, umProduto, umProdutoRequest } from './fabricas';

/** Erro do Postgres ao bater num índice único (código 23505), como o TypeORM o entrega. */
function violacaoDeIndice(constraint: string): QueryFailedError {
  return new QueryFailedError('INSERT INTO tb_produtos ...', [], Object.assign(new Error('duplicate key'), { code: '23505', constraint }));
}

/**
 * Monta o service com o repository e os parâmetros mockados. Por padrão: sem limite de produtos (0), nenhum código
 * em uso e o `salvar` devolve o que recebeu com id (como o TypeORM faz).
 */
function criar({ limite = 0 }: { limite?: number } = {}) {
  const repo = mockDe<ProdutoRepository>();
  repo.buscarPorCodigo.mockResolvedValue(null);
  repo.salvar.mockImplementation((p: Produto) =>
    Promise.resolve(Object.assign(p, { id: p.id ?? 10, criadoEm: CRIADO_EM, atualizadoEm: ATUALIZADO_EM })),
  );
  const variaveis = mockDe<VariaveisAmbienteService>();
  variaveis.inteiro.mockReturnValue(limite);
  const service = new ProdutoService(repo as unknown as ProdutoRepository, variaveis as unknown as VariaveisAmbienteService);
  return { service, repo, variaveis };
}

describe('ProdutoService', () => {
  beforeEach(() => silenciarLogs());

  describe('listar', () => {
    it('repassa o aplicativo, o filtro e a paginação ao repository e devolve a página como Response', async () => {
      const { service, repo } = criar();
      const filtro = { busca: 'can', situacao: SituacaoProduto.ATIVO, pagina: 2, limite: 5 };
      repo.listar.mockResolvedValue([[umProduto({ preco: 12.5 })], 6]);

      const pagina = await service.listar(APLICATIVO_ID, filtro);

      expect(repo.listar).toHaveBeenCalledWith(APLICATIVO_ID, filtro);
      expect(pagina).toEqual({
        produtos: [expect.objectContaining({ id: 7, codigo: 'CAN-001', preco: 12.5 })],
        total: 6,
        pagina: 2,
        limite: 5,
      });
    });

    it('sem produtos: lista vazia e total 0', async () => {
      const { service, repo } = criar();
      repo.listar.mockResolvedValue([[], 0]);

      await expect(service.listar(APLICATIVO_ID, { pagina: 1, limite: 10 })).resolves.toEqual({
        produtos: [],
        total: 0,
        pagina: 1,
        limite: 10,
      });
    });
  });

  describe('buscar', () => {
    it('devolve o produto do aplicativo como Response', async () => {
      const { service, repo } = criar();
      repo.buscarPorId.mockResolvedValue(umProduto());

      await expect(service.buscar(APLICATIVO_ID, 7)).resolves.toMatchObject({ id: 7, codigo: 'CAN-001', preco: 39.9 });
      expect(repo.buscarPorId).toHaveBeenCalledWith(APLICATIVO_ID, 7);
    });

    it('inexistente, excluído ou de outro aplicativo (o repository filtra e não acha): 404 PRODUTO_NAO_ENCONTRADO', async () => {
      const { service, repo } = criar();
      repo.buscarPorId.mockResolvedValue(null);

      await expect(service.buscar(OUTRO_APLICATIVO_ID, 7)).rejects.toMatchObject(erroComCodigo('PRODUTO_NAO_ENCONTRADO', 404));
      expect(repo.buscarPorId).toHaveBeenCalledWith(OUTRO_APLICATIVO_ID, 7);
    });

    it.each([[0], [-1], [1.5], [Number.NaN], [MAIOR_ID + 1]])(
      'id %p fora da faixa de inteiro do banco: 404 sem consultar o banco',
      async (id) => {
        const { service, repo } = criar();

        await expect(service.buscar(APLICATIVO_ID, id)).rejects.toMatchObject(erroComCodigo('PRODUTO_NAO_ENCONTRADO', 404));
        expect(repo.buscarPorId).not.toHaveBeenCalled();
      },
    );

    it('o maior id possível (2147483647) ainda é consultado', async () => {
      const { service, repo } = criar();
      repo.buscarPorId.mockResolvedValue(umProduto({ id: MAIOR_ID }));

      await expect(service.buscar(APLICATIVO_ID, MAIOR_ID)).resolves.toMatchObject({ id: MAIOR_ID });
    });
  });

  describe('criar', () => {
    it('grava o produto do aplicativo (código em maiúsculas, situação ATIVO) e devolve o Response', async () => {
      const { service, repo } = criar();

      const criado = await service.criar(APLICATIVO_ID, umProdutoRequest({ codigo: ' can-001 ', nome: ' Caneca ' }));

      expect(repo.salvar).toHaveBeenCalledWith(
        expect.objectContaining({ aplicativoId: APLICATIVO_ID, codigo: 'CAN-001', nome: 'Caneca', situacao: SituacaoProduto.ATIVO }),
      );
      expect(criado).toEqual({
        id: 10,
        codigo: 'CAN-001',
        nome: 'Caneca',
        descricao: null,
        preco: 39.9,
        situacao: SituacaoProduto.ATIVO,
        criadoEm: CRIADO_EM,
        atualizadoEm: ATUALIZADO_EM,
      });
    });

    describe('R1: código único no aplicativo', () => {
      it('procura o duplicado com o código normalizado (maiúsculas, sem espaços), no mesmo aplicativo', async () => {
        const { service, repo } = criar();

        await service.criar(APLICATIVO_ID, umProdutoRequest({ codigo: ' can-001 ' }));

        expect(repo.buscarPorCodigo).toHaveBeenCalledWith(APLICATIVO_ID, 'CAN-001');
      });

      it('código já usado por outro produto do aplicativo: 409 PRODUTO_CODIGO_EM_USO e nada é gravado', async () => {
        const { service, repo } = criar();
        repo.buscarPorCodigo.mockResolvedValue(umProduto({ id: 3 }));

        await expect(service.criar(APLICATIVO_ID, umProdutoRequest())).rejects.toMatchObject(erroComCodigo('PRODUTO_CODIGO_EM_USO', 409));
        expect(repo.salvar).not.toHaveBeenCalled();
      });

      it('corrida: duas gravações passam da conferência e o índice UQ_produtos_codigo barra a segunda com 409', async () => {
        const { service, repo } = criar();
        repo.salvar.mockRejectedValue(violacaoDeIndice('UQ_produtos_codigo'));

        await expect(service.criar(APLICATIVO_ID, umProdutoRequest())).rejects.toMatchObject(erroComCodigo('PRODUTO_CODIGO_EM_USO', 409));
      });

      it('outro erro do banco (outro índice, queda de conexão) sobe como veio, sem virar 409', async () => {
        const { service, repo } = criar();
        const outroIndice = violacaoDeIndice('PK_produtos');
        repo.salvar.mockRejectedValueOnce(outroIndice);
        await expect(service.criar(APLICATIVO_ID, umProdutoRequest())).rejects.toBe(outroIndice);

        const semConexao = new Error('Connection terminated');
        repo.salvar.mockRejectedValueOnce(semConexao);
        await expect(service.criar(APLICATIVO_ID, umProdutoRequest())).rejects.toBe(semConexao);
      });
    });

    describe('R5: limite de produtos por aplicativo (PRODUTO_LIMITE_POR_APLICATIVO)', () => {
      it('lê o parâmetro do aplicativo na hora de criar', async () => {
        const { service, variaveis } = criar();

        await service.criar(APLICATIVO_ID, umProdutoRequest());

        expect(variaveis.inteiro).toHaveBeenCalledWith('PRODUTO_LIMITE_POR_APLICATIVO', APLICATIVO_ID);
      });

      it('limite 0 = sem limite: nem conta os produtos', async () => {
        const { service, repo } = criar({ limite: 0 });

        await service.criar(APLICATIVO_ID, umProdutoRequest());

        expect(repo.contar).not.toHaveBeenCalled();
        expect(repo.salvar).toHaveBeenCalled();
      });

      it('abaixo do limite: cria', async () => {
        const { service, repo } = criar({ limite: 5 });
        repo.contar.mockResolvedValue(4);

        await expect(service.criar(APLICATIVO_ID, umProdutoRequest())).resolves.toMatchObject({ id: 10 });
        expect(repo.contar).toHaveBeenCalledWith(APLICATIVO_ID);
      });

      it.each([[5], [6]])('com %p produtos e limite 5: 422 PRODUTO_LIMITE_ATINGIDO e nada é gravado', async (existentes) => {
        const { service, repo } = criar({ limite: 5 });
        repo.contar.mockResolvedValue(existentes);

        await expect(service.criar(APLICATIVO_ID, umProdutoRequest())).rejects.toMatchObject(erroComCodigo('PRODUTO_LIMITE_ATINGIDO', 422));
        expect(repo.salvar).not.toHaveBeenCalled();
      });

      it('a mensagem diz qual é o limite', async () => {
        const { service, repo } = criar({ limite: 5 });
        repo.contar.mockResolvedValue(5);

        await expect(service.criar(APLICATIVO_ID, umProdutoRequest())).rejects.toMatchObject(erro('Limite de 5 produto(s) atingido.', 422));
      });
    });
  });

  describe('atualizar', () => {
    it('aplica os dados sobre o produto atual (mesmo id) e devolve o Response', async () => {
      const { service, repo } = criar();
      repo.buscarPorId.mockResolvedValue(umProduto({ id: 7 }));

      const alterado = await service.atualizar(APLICATIVO_ID, 7, umProdutoRequest({ nome: 'Caneca grande', preco: 49 }));

      expect(repo.salvar).toHaveBeenCalledWith(expect.objectContaining({ id: 7, nome: 'Caneca grande', preco: 49 }));
      expect(alterado).toMatchObject({ id: 7, nome: 'Caneca grande', preco: 49 });
    });

    it('inexistente ou de outro aplicativo: 404, sem conferir código nem gravar', async () => {
      const { service, repo } = criar();
      repo.buscarPorId.mockResolvedValue(null);

      await expect(service.atualizar(OUTRO_APLICATIVO_ID, 7, umProdutoRequest())).rejects.toMatchObject(
        erroComCodigo('PRODUTO_NAO_ENCONTRADO', 404),
      );
      expect(repo.buscarPorCodigo).not.toHaveBeenCalled();
      expect(repo.salvar).not.toHaveBeenCalled();
    });

    it('id fora da faixa: 404 sem consultar o banco', async () => {
      const { service, repo } = criar();

      await expect(service.atualizar(APLICATIVO_ID, MAIOR_ID + 1, umProdutoRequest())).rejects.toMatchObject(
        erroComCodigo('PRODUTO_NAO_ENCONTRADO', 404),
      );
      expect(repo.buscarPorId).not.toHaveBeenCalled();
    });

    it('R1: manter o próprio código não conta como duplicado', async () => {
      const { service, repo } = criar();
      repo.buscarPorId.mockResolvedValue(umProduto({ id: 7 }));
      repo.buscarPorCodigo.mockResolvedValue(umProduto({ id: 7 }));

      await expect(service.atualizar(APLICATIVO_ID, 7, umProdutoRequest({ codigo: 'can-001' }))).resolves.toMatchObject({ id: 7 });
      expect(repo.buscarPorCodigo).toHaveBeenCalledWith(APLICATIVO_ID, 'CAN-001');
    });

    it('R1: código de outro produto do aplicativo: 409 PRODUTO_CODIGO_EM_USO e nada é gravado', async () => {
      const { service, repo } = criar();
      repo.buscarPorId.mockResolvedValue(umProduto({ id: 7 }));
      repo.buscarPorCodigo.mockResolvedValue(umProduto({ id: 8, codigo: 'CAN-002' }));

      await expect(service.atualizar(APLICATIVO_ID, 7, umProdutoRequest({ codigo: 'CAN-002' }))).rejects.toMatchObject(
        erroComCodigo('PRODUTO_CODIGO_EM_USO', 409),
      );
      expect(repo.salvar).not.toHaveBeenCalled();
    });

    it('R1: corrida no índice UQ_produtos_codigo também vira 409 na alteração', async () => {
      const { service, repo } = criar();
      repo.buscarPorId.mockResolvedValue(umProduto({ id: 7 }));
      repo.salvar.mockRejectedValue(violacaoDeIndice('UQ_produtos_codigo'));

      await expect(service.atualizar(APLICATIVO_ID, 7, umProdutoRequest())).rejects.toMatchObject(
        erroComCodigo('PRODUTO_CODIGO_EM_USO', 409),
      );
    });

    it('não confere o limite de produtos (não é um produto novo)', async () => {
      const { service, repo, variaveis } = criar({ limite: 1 });
      repo.buscarPorId.mockResolvedValue(umProduto());

      await service.atualizar(APLICATIVO_ID, 7, umProdutoRequest());

      expect(variaveis.inteiro).not.toHaveBeenCalled();
      expect(repo.contar).not.toHaveBeenCalled();
    });
  });

  describe('alterarSituacao', () => {
    it.each([
      [SituacaoProduto.ATIVO, SituacaoProduto.INATIVO],
      [SituacaoProduto.INATIVO, SituacaoProduto.ATIVO],
    ])('de %s para %s: grava a nova situação e devolve o Response', async (de, para) => {
      const { service, repo } = criar();
      repo.buscarPorId.mockResolvedValue(umProduto({ situacao: de }));

      await expect(service.alterarSituacao(APLICATIVO_ID, 7, para)).resolves.toMatchObject({ id: 7, situacao: para });
      expect(repo.salvar).toHaveBeenCalledWith(expect.objectContaining({ id: 7, situacao: para }));
    });

    it('inexistente ou de outro aplicativo: 404 e nada é gravado', async () => {
      const { service, repo } = criar();
      repo.buscarPorId.mockResolvedValue(null);

      await expect(service.alterarSituacao(APLICATIVO_ID, 7, SituacaoProduto.INATIVO)).rejects.toMatchObject(
        erroComCodigo('PRODUTO_NAO_ENCONTRADO', 404),
      );
      expect(repo.salvar).not.toHaveBeenCalled();
    });
  });

  describe('excluir (R3: exclusão lógica)', () => {
    it('pede a exclusão lógica ao repository, no aplicativo do produto', async () => {
      const { service, repo } = criar();
      repo.buscarPorId.mockResolvedValue(umProduto());

      await expect(service.excluir(APLICATIVO_ID, 7)).resolves.toBeUndefined();
      expect(repo.excluir).toHaveBeenCalledWith(APLICATIVO_ID, 7);
      expect(repo.salvar).not.toHaveBeenCalled();
    });

    it('inexistente, já excluído ou de outro aplicativo: 404 e nada é excluído', async () => {
      const { service, repo } = criar();
      repo.buscarPorId.mockResolvedValue(null);

      await expect(service.excluir(APLICATIVO_ID, 7)).rejects.toMatchObject(erroComCodigo('PRODUTO_NAO_ENCONTRADO', 404));
      expect(repo.excluir).not.toHaveBeenCalled();
    });

    it('id fora da faixa: 404 sem consultar o banco', async () => {
      const { service, repo } = criar();

      await expect(service.excluir(APLICATIVO_ID, -5)).rejects.toMatchObject(erroComCodigo('PRODUTO_NAO_ENCONTRADO', 404));
      expect(repo.buscarPorId).not.toHaveBeenCalled();
      expect(repo.excluir).not.toHaveBeenCalled();
    });
  });

  describe('buscarDto (para a Facade)', () => {
    it('devolve o DTO do produto do aplicativo', async () => {
      const { service, repo } = criar();
      repo.buscarPorId.mockResolvedValue(umProduto());

      await expect(service.buscarDto(APLICATIVO_ID, 7)).resolves.toEqual({
        id: 7,
        codigo: 'CAN-001',
        nome: 'Caneca',
        preco: 39.9,
        situacao: SituacaoProduto.ATIVO,
      });
      expect(repo.buscarPorId).toHaveBeenCalledWith(APLICATIVO_ID, 7);
    });

    it('não achou (inexistente, excluído ou de outro aplicativo): null, sem erro', async () => {
      const { service, repo } = criar();
      repo.buscarPorId.mockResolvedValue(null);

      await expect(service.buscarDto(OUTRO_APLICATIVO_ID, 7)).resolves.toBeNull();
    });

    it('id fora da faixa: null sem consultar o banco', async () => {
      const { service, repo } = criar();

      await expect(service.buscarDto(APLICATIVO_ID, 0)).resolves.toBeNull();
      expect(repo.buscarPorId).not.toHaveBeenCalled();
    });
  });

  describe('buscarVariosDto (para a Facade)', () => {
    it('consulta uma vez só os ids válidos, sem repetição, e devolve os DTOs', async () => {
      const { service, repo } = criar();
      repo.buscarPorIds.mockResolvedValue([umProduto({ id: 3 }), umProduto({ id: 5, codigo: 'CAN-005' })]);

      const dtos = await service.buscarVariosDto(APLICATIVO_ID, [3, 5, 3, 0, -1, 1.5, MAIOR_ID + 1]);

      expect(repo.buscarPorIds).toHaveBeenCalledTimes(1);
      expect(repo.buscarPorIds).toHaveBeenCalledWith(APLICATIVO_ID, [3, 5]);
      expect(dtos.map((d) => d.id)).toEqual([3, 5]);
    });

    it.each([
      ['lista vazia', []],
      ['só ids inválidos', [0, -2, MAIOR_ID + 1]],
    ])('%s: lista vazia sem consultar o banco', async (_caso, ids) => {
      const { service, repo } = criar();

      await expect(service.buscarVariosDto(APLICATIVO_ID, ids)).resolves.toEqual([]);
      expect(repo.buscarPorIds).not.toHaveBeenCalled();
    });
  });
});
