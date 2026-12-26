import { of } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../core/toast.service';
import { FamilleArbreComponent } from '../../famille/pages/arbre/famille-arbre.component';
import { TreeComponent } from './tree.component';

const personne = (id: string, sexe: 'M' | 'F' | null, dateNaissance: string | null = null) => ({ id, prenoms: id, sexe, dateNaissance });
const union = (id: string, parents: string[], enfants: string[]) => ({
  id,
  participants: parents.map((personneId, ordre) => ({ personneId, ordre })),
  filiations: enfants.map(enfantId => ({ enfantId })),
});

const PERSONNES = [
  personne('Awa', 'F', '1990'),
  personne('Boukary', 'M', '1960'),
  personne('Fati', null),
  personne('Ousmane', 'M', '1930'),
];
const UNIONS = [union('u1', ['Fati', 'Boukary'], ['Awa']), union('u2', ['Ousmane'], ['Boukary'])];

const api = { getPersonnes: () => of(PERSONNES), getUnions: () => of(UNIONS) } as unknown as ApiService;
let personneLiee: string | null = null;
const auth = { getUser: () => ({ personneId: personneLiee }) } as unknown as AuthService;

// Les mêmes modèles d'arbre existent côté gestionnaire et côté famille.
const arbres = {
  gestionnaire: () => new TreeComponent(api, {} as ToastService, auth),
  famille: () => new FamilleArbreComponent(api, auth),
};

for (const [espace, creer] of Object.entries(arbres)) {
  describe(`Modèles d'arbre (${espace})`, () => {
    let arbre: ReturnType<typeof creer>;
    beforeEach(() => { personneLiee = null; arbre = creer(); arbre.ngOnInit(); });
    afterEach(() => arbre.ngOnDestroy());

    it('Ancêtres : part de la personne liée au compte', () => {
      personneLiee = 'Boukary';
      arbre.setViewMode('ancetres');
      expect(arbre.ancetresRoot?.personne?.id).toBe('Boukary');
    });

    it("Ancêtres : sinon, part de l'ascendance la plus longue et remonte les générations", () => {
      arbre.setViewMode('ancetres');
      expect(arbre.ancetresRoot?.personne?.id).toBe('Awa');
      expect(arbre.ancetresRoot?.pere?.personne?.id).toBe('Boukary');
      expect(arbre.ancetresRoot?.pere?.pere?.personne?.id).toBe('Ousmane');
    });

    it('Ancêtres : un parent au sexe non renseigné reste affiché', () => {
      arbre.setViewMode('ancetres');
      expect(arbre.ancetresRoot?.mere?.personne?.id).toBe('Fati');
    });

    it('Éventail : un secteur par ancêtre connu', () => {
      arbre.setViewMode('eventail');
      const connus = arbre.fanWedges.filter(w => w.personne).map(w => w.personne!.id);
      expect(connus.sort()).toEqual(['Boukary', 'Fati', 'Ousmane']);
    });

    it('Liste : tri par naissance, les dates inconnues à la fin, et recherche', () => {
      arbre.setListeSort('naissance');
      expect(arbre.listePersonnes.map(p => p.id)).toEqual(['Ousmane', 'Boukary', 'Awa', 'Fati']);
      arbre.listeSearch = 'bou';
      expect(arbre.listePersonnes.map(p => p.id)).toEqual(['Boukary']);
    });
  });
}
