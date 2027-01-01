import { validate } from 'class-validator';
import { aparar, apararOuNulo, EhValorMonetario } from '@shared/controller/request/validadores';

describe('validadores dos Requests', () => {
  describe('aparar (@Transform)', () => {
    it('tira os espaços das pontas do texto', () => {
      expect(aparar({ value: '  Caneca  ' })).toBe('Caneca');
    });

    it('texto só com espaços vira vazio (o @Length ou @IsNotEmpty recusa)', () => {
      expect(aparar({ value: '   ' })).toBe('');
    });

    it.each([[10], [null], [undefined], [['a']]])('%p não é texto: passa como veio, para o validador recusar', (valor) => {
      expect(aparar({ value: valor })).toBe(valor);
    });
  });

  describe('apararOuNulo (@Transform de campo opcional)', () => {
    it('tira os espaços das pontas do texto', () => {
      expect(apararOuNulo({ value: '  De porcelana  ' })).toBe('De porcelana');
    });

    it.each([[''], ['   ']])('texto em branco %p vira null (campo não preenchido)', (valor) => {
      expect(apararOuNulo({ value: valor })).toBeNull();
    });

    it.each([[10], [null], [undefined]])('%p não é texto: passa como veio', (valor) => {
      expect(apararOuNulo({ value: valor })).toBe(valor);
    });
  });

  describe('EhValorMonetario (decorator)', () => {
    class ComValor {
      @EhValorMonetario(1000)
      valor: unknown;
    }

    class ComMensagemPropria {
      @EhValorMonetario(1000, { message: 'valor inválido' })
      valor: unknown;
    }

    const recusas = async (classe: new () => { valor: unknown }, valor: unknown) => {
      const alvo = Object.assign(new classe(), { valor });
      return (await validate(alvo)).flatMap((e) => Object.values(e.constraints ?? {}));
    };

    it.each([[0], [0.1], [10.5], [10.55], [1000]])('%p é aceito (de 0 ao máximo, até 2 casas)', async (valor) => {
      await expect(recusas(ComValor, valor)).resolves.toEqual([]);
    });

    it.each([
      ['texto', '10.50'],
      ['negativo', -0.01],
      ['com 3 casas', 10.555],
      ['acima do máximo', 1000.01],
      ['NaN', Number.NaN],
      ['infinito', Number.POSITIVE_INFINITY],
      ['nulo', null],
    ])('%s é recusado, com a mensagem que diz o máximo', async (_caso, valor) => {
      await expect(recusas(ComValor, valor)).resolves.toEqual(['valor precisa ser um número de 0 a 1000, com até 2 casas']);
    });

    it('aceita mensagem própria', async () => {
      await expect(recusas(ComMensagemPropria, -1)).resolves.toEqual(['valor inválido']);
    });
  });
});
