# Área interna (suporte aos devs) e variáveis de ambiente

Código em `src/interno/`, igual nos backends RockLead: não altere só aqui.

## O que é

Login de **infraestrutura** (não é usuário de aplicativo) que protege as páginas de diagnóstico. Depois de entrar, `/`
abre o menu interno: topo, menu lateral e um quadro onde cada item abre.

| Menu | URL | Conteúdo |
|---|---|---|
| Início | `/` | versões, deploy e tempo no ar |
| Api Raiz | `/api` | ping (público) |
| Health check | `/health` | Terminus + ping no banco (público) |
| Swagger | `/api/docs` | protegido |
| Dados Envs | `/interno/envs` | variáveis do processo; nomes sensíveis (SECRET, SENHA, PASS, TOKEN, KEY, CHAVE...) mascarados |
| Logs | `/interno/logs` | arquivos de `logs/`, com filtro, busca, baixar e limpar |
| Migrations | `/interno/migrations` | executadas e pendentes; executar; reverter a última (digitar `REVERTER`) |
| Infra | `/interno/infra` | memória, CPU, processo, event loop, banco e host |
| Cobertura | `/cobertura/` | relatório do Jest gerado no build da imagem |
| Aplicativos e chaves | `/paginas/aplicativos` | criar aplicativo, gerar ou trocar chave (`tpl_`) |
| Parâmetros | `/paginas/parametros` (`?aplicativo=<id>`) | globais e por aplicativo |
| Produtos (exemplo) | `/paginas/produtos` | do módulo de exemplo, só leitura |
| Sair | `/logout-interno` | expira o cookie |

Protegidas: `/`, `/index.html`, `/interno`, `/cobertura`, `/api/docs` e `/paginas` (`main.ts` → `registrarAreaInterna`).

## Segurança

- Cookie `rlt-acesso-interno` assinado com HMAC (`ACESSO_INTERNO_SECRET`), `HttpOnly`, `SameSite=Lax`, `Secure` por https.
- 6 erros por IP em 5 minutos: 429.
- Em produção, sem senha, com `admin` ou com menos de 10 caracteres, o login recusa todos (503); o serviço sobe normalmente.
- `avisarSegredosDeExemplo()` registra erro no log quando um segredo está igual ao `.env.example`. **A chave
  `CHAVE_APLICATIVO_*` não entra nessa conferência**: troque-a no painel do provedor.

## Variáveis

| Variável | Padrão | Observação |
|---|---|---|
| `ACESSO_INTERNO_USUARIO` | `admin` | |
| `ACESSO_INTERNO_SENHA` | `admin` (fora de produção) | produção: 10+ caracteres |
| `ACESSO_INTERNO_SECRET` | aleatório/derivado | 16+ caracteres |
| `ACESSO_INTERNO_TTL_HORAS` | `8` | |
| `ACESSO_INTERNO_INFRA_TOKEN` | vazio | 32+ caracteres; libera só `GET /interno/infra/spec` e `/health` pelo cabeçalho `X-Infra-Token` |

## De onde vêm as variáveis

1. painel do provedor (`process.env`), que sempre vence;
2. `.env` (na imagem, cópia do `.env.example`);
3. padrão do schema Joi e do código.

Variável de infraestrutura nova: Joi do `app.module.ts` e `.env.example`. Regra ou endereço que muda sem deploy: parâmetro
(`<modulo>.parametros.ts`).

## Migrations no servidor

Não rodam no start. Depois do deploy: área interna → Migrations → Executar pendentes → reiniciar. Com banco novo o serviço
sobe assim mesmo, avisa no log as pendentes, e o que roda sozinho e usa o banco fica parado até elas rodarem.

## Item novo no menu

No `main.ts`, em `registrarAreaInterna(app, { menu: [...] })`: cada módulo exporta o `MENU_<MODULO>` dele. Página fora de
`/interno` e `/paginas` entra em `rotasProtegidas`.
