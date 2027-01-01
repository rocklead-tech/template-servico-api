import { Column, Entity } from 'typeorm';
import { ModeloBase } from './modelo-base';

/**
 * Valor de um parâmetro: global (`aplicativo_id` nulo) ou de um aplicativo. O texto da tela, o tipo, o escopo e o
 * padrão ficam no catálogo (`shared/utils/parametros.ts e <modulo>.parametros.ts`). `valor` null = sem valor aqui.
 * Unicidade por índices parciais na migration: (chave) quando global e (aplicativo_id, chave) quando do aplicativo.
 */
@Entity({ name: 'tb_parametros_template' })
export class ParametroTemplate extends ModeloBase {
  @Column({ name: 'aplicativo_id', type: 'int', nullable: true })
  aplicativoId: number | null;

  @Column({ type: 'varchar', length: 80 })
  chave: string;

  @Column({ type: 'text', nullable: true })
  valor: string | null;

  @Column({ name: 'atualizado_por', type: 'varchar', length: 160, nullable: true })
  atualizadoPor: string | null;
}
