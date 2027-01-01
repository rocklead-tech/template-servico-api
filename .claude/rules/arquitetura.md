# Arquitetura do servico-template (REGRA OBRIGATÓRIA)

> As regras de todos os backends (camadas, as que mais quebram, Request e Response Models, datas e horas, variáveis e
> parâmetros, exceções e o checklist) estão no kit **rocklead-sdd**: skill `arquitetura-backend`, arquivo
> `references/regras-backends.md` (fonte única). Este arquivo traz só o que é deste projeto.

## Mapa de domínios (domínio → service → repository)

| Módulo | Domínio | Service | Repository | Tabela |
|---|---|---|---|---|
| `shared` | Aplicativos e chaves | `AplicativoService` | `AplicativoRepository` | `tb_aplicativos` |
| `shared` | Parâmetros | `VariaveisAmbienteService` | `ParametroTemplateRepository` | `tb_parametros_template` |
| `shared` | Rotinas automáticas (nenhuma ligada) | `AgendadorService` | — | — |
| `produto` (EXEMPLO) | Produtos | `ProdutoService` | `ProdutoRepository` | `tb_produtos` |

## Testes

- Cobertura mínima de 90% nas quatro medidas, global e por módulo (`jest.config.ts`). O Dockerfile barra a imagem.
- Módulo novo nasce com testes e com a própria entrada em `projects` e em `coverageThreshold`.
- Nunca baixe a trava nem tire arquivo da cobertura (`collectCoverageFrom`) para passar.
