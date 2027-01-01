import { NUMERICO } from '@modules/produto/model/numerico.transformer';

/** O `numeric` do Postgres chega do driver como texto ("39.90"); a entidade e o JSON trabalham com número. */
describe('NUMERICO (transformer das colunas numeric)', () => {
  it.each([
    ['39.90', 39.9],
    ['0.00', 0],
    ['9999999999.99', 9_999_999_999.99],
  ])('lendo do banco: %p vira o número %p', (texto, numero) => {
    expect(NUMERICO.from(texto)).toBe(numero);
  });

  it('lendo do banco: null continua null (não vira 0)', () => {
    expect(NUMERICO.from(null)).toBeNull();
  });

  it.each([[39.9], [0], [null], [undefined]])('gravando: %p vai como está', (valor) => {
    expect(NUMERICO.to(valor)).toBe(valor);
  });
});
