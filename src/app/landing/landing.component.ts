import { Component, HostListener, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, of } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { ApiService } from '../services/api.service';
import { Periode, Plan } from '../models/plateforme.model';
import { moisOfferts, montantPlan, offreAnnuelleDisponible } from '../models/tarifs';
import { ThemeService } from '../services/theme.service';

@Component({
  selector: 'app-landing',
  templateUrl: './landing.component.html',
  styleUrl: './landing.component.scss',
  standalone: false,
})
export class LandingComponent implements OnInit {
  constructor(
    private auth: AuthService,
    private router: Router,
    private api: ApiService,
    public themeService: ThemeService,
  ) {}

  /* ---- Sélecteur de thème ---- */
  themeMenuOpen = false;

  get currentThemeColor(): string {
    return this.themeService.themes.find(t => t.name === this.themeService.current)?.color ?? '#15803D';
  }

  get currentThemeLabel(): string {
    return this.themeService.themes.find(t => t.name === this.themeService.current)?.label ?? 'Thème';
  }

  toggleThemeMenu(): void {
    this.themeMenuOpen = !this.themeMenuOpen;
  }

  selectTheme(name: string): void {
    this.themeService.applyColor(name);
    this.themeMenuOpen = false;
  }

  /* ---- Barre de navigation : transparente sur le héros, pleine ensuite ---- */
  scrolled = false;

  @HostListener('window:scroll')
  onScroll(): void {
    this.scrolled = window.scrollY > 24;
  }

  /* ---- Contenu ---- */
  readonly reperes = [
    { theme: 'Pour commencer', valeur: '50',  unite: 'membres gratuits', texte: 'de quoi réunir trois ou quatre générations' },
    { theme: 'Souvenirs',      valeur: '3',   unite: 'formats',          texte: 'photo, vidéo et récit audio' },
    { theme: 'Dates',          valeur: '0',   unite: 'date obligatoire', texte: "une année suffit, ou rien si personne ne s'en souvient" },
    { theme: 'Accès',          valeur: '1',   unite: 'code famille',     texte: 'à partager avec vos proches' },
  ];

  readonly piliers = [
    {
      icone: 'account_tree', titre: "L'arbre", image: 'landing/arbre.webp',
      points: ['Plusieurs unions par personne', 'Coépouses et enfants de chaque lit', 'Lieu de naissance et de résidence', 'Export GEDCOM'],
    },
    {
      icone: 'mic', titre: 'Les souvenirs', image: 'landing/stories.webp',
      points: ['La voix des aînés, enregistrée', 'Photos et vidéos de famille', 'Réactions et commentaires', 'Conservés dans les archives'],
    },
    {
      icone: 'event', titre: 'Les grands moments', image: 'landing/evenements.webp',
      points: ['Naissances, mariages, décès', 'Réussites et voyages', "Rappels d'anniversaire", "Frise remplie depuis l'arbre"],
    },
  ];

  readonly etapes = [
    { titre: "Créez l'espace",        texte: 'Un compte, le nom de la famille, et votre code est prêt.' },
    { titre: 'Ajoutez les premiers',  texte: 'Vous, vos parents, vos grands-parents. Les dates peuvent attendre.' },
    { titre: 'Partagez le code',      texte: 'Oncles, tantes et cousins vous rejoignent où qu\'ils soient.' },
    { titre: 'Faites parler les aînés', texte: 'Chaque récit reste attaché à la mémoire de la famille.' },
  ];

  readonly roles = [
    { icone: 'admin_panel_settings', titre: 'Administrateur', texte: "gère l'espace et les rôles" },
    { icone: 'edit_note',            titre: 'Gestionnaire',   texte: "complète l'arbre" },
    { icone: 'groups',               titre: 'Membre',         texte: 'consulte et partage ses souvenirs' },
    { icone: 'visibility',           titre: 'Consultation',   texte: 'regarde, sans rien modifier' },
  ];

  readonly ecrans = [
    { image: 'landing/accueil.webp',    titre: "L'accueil",      texte: 'La famille et ses nouvelles, dès l\'ouverture.', alt: "Écran d'accueil de l'application" },
    { image: 'landing/arbre.webp',      titre: "L'arbre",        texte: 'Génération par génération, ou en graphe.',       alt: "Écran de l'arbre par générations" },
    { image: 'landing/stories.webp',    titre: 'Les stories',    texte: 'Récits, photos et voix de la famille.',          alt: 'Écran des stories familiales' },
    { image: 'landing/evenements.webp', titre: 'Les événements', texte: 'La frise des naissances et des unions.',         alt: 'Écran de la frise des événements' },
  ];

  /* ---- Tarifs ---- */
  plans: Plan[] = [];
  periode: Periode = 'mois';

  get offreAnnuelle(): boolean { return offreAnnuelleDisponible(this.plans); }
  get moisOfferts(): number { return moisOfferts(this.plans); }

  /* ---- FAQ ---- */
  faqs: { question: string; reponse: string; open: boolean }[] = [
    {
      question: "Qu'est-ce que Mam Buudu ?",
      reponse: "Mam Buudu est une plateforme de généalogie familiale qui vous permet de construire l'arbre de votre famille, de partager des stories et souvenirs et de suivre les événements marquants, depuis un ordinateur ou un téléphone.",
      open: true,
    },
    {
      question: 'Combien de membres puis-je ajouter gratuitement ?',
      reponse: "Le plan Gratuit permet de créer un arbre jusqu'à 50 membres, avec l'ensemble des fonctionnalités de base (stories, export, notifications d'anniversaires).",
      open: false,
    },
    {
      question: 'Mes données familiales sont-elles privées ?',
      reponse: "Oui. L'arbre de votre famille est privé par défaut et accessible uniquement aux membres que vous invitez. Vous gérez qui peut voir et modifier chaque information.",
      open: false,
    },
    {
      question: "Puis-je inviter les membres de ma famille ?",
      reponse: "Oui, chaque famille dispose d'un code unique à partager. Les membres invités rejoignent l'espace famille avec leur propre compte et un rôle adapté (gestionnaire ou membre).",
      open: false,
    },
    {
      question: 'Puis-je changer de plan à tout moment ?',
      reponse: "Oui, vous pouvez passer à un plan supérieur dès que votre famille grandit, directement depuis votre espace administrateur.",
      open: false,
    },
  ];

  get allFaqOpen(): boolean {
    return this.faqs.every(f => f.open);
  }

  toggleFaq(i: number): void {
    this.faqs[i].open = !this.faqs[i].open;
  }

  setAllFaq(open: boolean): void {
    this.faqs.forEach(f => f.open = open);
  }

  /** « /an » seulement si le montant affiché est bien annuel. */
  unitePrix(plan: Plan): string {
    return this.periode === 'annee' && plan.prixAnnuel ? '/an' : '/mois';
  }

  formatPrix(plan: Plan): string {
    if (plan.prix === 0) return 'Gratuit';
    return `${montantPlan(plan, this.periode).toLocaleString('fr-FR')} FCFA`;
  }

  navOpen = false;

  get isLoggedIn(): boolean { return this.auth.isLoggedIn(); }

  get dashboardRoute(): string {
    const role = this.auth.getUser()?.role ?? '';
    return role === 'admin' || role === 'gestionnaire' ? '/app/home' : '/famille';
  }

  get userName(): string {
    const u = this.auth.getUser();
    return u ? `${u.prenom} ${u.nom}` : '';
  }

  logout(): void {
    this.auth.logout();
  }

  ngOnInit(): void {
    this.onScroll();
    this.api.getPlans().pipe(catchError(() => of([]))).subscribe(plans => this.plans = plans);
  }
}
