import { compterGenerations } from './generations';
import { Personne } from './personne.model';
import { Union } from './union.model';

const personnes = (...ids: string[]) => ids.map(id => ({ id }) as Personne);
const union = (parents: string[], enfants: string[]) =>
  ({
    id: [...parents, ...enfants].join('-'),
    participants: parents.map(personneId => ({ personneId })),
    filiations: enfants.map(enfantId => ({ enfantId })),
  }) as Union;

describe('compterGenerations', () => {
  it('vaut 0 sans membre et 1 sans filiation', () => {
    expect(compterGenerations([], [])).toBe(0);
    expect(compterGenerations(personnes('a', 'b'), [union(['a', 'b'], [])])).toBe(1);
  });

  it('compte les descendants d\'un homme polygame', () => {
    const p = personnes('pere', 'epouse1', 'epouse2', 'fils', 'fille', 'bru', 'petit');
    const u = [
      union(['pere', 'epouse1'], ['fils']),
      union(['pere', 'epouse2'], ['fille']),
      union(['fils', 'bru'], ['petit']),
    ];
    expect(compterGenerations(p, u)).toBe(3);
  });

  it('suit la lignée la plus longue, même par le conjoint', () => {
    const p = personnes('aieul', 'gp', 'mere', 'pere', 'enfant');
    const u = [union(['aieul'], ['gp']), union(['gp'], ['mere']), union(['pere', 'mere'], ['enfant'])];
    expect(compterGenerations(p, u)).toBe(4);
  });

  it('ne boucle pas sur des filiations incohérentes', () => {
    const n = compterGenerations(personnes('a', 'b'), [union(['a'], ['b']), union(['b'], ['a'])]);
    expect(n).toBe(2);
  });
});
