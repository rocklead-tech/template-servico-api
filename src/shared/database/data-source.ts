import './fuso-utc';
import { DataSource } from 'typeorm';
import { config } from 'dotenv';
import { join } from 'path';
import { opcoesDeSchema } from './schema-banco';

config();

/** Para o CLI do TypeORM (migrations). A aplicação usa o app.module. */
export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5432,
  username: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASS || 'postgres',
  database: process.env.DB_NAME || 'servico_template',
  // Schema fixo (DB_SCHEMA). O schema precisa existir: a aplicação o cria ao subir (database/schema-banco.ts).
  ...opcoesDeSchema(process.env.DB_SCHEMA),
  // Entidades do núcleo e de todos os módulos (src/shared/model e src/modules/*/model).
  entities: [join(__dirname, '../model/*.{ts,js}'), join(__dirname, '../../modules/*/model/*.{ts,js}')],
  migrations: [join(__dirname, './migrations/*.{ts,js}')],
  migrationsTableName: 'tb_migrations',
  synchronize: false,
  logging: true,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});
