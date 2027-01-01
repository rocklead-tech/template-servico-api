import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AplicativoRepository } from '../repository/aplicativo.repository';
import { VariaveisAmbienteService } from './variaveis-ambiente.service';
import { Aplicativo } from '../../model/aplicativo';
import { ConflitoException } from '../../exception/conflito.exception';
import { NaoAutorizadoException } from '../../exception/nao-autorizado.exception';
import { NaoEncontradoException } from '../../exception/nao-encontrado.exception';
import { NegocioException } from '../../exception/negocio.exception';
import { gerarChave, hashChave, prefixoChave } from '../../utils/chave-integracao';
import { APLICATIVOS_DO_AMBIENTE, variavelDaChave } from '../../utils/aplicativos-do-ambiente';
import { podeUsarBanco } from '../../database/estado-banco';

const CACHE_MS = 60_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Aplicativos (projetos clientes) e as chaves de integração deles. O aplicativo de cada requisição vem SEMPRE da
 * chave (X-Api-Key), nunca do corpo: é o "tenant" do serviço.
 */
@Injectable()
export class AplicativoService implements OnModuleInit {
  private readonly logger = new Logger(`shared/${AplicativoService.name}`);
  private readonly cache = new Map<string, { aplicativo: Aplicativo; ate: number }>();

  constructor(
    private readonly repo: AplicativoRepository,
    private readonly variaveis: VariaveisAmbienteService,
  ) {}

  /**
   * Chaves dos projetos do ecossistema, vindas do ambiente (`utils/aplicativos-do-ambiente.ts`): grava o hash no
   * aplicativo (e cria o aplicativo, se ainda não existir). Variável vazia: o projeto fica sem acesso (aviso no log).
   * Fica fora do catálogo de parâmetros: é lida só do ambiente. Banco sem tabelas: só avisa (rode as migrations e reinicie).
   */
  async onModuleInit(): Promise<void> {
    if (!podeUsarBanco('Chaves dos aplicativos do ambiente (gravadas na subida)')) return;
    for (const conhecido of APLICATIVOS_DO_AMBIENTE) {
      const chave = String(this.variaveis.get(conhecido.variavel) ?? '').trim();
      if (chave.length < 16) {
        this.logger.warn(`${conhecido.variavel} vazia ou curta: o aplicativo ${conhecido.nome} fica sem acesso.`);
        continue;
      }
      try {
        const app = (await this.repo.buscarPorUuid(conhecido.uuid)) ?? (await this.repo.salvar({ uuid: conhecido.uuid, nome: conhecido.nome }));
        if (app.chaveHash === hashChave(chave)) continue;
        await this.repo.salvar({ ...app, chaveHash: hashChave(chave), chavePrefixo: prefixoChave(chave), chaveGeradaEm: new Date() });
        this.cache.clear();
        this.logger.log(`Chave do aplicativo ${app.nome} definida pelo ambiente (${conhecido.variavel}).`);
      } catch (e) {
        // Não derruba a subida: o aplicativo fica sem acesso até reiniciar.
        this.logger.error(`Chave do aplicativo ${conhecido.nome} não gravada (${conhecido.variavel}): ${(e as Error).message}`);
      }
    }
  }

  /** Nome da variável de ambiente com a chave do aplicativo, ou null (chave gerada no painel). */
  chaveNoAmbiente(app: Pick<Aplicativo, 'uuid'>): string | null {
    return variavelDaChave(app.uuid);
  }

  /** Aplicativo dono da chave. Chave ausente ou errada: 401. */
  async autenticar(chave: string | null | undefined): Promise<Aplicativo> {
    const limpa = String(chave ?? '').trim();
    if (!limpa) throw new NaoAutorizadoException('Chave de integração ausente (cabeçalho X-Api-Key).');
    const hash = hashChave(limpa);
    const emCache = this.cache.get(hash);
    let app = emCache && emCache.ate > Date.now() ? emCache.aplicativo : null;
    if (!app) {
      app = await this.repo.buscarPorChaveHash(hash);
      if (!app) throw new NaoAutorizadoException('Chave de integração inválida.');
      if (this.cache.size > 1000) this.cache.clear();
      this.cache.set(hash, { aplicativo: app, ate: Date.now() + CACHE_MS });
    }
    return app;
  }

  listar(): Promise<Aplicativo[]> {
    return this.repo.listar();
  }

  async buscar(id: number): Promise<Aplicativo> {
    const app = await this.repo.buscarPorId(id);
    if (!app) throw new NaoEncontradoException('Aplicativo', id);
    return app;
  }

  /** Novo aplicativo. Use o mesmo UUID do servico-autenticacao quando o projeto já existir lá. */
  async criar(dados: { nome: string; uuid?: string | null }): Promise<Aplicativo> {
    const nome = String(dados.nome ?? '').trim();
    if (nome.length < 2 || nome.length > 120) throw new NegocioException('Informe o nome do aplicativo (2 a 120 letras).');
    const uuid = String(dados.uuid ?? '').trim().toLowerCase() || randomUUID();
    if (!UUID.test(uuid)) throw new NegocioException('UUID inválido.');
    if (await this.repo.buscarPorUuid(uuid)) throw new ConflitoException('Já existe um aplicativo com este UUID.');
    const app = await this.repo.salvar({ nome, uuid });
    this.logger.log(`Aplicativo criado id=${app.id} nome=${nome}`);
    return app;
  }

  /** Gera (ou troca) a chave. A anterior deixa de valer na hora. A chave volta só aqui, uma vez. */
  async gerarChave(id: number): Promise<{ aplicativo: Aplicativo; chave: string }> {
    const app = await this.buscar(id);
    const variavel = this.chaveNoAmbiente(app);
    if (variavel) {
      throw new ConflitoException(`A chave de ${app.nome} vem do ambiente (${variavel}): troque lá e no projeto que chama, e reinicie.`);
    }
    const chave = gerarChave();
    const salvo = await this.repo.salvar({ ...app, chaveHash: hashChave(chave), chavePrefixo: prefixoChave(chave), chaveGeradaEm: new Date() });
    this.cache.clear();
    this.logger.log(`Chave de integração gerada para o aplicativo id=${id}`);
    return { aplicativo: salvo, chave };
  }

}
