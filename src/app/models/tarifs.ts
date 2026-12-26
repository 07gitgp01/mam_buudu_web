import { Periode, Plan } from './plateforme.model';

/** Le choix Mois / Année n'apparaît que si l'API donne un prix annuel. */
export function offreAnnuelleDisponible(plans: Plan[]): boolean {
  return plans.some(p => p.prix > 0 && !!p.prixAnnuel);
}

/** Montant à payer pour la période ; au mois si le plan n'a pas de prix annuel. */
export function montantPlan(plan: Plan, periode: Periode): number {
  return periode === 'annee' && plan.prixAnnuel ? plan.prixAnnuel : plan.prix;
}

/** Nombre de mois offerts en payant à l'année (0 si aucun). */
export function moisOfferts(plans: Plan[]): number {
  const plan = plans.find(p => p.prix > 0 && !!p.prixAnnuel);
  return plan ? Math.max(0, Math.floor(12 - plan.prixAnnuel! / plan.prix)) : 0;
}
