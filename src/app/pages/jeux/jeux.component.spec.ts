import { of } from 'rxjs';
import { JeuxComponent } from './jeux.component';
import { ApiService } from '../../services/api.service';
import { Personne } from '../../models/personne.model';

function creer(membres: Partial<Personne>[]): JeuxComponent {
  const personnes = membres.map((m, i) => ({ id: String(i), nomNaissance: 'Sawadogo', sexe: 'M', ...m }) as Personne);
  const jeu = new JeuxComponent({ getPersonnes: () => of(personnes) } as unknown as ApiService);
  jeu.ngOnInit();
  return jeu;
}

describe('JeuxComponent : quiz', () => {
  // Beaucoup de valeurs en commun : même lieu, mêmes années, homonymes.
  const famille: Partial<Personne>[] = [
    { prenoms: 'Boukary', dateNaissance: '1950', lieuNaissance: 'Kaya' },
    { prenoms: 'Awa', dateNaissance: '1955', lieuNaissance: 'kaya ' },
    { prenoms: 'Issa', dateNaissance: '1955-03', lieuNaissance: 'Kaya' },
    { prenoms: 'Issa', dateNaissance: '1980', lieuNaissance: 'Koudougou' },
    { prenoms: 'Ali', dateNaissance: '1980-01-02', lieuNaissance: 'Kaya' },
    { prenoms: 'Fati', dateNaissance: '2005', lieuNaissance: 'Ouagadougou' },
  ];

  it('ne propose jamais deux fois la même réponse', () => {
    const jeu = creer(famille);
    for (let i = 0; i < 200; i++) {
      jeu.lancerJeu('quiz');
      expect(jeu.questions.length).toBeGreaterThanOrEqual(4);
      for (const q of jeu.questions) {
        const options = q.options.map(o => o.trim().toLowerCase());
        expect(new Set(options).size).withContext(`${q.question} ${q.options}`).toBe(options.length);
        expect(q.options).toContain(q.reponse);
        expect(q.options.length).toBeGreaterThanOrEqual(2);
      }
    }
    jeu.ngOnDestroy();
  });

  it('reste jouable quand il y a peu de valeurs distinctes', () => {
    const jeu = creer(['A', 'B', 'C', 'D'].map((prenoms, i) => ({ prenoms, dateNaissance: i < 2 ? '1950' : '1980' })));
    jeu.lancerJeu('quiz');
    expect(jeu.gameState).toBe('playing');
    jeu.ngOnDestroy();
  });
});
