import { In, QueryFailedError, Repository, SelectQueryBuilder } from 'typeorm';
import { ProdutoRepository, violouCodigoUnico } from '@modules/produto/business/repository/produto.repository';
import { SituacaoProduto } from '@modules/produto/model/enums/situacao-produto';
import { Produto } from '@modules/produto/model/produto';
import { mockDe } from '../../util/mock';
import { APLICATIVO_ID, umProduto } from './fabricas';

/** Erro do Postgres como o TypeORM o entrega (`driverError` com o código e a constraint). */
const erroDoBanco = (driverError: Record<string, unknown>) =>
  new QueryFailedError('INSERT ...', [], Object.assign(new Error('x'), driverError));

describe('violouCodigoUnico', () => {
  it('violação (23505) do índice UQ_produtos_codigo: é a corrida do código duplicado', () => {
    expect(violouCodigoUnico(erroDoBanco({ code: '23505', constraint: 'UQ_produtos_codigo' }))).toBe(true);
  });

  it.each([
    ['violação de outro índice único', erroDoBanco({ code: '23505', constraint: 'PK_produtos' })],
    ['outro erro do banco na mesma constraint', erroDoBanco({ code: '23514', constraint: 'UQ_produtos_codigo' })],
    ['erro que não é do banco', new Error('23505 UQ_produtos_codigo')],
    ['valor que nem é erro', null],
  ])('%s: não', (_caso, erro) => {
    expect(violouCodigoUnico(erro)).toBe(false);
  });
});

/**
 * Consulta da listagem com o QueryBuilder mockado: cada método devolve o próprio builder (encadeável) e o
 * `getManyAndCount` devolve a página. Confere os filtros que chegam ao SQL, em especial o do aplicativo (R2).
 */
function criar() {
  const consulta = mockDe<SelectQueryBuilder<Produto>>();
  for (const metodo of ['where', 'andWhere', 'orderBy', 'addOrderBy', 'skip', 'take'] as const) consulta[metodo].mockReturnValue(consulta);
  consulta.getManyAndCount.mockResolvedValue([[umProduto()], 1]);
  const orm = mockDe<Repository<Produto>>();
  orm.createQueryBuilder.mockReturnValue(consulta);
  return { repository: new ProdutoRepository(orm), orm, consulta };
}

describe('ProdutoRepository', () => {
  describe('listar', () => {
    it('R2: sempre filtra o aplicativo; ordena por nome e id; pula as páginas anteriores', async () => {
      const { repository, consulta } = criar();

      await expect(repository.listar(APLICATIVO_ID, { pagina: 3, limite: 10 })).resolves.toEqual([[umProduto()], 1]);

      expect(consulta.where).toHaveBeenCalledWith('p.aplicativoId = :aplicativoId', { aplicativoId: APLICATIVO_ID });
      expect(consulta.andWhere).not.toHaveBeenCalled();
      expect(consulta.orderBy).toHaveBeenCalledWith('p.nome', 'ASC');
      expect(consulta.addOrderBy).toHaveBeenCalledWith('p.id', 'ASC');
      expect(consulta.skip).toHaveBeenCalledWith(20);
      expect(consulta.take).toHaveBeenCalledWith(10);
    });

    it('filtro de situação', async () => {
      const { repository, consulta } = criar();

      await repository.listar(APLICATIVO_ID, { situacao: SituacaoProduto.INATIVO, pagina: 1, limite: 10 });

      expect(consulta.andWhere).toHaveBeenCalledWith('p.situacao = :situacao', { situacao: SituacaoProduto.INATIVO });
    });

    it('busca no nome ou no código, sem diferenciar maiúsculas, com os curingas do ILIKE escapados', async () => {
      const { repository, consulta } = criar();

      await repository.listar(APLICATIVO_ID, { busca: '50%_off', pagina: 1, limite: 10 });

      expect(consulta.andWhere).toHaveBeenCalledWith('(p.nome ILIKE :busca OR p.codigo ILIKE :busca)', { busca: '%50\\%\\_off%' });
    });
  });

  it('R2: buscarPorId, buscarPorCodigo e contar filtram o aplicativo', async () => {
    const { repository, orm } = criar();

    await repository.buscarPorId(APLICATIVO_ID, 7);
    await repository.buscarPorCodigo(APLICATIVO_ID, 'CAN-001');
    await repository.contar(APLICATIVO_ID);

    expect(orm.findOne).toHaveBeenCalledWith({ where: { id: 7, aplicativoId: APLICATIVO_ID } });
    expect(orm.findOne).toHaveBeenCalledWith({ where: { codigo: 'CAN-001', aplicativoId: APLICATIVO_ID } });
    expect(orm.count).toHaveBeenCalledWith({ where: { aplicativoId: APLICATIVO_ID } });
  });

  it('buscarPorIds: os ids do aplicativo, por nome e id', async () => {
    const { repository, orm } = criar();

    await repository.buscarPorIds(APLICATIVO_ID, [3, 5]);

    expect(orm.find).toHaveBeenCalledWith({ where: { id: In([3, 5]), aplicativoId: APLICATIVO_ID }, order: { nome: 'ASC', id: 'ASC' } });
  });

  it('salvar repassa ao TypeORM e devolve o gravado', async () => {
    const { repository, orm } = criar();
    const produto = umProduto();
    orm.save.mockResolvedValue(produto);

    await expect(repository.salvar(produto)).resolves.toBe(produto);
  });

  it('R3: excluir é a exclusão lógica (softDelete), só no aplicativo do produto', async () => {
    const { repository, orm } = criar();

    await repository.excluir(APLICATIVO_ID, 7);

    expect(orm.softDelete).toHaveBeenCalledWith({ id: 7, aplicativoId: APLICATIVO_ID });
    expect(orm.delete).not.toHaveBeenCalled();
  });
});
