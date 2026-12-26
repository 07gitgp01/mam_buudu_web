import { Plan } from './plateforme.model';
import { moisOfferts, montantPlan, offreAnnuelleDisponible } from './tarifs';

const plan = (prix: number, prixAnnuel?: number): Plan =>
  ({ id: 'p', nom: 'p', label: 'P', prix, prixAnnuel, maxPersonnes: null, features: [] });

describe('Tarifs mois / année', () => {
  it("masque le choix tant que l'API ne donne pas de prix annuel", () => {
    expect(offreAnnuelleDisponible([plan(0, 0), plan(3000)])).toBeFalse();
    expect(offreAnnuelleDisponible([plan(0, 0), plan(3000, 30000)])).toBeTrue();
  });

  it('donne le montant de la période, au mois par défaut', () => {
    expect(montantPlan(plan(3000, 30000), 'annee')).toBe(30000);
    expect(montantPlan(plan(3000, 30000), 'mois')).toBe(3000);
    expect(montantPlan(plan(3000), 'annee')).toBe(3000);
  });

  it('calcule les mois offerts à partir des prix', () => {
    expect(moisOfferts([plan(0, 0), plan(3000, 30000)])).toBe(2);
    expect(moisOfferts([plan(3000, 36000)])).toBe(0);
    expect(moisOfferts([])).toBe(0);
  });
});
