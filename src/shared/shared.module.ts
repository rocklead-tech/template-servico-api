import { Global, Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Aplicativo } from './model/aplicativo';
import { ParametroTemplate } from './model/parametro-template';

import { TransacaoRepository } from './business/repository/transacao.repository';
import { AplicativoRepository } from './business/repository/aplicativo.repository';
import { ParametroTemplateRepository } from './business/repository/parametro-template.repository';
import { VariaveisAmbienteService } from './business/service/variaveis-ambiente.service';
import { AplicativoService } from './business/service/aplicativo.service';
import { AgendadorService } from './business/service/agendador.service';

import { ChaveIntegracaoGuard } from './guard/chave-integracao.guard';
import { PainelInterceptor } from './interceptor/painel.interceptor';
import { RegistroPainel } from './controller/paginas/registro-painel';
import { ParametroController } from './controller/parametro.controller';
import { PainelAplicativosController } from './controller/paginas/painel-aplicativos.controller';
import { PainelParametrosController } from './controller/paginas/painel-parametros.controller';

/** Entidades do núcleo (as de cada módulo ficam no `TypeOrmModule.forFeature` dele). */
export const ENTIDADES_SHARED = [Aplicativo, ParametroTemplate];

/**
 * Núcleo compartilhado (global): aplicativo e chave (o "tenant" de todos os módulos), parâmetros (com o registro do
 * catálogo), transação, agendador de rotinas, registro do painel, o guard da chave e o
 * interceptor do painel. Sem regra de assunto (`.claude/rules/monolito-modular.md`).
 *
 * `exports` = o que os módulos podem injetar. Os repositories do núcleo não saem daqui (menos a transação).
 */
@Global()
@Module({
  imports: [TypeOrmModule.forFeature(ENTIDADES_SHARED)],
  controllers: [ParametroController, PainelAplicativosController, PainelParametrosController],
  providers: [
    TransacaoRepository,
    AplicativoRepository,
    ParametroTemplateRepository,
    VariaveisAmbienteService,
    AplicativoService,
    AgendadorService,
    RegistroPainel,
    { provide: APP_GUARD, useClass: ChaveIntegracaoGuard },
    { provide: APP_INTERCEPTOR, useClass: PainelInterceptor },
  ],
  exports: [TransacaoRepository, VariaveisAmbienteService, AplicativoService, AgendadorService, RegistroPainel],
})
export class SharedModule {}
