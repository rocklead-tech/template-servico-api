import { escaparLike } from '@shared/utils/like';

/** O texto digitado na busca vale ao pé da letra no LIKE/ILIKE: `%`, `_` e `\` não viram curinga. */
describe('escaparLike', () => {
  it.each([
    ['caneca', 'caneca'],
    ['50%', '50\\%'],
    ['can_001', 'can\\_001'],
    ['c:\\pasta', 'c:\\\\pasta'],
    ['%_\\', '\\%\\_\\\\'],
    ['', ''],
  ])('%p vira %p', (texto, escapado) => {
    expect(escaparLike(texto)).toBe(escapado);
  });
});
