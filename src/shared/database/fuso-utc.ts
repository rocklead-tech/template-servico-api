/**
 * Importado ANTES de tudo (primeira linha do main.ts e do data-source.ts). Ver `.claude/rules/arquitetura.md`, "Datas e horas".
 * - O processo roda em UTC: o mesmo comportamento no Railway, no Docker e na máquina do dev (que costuma estar em
 *   America/Sao_Paulo). O código não deve depender disso, mas assim um erro aparece igual em todo lugar.
 * - Coluna `date` do Postgres volta como texto 'YYYY-MM-DD'. Sem isso o driver devolve um Date à meia-noite do
 *   processo, e em qualquer fuso a oeste de UTC a data "volta" um dia ao ser exibida.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- o projeto não tem @types/pg; só precisamos disto.
const { types } = require('pg') as { types: { setTypeParser(oid: number, parser: (valor: string) => unknown): void } };

/** OID do tipo `date` no Postgres. */
const PG_DATE = 1082;

process.env.TZ = 'UTC';
types.setTypeParser(PG_DATE, (valor) => valor);
