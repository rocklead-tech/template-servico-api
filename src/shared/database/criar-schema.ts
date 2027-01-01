import './fuso-utc';
import { config } from 'dotenv';
import { Client } from 'pg';
import { schemaDoBanco } from './schema-banco';

/**
 * Cria o schema do serviço (`DB_SCHEMA`) se ele ainda não existir. Roda antes das migrations pelo CLI, num banco novo:
 * - local: `npm run migration:run` (chama este script primeiro);
 * - Docker: o `command` do `app` no docker-compose.yml (`node dist/shared/database/criar-schema.js`).
 * A aplicação também cria o schema ao subir (`schema-banco.ts`), então este script só é preciso para rodar as migrations
 * antes de o serviço subir. Não usa arquivo montado no Postgres: funciona igual no Linux e no Docker do WSL.
 */
async function criarSchema(): Promise<void> {
  config();
  const schema = schemaDoBanco(process.env.DB_SCHEMA);
  const cliente = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASS || 'postgres',
    database: process.env.DB_NAME || 'servico_template',
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  });
  await cliente.connect();
  try {
    await cliente.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
    console.log(`Schema "${schema}" pronto.`);
  } finally {
    await cliente.end();
  }
}

criarSchema().catch((erro: Error) => {
  console.error(`Não foi possível criar o schema: ${erro.message}`);
  process.exit(1);
});
