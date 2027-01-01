import { Column, Entity, Index } from 'typeorm';
import { ModeloBase } from '@shared/model/modelo-base';
import { SituacaoProduto } from './enums/situacao-produto';
import { NUMERICO } from './numerico.transformer';

/** Produto de um aplicativo (o tenant). Exclusão lógica (`excluido_em`): o excluído libera o código. */
@Entity({ name: 'tb_produtos' })
@Index('UQ_produtos_codigo', ['aplicativoId', 'codigo'], { unique: true, where: 'excluido_em IS NULL' })
@Index('IDX_produtos_aplicativo_nome', ['aplicativoId', 'nome'])
export class Produto extends ModeloBase {
  @Column({ name: 'aplicativo_id', type: 'int' })
  aplicativoId: number;

  /** Gravado em maiúsculas. */
  @Column({ type: 'varchar', length: 40 })
  codigo: string;

  @Column({ type: 'varchar', length: 120 })
  nome: string;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  descricao: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 2, transformer: NUMERICO })
  preco: number;

  @Column({ type: 'varchar', length: 10, default: SituacaoProduto.ATIVO })
  situacao: SituacaoProduto;
}
