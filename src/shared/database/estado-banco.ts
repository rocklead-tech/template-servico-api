import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';

/**
 * O banco já tem as tabelas deste serviço?
 *
 * Banco novo (ou migration nova ainda não rodada): o que roda sozinho ao subir e de tempos em tempos (parâmetros,
 * chaves dos aplicativos, rotinas do agendador) NÃO lê o banco; só avisa no log (WARN). Sem isso, o serviço cairia na
 * subida por falta de tabela, e as migrations pela área interna só rodam com ele de pé.
 *
 * Como sair: área interna (login interno em `/`) → Migrations → Executar pendentes, e reiniciar o serviço.
 *
 * Exceção: a tabela que JÁ EXISTE pode ser lida com outra migration pendente (`podeLerTabela`). Sem isso, uma migration
 * nova qualquer faria o serviço ignorar os parâmetros do banco até alguém rodá-la.
 */
const logger = new Logger('shared/EstadoBanco');
const AVISO = 'Rode as migrations pela área interna (login interno em / → Migrations → Executar pendentes) e reinicie o serviço.';

/** Migrations que faltam rodar. Começa vazio (testes e CLI não conferem): só a conexão do app preenche. */
let pendentes: string[] = [];
const avisados = new Set<string>();
/** Tabelas que já existem no schema do serviço (só conferidas quando falta migration). */
let tabelas = new Set<string>();

/** Nomes das migrations do código que ainda não estão na tabela de migrations do schema (ou todas, se ela não existe). */
export async function migrationsPendentes(ds: DataSource): Promise<string[]> {
  const tabela = (ds.options as { migrationsTableName?: string }).migrationsTableName || 'migrations';
  const nomes = ds.migrations.map((m) => (m as { name?: string }).name || m.constructor.name);
  const [{ existe }] = await ds.query('SELECT to_regclass($1) IS NOT NULL AS existe', [tabela]);
  if (!existe) return nomes;
  const executadas = new Set<string>((await ds.query(`SELECT name FROM "${tabela}"`)).map((r: { name: string }) => r.name));
  return nomes.filter((n) => !executadas.has(n));
}

/** Tabelas do schema atual (o `search_path` da conexão é só o schema do serviço). */
export async function tabelasExistentes(ds: DataSource): Promise<Set<string>> {
  const linhas: { table_name: string }[] = await ds.query(
    'SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema()',
  );
  return new Set(linhas.map((l) => l.table_name));
}

/** Confere ao subir (e depois de rodar as migrations pela área interna) e avisa no log se faltar alguma. */
export async function conferirMigrations(ds: DataSource): Promise<void> {
  pendentes = await migrationsPendentes(ds);
  tabelas = pendentes.length ? await tabelasExistentes(ds) : new Set<string>();
  avisados.clear();
  if (pendentes.length) {
    logger.warn(`O banco ainda não tem as tabelas deste serviço: ${pendentes.length} migration(s) pendente(s) (${pendentes.join(', ')}). ${AVISO}`);
  }
}

/** `true` quando todas as migrations já rodaram. */
export function bancoPronto(): boolean {
  return pendentes.length === 0;
}

/**
 * Para as rotinas automáticas: `false` (e um WARN, uma vez por rotina) enquanto faltar migration. Uso:
 * `if (!podeUsarBanco('Leitura dos parâmetros')) return;`
 */
export function podeUsarBanco(rotina: string): boolean {
  if (bancoPronto()) return true;
  if (!avisados.has(rotina)) {
    avisados.add(rotina);
    logger.warn(`${rotina}: não rodou, o banco ainda não tem as tabelas (${pendentes.length} migration(s) pendente(s)). ${AVISO}`);
  }
  return false;
}

/**
 * Para ler uma tabela que já existia (ex.: a dos parâmetros) mesmo com migration nova pendente: `true` com o banco
 * pronto ou com a tabela no schema; banco novo (a tabela não existe) cai no `podeUsarBanco` (`false` e o WARN).
 * Uso: `if (!podeLerTabela('tb_parametros_template', 'Leitura dos parâmetros')) return;`
 */
export function podeLerTabela(tabela: string, rotina: string): boolean {
  if (bancoPronto() || tabelas.has(tabela)) return true;
  return podeUsarBanco(rotina);
}

/** Só para os testes. */
export function definirPendentesParaTeste(nomes: string[], tabelasExistentesNoBanco: string[] = []): void {
  pendentes = nomes;
  tabelas = new Set(tabelasExistentesNoBanco);
  avisados.clear();
}
