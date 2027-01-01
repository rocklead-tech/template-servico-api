# Como um backend passa a usar o serviço

Chamadas sempre de servidor para servidor. O navegador nunca fala com o serviço nem conhece a chave.

1. **Chave.** O aplicativo `Template` (uuid `7d3f1c52-9a4e-4b86-8f0d-2c61e5a7b930`) vem da migration de dados iniciais. A
   chave dele é a variável `CHAVE_APLICATIVO_TEMPLATE` daqui, com o **mesmo valor** da `SERVICO_TEMPLATE_API_KEY` do
   backend-template. É gravada (só o hash) na subida: trocou, reinicie. Outro aplicativo: crie em `/paginas/aplicativos` e
   gere a chave (aparece uma vez).
2. **Endereço.** No backend, parâmetro `SERVICO_TEMPLATE_URL` (local `http://localhost:3030`).
3. **Chamada.** Cabeçalho `X-Api-Key`, JSON, envelope `Retorno<T>` (`api-contracts.md`). Timeout curto (5 s).
4. **Erros.** 400, 404, 409 e 422 são do pedido e podem ser repassados com a `mensagem` e o `code`. 401 (chave errada), 5xx,
   timeout e rede significam serviço indisponível (o backend responde 503).
5. **Sem cópia.** O backend não guarda os dados do serviço: pergunta na hora e guarda só a referência (o id).

Exemplo (o recurso `produtos` é o exemplo do template):

```bash
curl -X POST http://localhost:3030/api/produtos \
  -H "X-Api-Key: tpl_dev_troque-esta-chave-0123456789abcd" -H "Content-Type: application/json" \
  -d '{"codigo":"can-002","nome":"Caneca grande","preco":49.9}'
```
