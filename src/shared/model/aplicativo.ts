import { Column, Entity, Index } from 'typeorm';
import { ModeloBase } from './modelo-base';

/**
 * Projeto que usa este serviço (o backend do template é o primeiro). O `uuid` é o mesmo do aplicativo no
 * servico-autenticacao, que continua dono do cadastro. Aqui fica só o que o serviço precisa: o nome (rótulo do painel),
 * a chave de integração (X-Api-Key, só o hash; vale para todos os módulos).
 */
@Entity({ name: 'tb_aplicativos' })
export class Aplicativo extends ModeloBase {
  @Index('UQ_aplicativos_uuid', { unique: true })
  @Column({ type: 'uuid' })
  uuid: string;

  /** Rótulo do painel (não precisa ser igual ao do servico-autenticacao). */
  @Column({ type: 'varchar', length: 120 })
  nome: string;

  /** SHA-256 da chave de integração. */
  @Index('UQ_aplicativos_chave', { unique: true })
  @Column({ name: 'chave_hash', type: 'varchar', length: 64, nullable: true })
  chaveHash: string | null;

  /** Começo da chave ("tpl_AbC1"), para reconhecer qual está em uso sem guardar a chave. */
  @Column({ name: 'chave_prefixo', type: 'varchar', length: 16, nullable: true })
  chavePrefixo: string | null;

  @Column({ name: 'chave_gerada_em', type: 'timestamptz', nullable: true })
  chaveGeradaEm: Date | null;
}
