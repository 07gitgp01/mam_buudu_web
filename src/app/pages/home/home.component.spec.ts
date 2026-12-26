import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { HomeComponent } from './home.component';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';

function accueil(stories: ReturnType<ApiService['getStories']>): HomeComponent {
  const api = {
    getPersonnes: () => of([{ id: 'a', createdAt: '2026-01-01' }]),
    getUnions: () => of([]),
    getCurrentFamille: () => of({ nom: 'Sawadogo', codeUnique: 'ABC' }),
    getStories: () => stories,
  } as unknown as ApiService;
  const home = new HomeComponent(api, { getUser: () => null } as unknown as AuthService, {} as Router);
  home.ngOnInit();
  return home;
}

const valeur = (h: HomeComponent, label: string) => h.stats.find(s => s.label === label)!.value;

describe('HomeComponent', () => {
  it('affiche le nombre total de stories', () => {
    const h = accueil(of({ data: [], total: 3, page: 1, limit: 1, totalPages: 3 }));
    expect(valeur(h, 'Stories')).toBe(3);
  });

  it("charge quand même l'accueil si les stories échouent, sans afficher un faux zéro", () => {
    const h = accueil(throwError(() => new Error('500')));
    expect(h.loading).toBeFalse();
    expect(h.nomFamille).toBe('Sawadogo');
    expect(valeur(h, 'Membres')).toBe(1);
    expect(valeur(h, 'Stories')).toBeNull();
  });
});
