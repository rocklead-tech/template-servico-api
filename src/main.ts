import '@shared/database/fuso-utc';
import { setDefaultResultOrder } from 'dns';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as Handlebars from 'handlebars';
import { join } from 'path';
import { readFileSync } from 'fs';
import { AppModule } from './app.module';
import { MENU_SHARED } from '@shared/controller/paginas/registro-painel';
import { MENU_PRODUTO } from '@modules/produto/produto.module';
import { GlobalExceptionFilter } from '@shared/exception/global.exception-filter';
import { winstonConfig } from '@shared/logger/winston.config';
import { registrarAreaInterna } from './interno/area-interna';
import { avisarSegredosDeExemplo, registrarCabecalhosSeguranca, segredoCookie } from './interno/seguranca-http';

setDefaultResultOrder('ipv4first');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fastifyCookie = require('@fastify/cookie');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fastifyStatic = require('@fastify/static');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fastifyView = require('@fastify/view');

// Tamanho máximo do corpo de uma requisição (1 MB).
const LIMITE_CORPO_BYTES = 1024 * 1024;
const ORDEM_MODULOS = ['sistema', 'núcleo', 'produto'];
const ordemTag = (tag: string) => {
  const i = ORDEM_MODULOS.indexOf(tag.split(' · ')[0]);
  return i < 0 ? ORDEM_MODULOS.length : i;
};

async function iniciar() {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter({ logger: false, bodyLimit: LIMITE_CORPO_BYTES }), { logger: winstonConfig });
  const fastify = app.getHttpAdapter().getInstance();

  // Área interna (login interno + menu em "/" + envs, logs, migrations, infra) e o painel (/paginas/*), protegido pelo
  // mesmo login. Registrar ANTES do static/view/Swagger: o hook de proteção precisa existir antes das rotas deles.
  registrarCabecalhosSeguranca(fastify);
  avisarSegredosDeExemplo();
  registrarAreaInterna(app, {
    nome: 'servico-template',
    descricao: 'Template de serviço compartilhado RockLead',
    apiRaiz: 'api',
    swagger: 'api/docs',
    // Serviços e frontends que este serviço usa, conferidos em GET /interno/infra/health (nenhum no template).
    dependencias: [],
    rotasProtegidas: ['/paginas'],
    // Um grupo por módulo (cada <modulo>.module.ts exporta o dele) e o do núcleo.
    menu: [MENU_SHARED, MENU_PRODUTO],
  });

  // Formulários do painel (x-www-form-urlencoded): o FastifyAdapter do Nest já registra o parser.
  await fastify.register(fastifyCookie, { secret: segredoCookie() });
  await fastify.register(fastifyStatic, { root: join(__dirname, '..', 'static'), prefix: '/', decorateReply: false });
  await fastify.register(fastifyView, { engine: { handlebars: Handlebars }, root: join(__dirname, '..', 'paginas'), viewExt: 'hbs' });
  for (const parcial of ['cabecalho']) {
    Handlebars.registerPartial(parcial, readFileSync(join(__dirname, '..', 'paginas', 'shared', 'parciais', `${parcial}.hbs`), 'utf8'));
  }
  Handlebars.registerHelper('eq', (a: unknown, b: unknown) => a === b);
  Handlebars.registerHelper('json', (ctx: unknown) => JSON.stringify(ctx, null, 2));
  // Números do painel: inteiros com separador de milhar pt-BR, e dinheiro em real.
  Handlebars.registerHelper('numero', (n: unknown) => Number(n ?? 0).toLocaleString('pt-BR'));
  Handlebars.registerHelper('moeda', (n: unknown) => Number(n ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
  // Datas do painel em UTC (o servidor e os logs ficam em UTC).
  Handlebars.registerHelper('dataHora', (d: unknown) => (d ? new Date(d as string).toISOString().replace('T', ' ').slice(0, 16) + ' UTC' : '—'));

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: false, transform: true }));
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.enableCors({ origin: process.env.CORS_ORIGINS?.split(',').filter(Boolean) ?? false, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] });

  const swagger = new DocumentBuilder()
    .setTitle('Serviço Template')
    .setDescription('Monólito modular: as tags dizem o módulo (núcleo, produto). Toda rota /api/* exige o cabeçalho X-Api-Key do aplicativo (uma chave para todos os módulos).')
    .setVersion('1.0')
    .addApiKey({ type: 'apiKey', name: 'X-Api-Key', in: 'header' }, 'X-Api-Key')
    .build();
  const documento = SwaggerModule.createDocument(app, swagger);
  // Tags em ordem de módulo (sistema, núcleo, produto), cada uma com o módulo na frente.
  documento.tags = [...new Set(Object.values(documento.paths).flatMap((p) => Object.values(p as Record<string, { tags?: string[] }>).flatMap((o) => o.tags ?? [])))]
    .sort((a, b) => ordemTag(a) - ordemTag(b) || a.localeCompare(b))
    .map((name) => ({ name }));
  SwaggerModule.setup('api/docs', app, documento);

  const porta = process.env.PORT || 3030;
  const host = process.env.BIND_HOST || '0.0.0.0';
  await app.listen(porta as number, host);
  console.log(`Serviço Template rodando em http://${host}:${porta} [log: ${process.env.LOG_LEVEL || 'info'}]`);
}

iniciar();
