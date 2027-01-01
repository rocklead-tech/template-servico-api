import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { HealthCheck, HealthCheckService, TypeOrmHealthIndicator } from '@nestjs/terminus';
import { Publico } from '@shared/decorator/publico.decorator';

/** Rotas públicas de sistema. Envs, logs, migrations e infra ficam na área interna (login interno). */
@ApiTags('sistema')
@Controller()
export class AppController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: TypeOrmHealthIndicator,
  ) {}

  @Publico()
  @Get('api')
  @ApiOperation({ summary: 'Ping da API' })
  ping() {
    return { mensagem: 'api no ar' };
  }

  @Publico()
  @Get('health')
  @HealthCheck()
  @ApiOperation({ summary: 'Health check do serviço e do banco' })
  saude() {
    return this.health.check([() => this.db.pingCheck('banco_de_dados', { timeout: 3000 })]);
  }
}
