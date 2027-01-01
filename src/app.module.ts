import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TerminusModule } from '@nestjs/terminus';
import * as Joi from 'joi';
import { conectarNoSchema, opcoesDeSchema } from '@shared/database/schema-banco';
import { SharedModule } from '@shared/shared.module';
import { ProdutoModule } from '@modules/produto/produto.module';
import { AppController } from './app.controller';

/**
 * Monólito modular (`.claude/rules/monolito-modular.md`): um processo, um banco, o núcleo (`SharedModule`, global) e
 * um `@Module` por módulo de domínio. Daqui só se importa a definição de cada módulo, nunca o interior dele.
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // Só infraestrutura. Regras e endereços que mudam sem deploy são parâmetros (painel), com reserva no
      // ambiente: ver shared/utils/parametros.ts e <modulo>.parametros.ts.
      validationSchema: Joi.object({
        PORT: Joi.number().default(3030),
        BIND_HOST: Joi.string().default('0.0.0.0'),
        NODE_ENV: Joi.string().default('development'),
        LOG_LEVEL: Joi.string().default('info'),
        DB_HOST: Joi.string().required(),
        DB_PORT: Joi.number().default(5432),
        DB_USER: Joi.string().required(),
        DB_PASS: Joi.string().required(),
        DB_NAME: Joi.string().required(),
        // Schema do Postgres deste serviço (no servidor não é o public): fixo em toda conexão (database/schema-banco.ts)
        DB_SCHEMA: Joi.string().pattern(/^[a-z_][a-z0-9_]{0,62}$/).required(),
        CORS_ORIGINS: Joi.string().allow('').default(''),
        // Chaves dos projetos que chamam (as mesmas que eles usam): utils/aplicativos-do-ambiente.ts.
        CHAVE_APLICATIVO_TEMPLATE: Joi.string().allow('').default(''),
        // Chave das rotas de infra por servidor (X-Infra-Token) da área interna.
        ACESSO_INTERNO_INFRA_TOKEN: Joi.string().allow('').default(''),
      }),
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        type: 'postgres' as const,
        host: cfg.get<string>('DB_HOST'),
        port: cfg.get<number>('DB_PORT'),
        username: cfg.get<string>('DB_USER'),
        password: cfg.get<string>('DB_PASS'),
        database: cfg.get<string>('DB_NAME'),
        ...opcoesDeSchema(cfg.get<string>('DB_SCHEMA')),
        // Cada módulo registra as entidades dele (TypeOrmModule.forFeature); o shared, as do núcleo.
        autoLoadEntities: true,
        // Uma pasta de migrations para o processo; o nome diz o módulo: <timestamp>-<modulo>-<assunto>.
        migrations: [__dirname + '/shared/database/migrations/*.{ts,js}'],
        // Tabela de migrations própria: o serviço pode dividir o banco com os outros (banco único) sem colidir.
        migrationsTableName: 'tb_migrations',
        migrationsRun: false,
        synchronize: false,
        logging: cfg.get('NODE_ENV') === 'development' ? ['error', 'warn'] : false,
        ssl: cfg.get('NODE_ENV') === 'production' ? { rejectUnauthorized: false } : false,
      }),
      // Conecta e garante o schema (cria se faltar e confere o search_path) antes de qualquer uso do banco
      dataSourceFactory: conectarNoSchema,
    }),
    TerminusModule,
    SharedModule,
    ProdutoModule, // exemplo do template
  ],
  controllers: [AppController],
})
export class AppModule {}
