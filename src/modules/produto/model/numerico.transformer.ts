import { ValueTransformer } from 'typeorm';

/** `numeric` do Postgres volta como texto no driver; a entidade trabalha com número. */
export const NUMERICO: ValueTransformer = {
  to: (valor: number | null | undefined) => valor,
  from: (valor: string | null) => (valor === null ? null : Number(valor)),
};
