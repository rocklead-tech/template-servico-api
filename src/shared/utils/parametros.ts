/**
 * Parâmetros do servico-template, alterados no painel (global e por aplicativo) ou pela tela de cada projeto (só os do
 * aplicativo dele, pelo BFF do projeto).
 *
 * - O **catálogo** (chave, grupo, escopo, texto da tela, tipo, limites e padrão) é um **registro**: o `shared` registra
 *   os do núcleo (endereço deste serviço) aqui, e cada módulo registra os dele no
 *   `<modulo>.parametros.ts` (importado pelo `<modulo>.module.ts`). O banco (`tb_parametros_template`) guarda só o
 *   valor: só as chaves registradas são lidas dele.
 * - **Escopo:** `global` (vale para todos), `aplicativo` (só por aplicativo) ou `ambos` (o do aplicativo vence o
 *   global). Precedência do `VariaveisAmbienteService.get`: aplicativo → global → ambiente → padrão.
 * - Valores: `trim` em tudo; vazio, só espaço, `undefined`, `null` e os textos "undefined"/"null" viram `null`.
 * - Ficam **fora** (só no ambiente): banco, porta, CORS, chaves dos aplicativos do ecossistema e
 *   a área interna.
 */

export type TipoParametro = 'inteiro' | 'texto' | 'opcoes' | 'segredo';
export type EscopoParametro = 'global' | 'aplicativo' | 'ambos';

export interface OpcaoParametro {
  valor: string;
  rotulo: string;
}

export interface DefinicaoParametro {
  chave: string;
  grupo: string;
  escopo: EscopoParametro;
  rotulo: string;
  descricao: string;
  tipo: TipoParametro;
  padrao?: string | null;
  min?: number;
  max?: number;
  opcoes?: OpcaoParametro[];
  formato?: RegExp;
  mensagemFormato?: string;
  unidade?: string;
}

export interface GrupoParametros {
  id: string;
  titulo: string;
  descricao: string;
  /** Posição na tela (menor primeiro). Cada módulo usa a própria faixa: núcleo até 99, cada módulo a dele. */
  ordem: number;
}

export const URL = /^https?:\/\/[^\s]+$/;
export const MSG_URL = 'Use um endereço completo (ex.: https://...).';
export const SIM_NAO: OpcaoParametro[] = [{ valor: 'sim', rotulo: 'Sim' }, { valor: 'nao', rotulo: 'Não' }];

/** Grupos registrados, na ordem da tela. Vivo: cresce a cada `registrarParametros`. */
export const GRUPOS_PARAMETROS: GrupoParametros[] = [];
/** Catálogo inteiro (núcleo + módulos), na ordem de registro. Vivo. */
export const CATALOGO_PARAMETROS: DefinicaoParametro[] = [];
const porChave = new Map<string, DefinicaoParametro>();
export const PARAMETROS_POR_CHAVE: ReadonlyMap<string, DefinicaoParametro> = porChave;

/**
 * Registra grupos e parâmetros de um módulo (ou do núcleo). Chave ou grupo repetido é erro de programação: lança na
 * subida (dois módulos não podem disputar a mesma chave). Parâmetro de um grupo que ninguém registrou também.
 */
export function registrarParametros(grupos: GrupoParametros[], definicoes: DefinicaoParametro[]): void {
  for (const g of grupos) {
    if (GRUPOS_PARAMETROS.some((x) => x.id === g.id)) throw new Error(`Grupo de parâmetros repetido: ${g.id}`);
    GRUPOS_PARAMETROS.push(g);
  }
  GRUPOS_PARAMETROS.sort((a, b) => a.ordem - b.ordem);
  for (const d of definicoes) {
    if (porChave.has(d.chave)) throw new Error(`Parâmetro registrado duas vezes: ${d.chave}`);
    if (!GRUPOS_PARAMETROS.some((g) => g.id === d.grupo)) throw new Error(`Parâmetro ${d.chave} num grupo que não existe: ${d.grupo}`);
    porChave.set(d.chave, d);
    CATALOGO_PARAMETROS.push(d);
  }
}

// ── Núcleo (shared): o endereço deste serviço ──
registrarParametros(
  [{ id: 'servicos', titulo: 'Endereço deste serviço', ordem: 70, descricao: 'Endereço público deste serviço, usado em URLs que apontam para ele.' }],
  [
    {
      chave: 'API_PUBLIC_URL', grupo: 'servicos', escopo: 'global', rotulo: 'Endereço deste serviço', tipo: 'texto', padrao: 'http://localhost:3030',
      descricao: 'Endereço público, sem /api (ex.: https://servico.exemplo.com.br).',
      formato: URL, mensagemFormato: MSG_URL,
    },
  ],
);

/** O parâmetro pode ser gravado neste nível? (aplicativoId null = global) */
export function aceitaEscopo(def: DefinicaoParametro, aplicativoId: number | null): boolean {
  return aplicativoId === null ? def.escopo !== 'aplicativo' : def.escopo !== 'global';
}

/** Vazio, só espaço, undefined, null e os textos "undefined"/"null" viram null; o resto vira texto sem espaços nas pontas. */
export function normalizarValor(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  const texto = String(valor).trim();
  if (!texto || /^(undefined|null)$/i.test(texto)) return null;
  return texto;
}

/** Confere o valor contra o catálogo. `null` é sempre aceito (= tirar o valor). Erro: a mensagem para a pessoa. */
export function validarParametro(def: DefinicaoParametro, bruto: unknown): { valor: string | null } | { erro: string } {
  const valor = normalizarValor(bruto);
  if (valor === null) return { valor: null };
  const erro = (msg: string) => ({ erro: `${def.rotulo}: ${msg}` });
  switch (def.tipo) {
    case 'inteiro': {
      if (!/^-?\d+$/.test(valor)) return erro('use um número inteiro.');
      const n = Number(valor);
      if (def.min !== undefined && n < def.min) return erro(`o mínimo é ${def.min}.`);
      if (def.max !== undefined && n > def.max) return erro(`o máximo é ${def.max}.`);
      return { valor: String(n) };
    }
    case 'opcoes':
      return def.opcoes?.some((o) => o.valor === valor) ? { valor } : erro('escolha uma das opções da lista.');
    case 'segredo':
      if (valor.length > 2000) return erro('valor longo demais.');
      if (valor.includes('•')) return erro('digite o valor novo (não a máscara).');
      return /\s/.test(valor) ? erro('não pode ter espaços no meio.') : { valor };
    default:
      if (valor.length > 500) return erro('use no máximo 500 caracteres.');
      if (def.formato && !def.formato.test(valor)) return erro(def.mensagemFormato ?? 'formato inválido.');
      return { valor };
  }
}

/** Segredo na tela: nunca o valor, só o final, para reconhecer qual está gravado. */
export function mascararSegredo(valor: string | null): string | null {
  if (!valor) return null;
  return valor.length >= 12 ? `••••••••${valor.slice(-4)}` : '••••••••';
}
