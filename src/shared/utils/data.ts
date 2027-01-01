/**
 * Datas do servico-template. Instante = `timestamptz` (`Date`, ISO UTC no JSON); data de calendário = `date`
 * (`'YYYY-MM-DD'` como texto, sem fuso). Só este arquivo usa os métodos de data do JavaScript (regra "Datas e horas" do
 * `arquitetura.md`).
 */
const DIA_MS = 86_400_000;
const DATA_CALENDARIO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Fuso do painel interno (o dia das telas do serviço conta no horário de Brasília). */
export const FUSO_PAINEL = 'America/Sao_Paulo';

/** Meia-noite UTC de uma data `YYYY-MM-DD`, ou null se o texto não for uma data que existe. */
export function dataParaInstanteUtc(texto: string): Date | null {
  const m = DATA_CALENDARIO.exec(texto);
  if (!m) return null;
  const instante = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return instante.toISOString().slice(0, 10) === texto ? instante : null;
}

/** O texto é uma data de calendário `YYYY-MM-DD` que existe (ex.: 2026-02-30 não)? */
export function ehDataCalendario(valor: unknown): boolean {
  return typeof valor === 'string' && dataParaInstanteUtc(valor) !== null;
}

/** "Hoje" (`YYYY-MM-DD`) no fuso informado. */
export function hojeNoFuso(fuso: string = FUSO_PAINEL, agora: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(
    agora,
  );
  const campo = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '';
  return `${campo('year')}-${campo('month')}-${campo('day')}`;
}

/** Soma (ou subtrai, com número negativo) dias a uma data de calendário. Data inválida: devolve o texto como veio. */
export function somarDiasAData(data: string, dias: number): string {
  const base = dataParaInstanteUtc(data);
  if (!base) return data;
  return new Date(base.getTime() + dias * DIA_MS).toISOString().slice(0, 10);
}
