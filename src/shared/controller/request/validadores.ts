import { ValidateBy, ValidationOptions, buildMessage } from 'class-validator';
import { ehDataCalendario } from '../../utils/data';

/** Instante ISO 8601 com hora e fuso (ex.: 2026-11-29T15:00:00.000Z). Data sem hora é recusada. */
export function ehInstante(valor: unknown): boolean {
  return (
    typeof valor === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(valor) &&
    !Number.isNaN(Date.parse(valor))
  );
}

export function EhInstante(opcoes?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'ehInstante',
      validator: {
        validate: (valor) => ehInstante(valor),
        defaultMessage: buildMessage(
          (prefixo) => `${prefixo}$property precisa ser data e hora ISO 8601 com fuso (ex.: 2026-11-29T15:00:00.000Z)`,
          opcoes,
        ),
      },
    },
    opcoes,
  );
}

/** `?x=a,b,c` (ou `?x=a&x=b`) vira `['a', 'b', 'c']`, sem espaços nem itens vazios. Outro tipo passa como veio. */
export function paraLista({ value }: { value: unknown }): unknown {
  const itens = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : value;
  return Array.isArray(itens) ? itens.map((v) => (typeof v === 'string' ? v.trim() : v)).filter((v) => v !== '') : itens;
}

/** Inteiro da query (`'2'` → 2); o que não é número fica como veio, para o validador recusar. */
export function paraInteiro({ value }: { value: unknown }): unknown {
  return typeof value === 'string' && /^-?\d+$/.test(value.trim()) ? Number(value) : value;
}

/** O campo não pode vir junto com `outro` (os dois preenchidos: erro 400). */
export function NaoJuntoCom(outro: string, opcoes?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'naoJuntoCom',
      constraints: [outro],
      validator: {
        validate: (valor, args) =>
          valor === undefined ||
          valor === null ||
          (args?.object as Record<string, unknown>)[outro] === undefined ||
          (args?.object as Record<string, unknown>)[outro] === null,
        defaultMessage: buildMessage((prefixo, args) => `${prefixo}$property não pode vir junto com ${args?.constraints[0]}`, opcoes),
      },
    },
    opcoes,
  );
}

/** Data de calendário `YYYY-MM-DD` que existe (sem hora nem fuso). */
export function EhDataCalendario(opcoes?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'ehDataCalendario',
      validator: {
        validate: (valor) => ehDataCalendario(valor),
        defaultMessage: buildMessage((prefixo) => `${prefixo}$property precisa ser uma data no formato AAAA-MM-DD`, opcoes),
      },
    },
    opcoes,
  );
}

/** Texto sem espaços nas pontas (antes da validação). Outro tipo passa como veio, para o validador recusar. */
export function aparar({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

/** Como `aparar`, e o texto que fica vazio vira `null` (campo opcional em branco). */
export function apararOuNulo({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() || null : value;
}

/** Valor em dinheiro: número (não texto) de 0 até `maximo`, com no máximo 2 casas decimais. */
export function EhValorMonetario(maximo: number, opcoes?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'ehValorMonetario',
      validator: {
        validate: (valor) => typeof valor === 'number' && valor <= maximo && /^\d+(\.\d{1,2})?$/.test(String(valor)),
        defaultMessage: buildMessage((prefixo) => `${prefixo}$property precisa ser um número de 0 a ${maximo}, com até 2 casas`, opcoes),
      },
    },
    opcoes,
  );
}
