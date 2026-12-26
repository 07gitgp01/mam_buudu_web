import { Personne } from './personne.model';
import { Union } from './union.model';

/**
 * Nombre de générations d'une famille : longueur de la plus longue lignée
 * parent → enfant, d'après les filiations des unions (polygamie comprise).
 * Sans aucune filiation, les membres forment une seule génération.
 */
export function compterGenerations(personnes: Personne[], unions: Union[]): number {
  const ids = new Set(personnes.map(p => p.id));
  const parents = new Map<string, string[]>();
  for (const u of unions) {
    const parentIds = u.participants.map(pt => pt.personneId).filter(id => ids.has(id));
    for (const f of u.filiations) {
      parents.set(f.enfantId, [...(parents.get(f.enfantId) ?? []), ...parentIds]);
    }
  }

  const niveaux = new Map<string, number>();
  const niveau = (id: string): number => {
    const connu = niveaux.get(id);
    if (connu !== undefined) return connu;
    niveaux.set(id, 0); // coupe court si des données incohérentes forment une boucle
    const n = 1 + Math.max(0, ...(parents.get(id) ?? []).map(niveau));
    niveaux.set(id, n);
    return n;
  };
  return personnes.reduce((max, p) => Math.max(max, niveau(p.id)), 0);
}
