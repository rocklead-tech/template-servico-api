import { AplicativoService } from '@shared/business/service/aplicativo.service';
import { AplicativoRepository } from '@shared/business/repository/aplicativo.repository';
import { Aplicativo } from '@shared/model/aplicativo';
import { hashChave } from '@shared/utils/chave-integracao';
import { erro, mockDe } from '../../util/mock';
import { silenciarLogs } from '../../util/silenciar';

const UUID = '7d3f1c52-9a4e-4b86-8f0d-2c61e5a7b930';
/** Projeto sem chave no ambiente (chave gerada no painel). */
const OUTRO = '11111111-2222-4333-8444-555555555555';
const app = (a: Partial<Aplicativo> = {}) => ({ id: 1, uuid: UUID, nome: 'Template', chaveHash: null, chavePrefixo: null, chaveGeradaEm: null, ...a }) as Aplicativo;

function criar(ambiente: Record<string, unknown> = {}) {
  const repo = mockDe<AplicativoRepository>();
  repo.salvar.mockImplementation(async (d: Partial<Aplicativo>) => ({ id: 1, ...d }));
  const variaveis = { get: jest.fn((c: string) => ambiente[c] ?? null) };
  return { service: new AplicativoService(repo as unknown as AplicativoRepository, variaveis as never), repo };
}

describe('AplicativoService', () => {
  let logs: ReturnType<typeof silenciarLogs>;
  beforeEach(() => (logs = silenciarLogs()));

  describe('chaves no ambiente (CHAVE_APLICATIVO_*)', () => {
    it('grava o hash e o prefixo da chave do aplicativo (o mesmo valor do projeto que chama)', async () => {
      const { service, repo } = criar({ CHAVE_APLICATIVO_TEMPLATE: ' tpl_chave_de_teste ' });
      repo.buscarPorUuid.mockResolvedValue(app());
      await service.onModuleInit();
      expect(repo.salvar).toHaveBeenCalledWith(expect.objectContaining({ chaveHash: hashChave('tpl_chave_de_teste'), chavePrefixo: 'tpl_chav', chaveGeradaEm: expect.any(Date) }));
    });

    it('não regrava se já é a mesma chave', async () => {
      const { service, repo } = criar({ CHAVE_APLICATIVO_TEMPLATE: 'tpl_chave_de_teste' });
      repo.buscarPorUuid.mockResolvedValue(app({ chaveHash: hashChave('tpl_chave_de_teste') }));
      await service.onModuleInit();
      expect(repo.salvar).not.toHaveBeenCalled();
    });

    it('aplicativo que ainda não existe é criado com a chave', async () => {
      const { service, repo } = criar({ CHAVE_APLICATIVO_TEMPLATE: 'tpl_chave_de_teste' });
      repo.buscarPorUuid.mockResolvedValue(null);
      await service.onModuleInit();
      expect(repo.salvar).toHaveBeenNthCalledWith(1, { uuid: UUID, nome: 'Template' });
      expect(repo.salvar).toHaveBeenLastCalledWith(expect.objectContaining({ uuid: UUID, chaveHash: hashChave('tpl_chave_de_teste') }));
    });

    it('variável vazia ou curta: o aplicativo fica sem acesso (aviso no log, nada gravado)', async () => {
      const { service, repo } = criar({ CHAVE_APLICATIVO_TEMPLATE: 'curta' });
      await service.onModuleInit();
      expect(repo.salvar).not.toHaveBeenCalled();
      expect(logs.warn).toHaveBeenCalledWith(expect.stringContaining('CHAVE_APLICATIVO_TEMPLATE vazia ou curta'));
    });

    it('a chave que vem do ambiente não é trocada pelo painel (409); a dos outros projetos é', async () => {
      const { service, repo } = criar();
      expect(service.chaveNoAmbiente(app())).toBe('CHAVE_APLICATIVO_TEMPLATE');
      expect(service.chaveNoAmbiente(app({ uuid: OUTRO }))).toBeNull();
      repo.buscarPorId.mockResolvedValue(app());
      await expect(service.gerarChave(1)).rejects.toMatchObject(erro('vem do ambiente (CHAVE_APLICATIVO_TEMPLATE)', 409));
      expect(repo.salvar).not.toHaveBeenCalled();
    });
  });

  describe('autenticar', () => {
    it('sem chave ou chave errada: 401', async () => {
      const { service, repo } = criar();
      await expect(service.autenticar('  ')).rejects.toMatchObject(erro('ausente', 401));
      await expect(service.autenticar(undefined)).rejects.toMatchObject(erro('ausente', 401));
      repo.buscarPorChaveHash.mockResolvedValue(null);
      await expect(service.autenticar('tpl_errada')).rejects.toMatchObject(erro('inválida', 401));
    });

    it('chave certa: o aplicativo, com cache (não vai ao banco de novo)', async () => {
      const { service, repo } = criar();
      repo.buscarPorChaveHash.mockResolvedValue(app());
      await expect(service.autenticar(' tpl_ok ')).resolves.toMatchObject({ id: 1 });
      await service.autenticar('tpl_ok');
      expect(repo.buscarPorChaveHash).toHaveBeenCalledTimes(1);
      expect(repo.buscarPorChaveHash).toHaveBeenCalledWith(hashChave('tpl_ok'));
    });

    it('cache cheio é esvaziado', async () => {
      const { service, repo } = criar();
      repo.buscarPorChaveHash.mockResolvedValue(app());
      for (let i = 0; i < 1002; i++) await service.autenticar(`tpl_${i}`);
      expect(repo.buscarPorChaveHash).toHaveBeenCalledTimes(1002);
    });
  });

  describe('cadastro', () => {
    it('listar repassa; buscar dá 404 se não existe', async () => {
      const { service, repo } = criar();
      repo.listar.mockResolvedValue([app()]);
      await expect(service.listar()).resolves.toHaveLength(1);
      repo.buscarPorId.mockResolvedValue(null);
      await expect(service.buscar(9)).rejects.toMatchObject({ status: 404 });
    });

    it('criar: nome de 2 a 120 letras, UUID válido e único; UUID gerado se vazio', async () => {
      const { service, repo } = criar();
      await expect(service.criar({ nome: ' a ' })).rejects.toMatchObject(erro('nome do aplicativo', 422));
      await expect(service.criar({ nome: undefined as never })).rejects.toMatchObject(erro('nome do aplicativo', 422));
      await expect(service.criar({ nome: 'x'.repeat(121) })).rejects.toMatchObject(erro('nome do aplicativo', 422));
      await expect(service.criar({ nome: 'Outro', uuid: 'nao-e-uuid' })).rejects.toMatchObject(erro('UUID inválido', 422));
      repo.buscarPorUuid.mockResolvedValueOnce(app());
      await expect(service.criar({ nome: 'Outro', uuid: UUID.toUpperCase() })).rejects.toMatchObject({ status: 409 });
      repo.buscarPorUuid.mockResolvedValue(null);
      await expect(service.criar({ nome: ' Outro ', uuid: ` ${UUID} ` })).resolves.toMatchObject({ nome: 'Outro', uuid: UUID });
      const gerado = await service.criar({ nome: 'Terceiro', uuid: null });
      expect(gerado.uuid).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('gerarChave (projeto sem chave no ambiente): devolve a chave uma vez, grava só o hash e invalida o cache', async () => {
      const { service, repo } = criar();
      repo.buscarPorId.mockResolvedValue(app({ uuid: OUTRO, nome: 'Outro projeto' }));
      const { chave, aplicativo } = await service.gerarChave(1);
      expect(chave).toMatch(/^tpl_/);
      expect(aplicativo).toMatchObject({ chaveHash: hashChave(chave), chavePrefixo: chave.slice(0, 8) });
      expect(JSON.stringify(repo.salvar.mock.calls)).not.toContain(chave);
    });
  });
});
