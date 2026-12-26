import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Personne, getInitiales, estVivant, extractAnnee, getAgeLabel, getNomComplet, getPhotoUrl } from '../../models/personne.model';
import { ApiService } from '../../services/api.service';
import { AuthService, AuthUser } from '../../services/auth.service';
import { compterGenerations } from '../../models/generations';
import { catchError, forkJoin, map, of } from 'rxjs';

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
  standalone: false,
})
export class HomeComponent implements OnInit {
  getInitiales  = getInitiales;
  estVivant     = estVivant;
  extractAnnee  = extractAnnee;
  getAgeLabel   = getAgeLabel;
  getNomComplet = getNomComplet;
  getPhotoUrl   = getPhotoUrl;

  user: AuthUser | null = null;
  nomFamille = '';
  familleCode = '';
  loading = true;

  /** value null = nombre inconnu (échec de l'appel) : affiché « – » plutôt qu'un faux zéro. */
  stats: { icon: string; label: string; value: number | null; color: string }[] = [
    { icon: 'people',               label: 'Membres',     value: 0,   color: 'blue'   },
    { icon: 'account_tree',         label: 'Générations', value: 0,   color: 'indigo' },
    { icon: 'favorite',             label: 'Unions',      value: 0,   color: 'pink'   },
    { icon: 'collections_bookmark', label: 'Stories',     value: 0,   color: 'green'  },
  ];

  toutes: Personne[] = [];
  recentPersonnes: Personne[] = [];
  failedPhotos = new Set<string>();
  viewMode: 'cards' | 'list' = 'cards';

  onPhotoError(id: string): void { this.failedPhotos.add(id); }

  quickActions = [
    { icon: 'person_add',         label: 'Ajouter un membre', route: '/app/personnes', color: 'blue'   },
    { icon: 'account_tree',       label: 'Voir l\'arbre',     route: '/app/tree',      color: 'indigo' },
    { icon: 'favorite',           label: 'Voir les unions',   route: '/app/unions',    color: 'pink'   },
    { icon: 'sports_esports',     label: 'Jouer',             route: '/app/jeux',      color: 'green'  },
  ];

  constructor(private api: ApiService, private auth: AuthService, private router: Router) {}

  ngOnInit(): void {
    this.user = this.auth.getUser();
    forkJoin({
      personnes: this.api.getPersonnes(),
      unions:    this.api.getUnions(),
      famille:   this.api.getCurrentFamille(),
      // Seul le total nous intéresse ; un échec ne doit pas bloquer l'accueil.
      stories:   this.api.getStories(1, 1).pipe(map(r => r.total), catchError(() => of(null))),
    }).subscribe({
      next: ({ personnes, unions, famille, stories }) => {
        const f = (famille as any).famille ?? famille;
        this.nomFamille  = f.nom ?? '';
        this.familleCode = f.code ?? f.codeUnique ?? '';
        this.toutes = personnes;
        this.stats[0].value = personnes.length;
        this.stats[1].value = compterGenerations(personnes, unions);
        this.stats[2].value = unions.length;
        this.stats[3].value = stories;

        this.recentPersonnes = [...personnes]
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 8);

        this.failedPhotos.clear();
        this.loading = false;
      },
      error: () => { this.loading = false; },
    });
  }

  setViewMode(mode: 'cards' | 'list'): void {
    this.viewMode = mode;
  }

  get completionScore(): number {
    if (!this.toutes.length) return 0;
    const withDate = this.toutes.filter(p => !!p.dateNaissance).length;
    const withLieu = this.toutes.filter(p => !!p.lieuNaissance).length;
    return Math.round(((withDate + withLieu) / (this.toutes.length * 2)) * 100);
  }

  trackByPersonneId(_: number, item: Personne): string { return item.id; }
  trackByAnniversaire(_: number, item: { p: Personne }): string { return item.p.id; }

  get anniversairesProches(): { p: Personne; jours: number; dateStr: string; jourNum: number; moisAbbr: string }[] {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return this.toutes
      .filter(p => estVivant(p) && p.dateNaissance && /\d{4}-\d{2}-\d{2}/.test(p.dateNaissance))
      .map(p => {
        const match = p.dateNaissance!.match(/\d{4}-(\d{2})-(\d{2})/);
        if (!match) return null;
        const month = parseInt(match[1]) - 1;
        const day   = parseInt(match[2]);
        const yr    = today.getFullYear();
        let next    = new Date(yr, month, day);
        if (next < today) next = new Date(yr + 1, month, day);
        const jours    = Math.round((next.getTime() - today.getTime()) / 86_400_000);
        const dateStr  = next.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
        const jourNum  = next.getDate();
        const moisAbbr = next.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '').toUpperCase();
        return { p, jours, dateStr, jourNum, moisAbbr };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null && x.jours <= 60)
      .sort((a, b) => a.jours - b.jours)
      .slice(0, 5);
  }

  shareWhatsApp(): void {
    const msg = `Rejoignez l'arbre familial de la famille *${this.nomFamille}* sur Mam Buudu\nCode : *${this.familleCode}*`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  }
}
