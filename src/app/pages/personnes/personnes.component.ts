import { Component, OnInit, NgZone } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Personne, Sexe, getInitiales, getAgeLabel, estVivant, getNomComplet, extractAnnee, getPhotoUrl } from '../../models/personne.model';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { Membre } from '../../models/plateforme.model';
import { catchError, of } from 'rxjs';

export const MOIS = [
  { val: '01', label: 'Janvier' },
  { val: '02', label: 'Février' },
  { val: '03', label: 'Mars' },
  { val: '04', label: 'Avril' },
  { val: '05', label: 'Mai' },
  { val: '06', label: 'Juin' },
  { val: '07', label: 'Juillet' },
  { val: '08', label: 'Août' },
  { val: '09', label: 'Septembre' },
  { val: '10', label: 'Octobre' },
  { val: '11', label: 'Novembre' },
  { val: '12', label: 'Décembre' },
];

export const SEXE_OPTIONS: { val: Sexe; label: string }[] = [
  { val: 'M',     label: 'Homme'  },
  { val: 'F',     label: 'Femme'  },
  { val: 'autre', label: 'Autre'  },
];

interface PersonneForm {
  prenoms: string;
  nomNaissance: string;
  nomUsage: string;
  sexe: Sexe | '';
  nais_annee: string;
  nais_mois: string;
  nais_jour: string;
  lieuNaissance: string;
  site: string;
  estDecede: boolean;
  deces_annee: string;
  deces_mois: string;
  deces_jour: string;
  lieuDeces: string;
  biographie: string;
  notes: string;
  visibilite: 'famille' | 'prive';
}

type Filtre = 'tous' | 'hommes' | 'femmes' | 'vivants' | 'decedes';

@Component({
  selector: 'app-personnes',
  templateUrl: './personnes.component.html',
  styleUrl: './personnes.component.scss',
  standalone: false,
})
export class PersonnesComponent implements OnInit {
  /* ---- Liste ---- */
  toutes: Personne[] = [];
  loading = true;
  erreur: string | null = null;
  searchQuery = '';
  filtreActif: Filtre = 'tous';

  filtres: { key: Filtre; label: string }[] = [
    { key: 'tous',    label: 'Tous'    },
    { key: 'hommes',  label: 'Hommes'  },
    { key: 'femmes',  label: 'Femmes'  },
    { key: 'vivants', label: 'Vivants' },
    { key: 'decedes', label: 'Décédés' },
  ];

  /* ---- Formulaire ---- */
  showForm = false;
  editTarget: Personne | null = null;
  form: PersonneForm = this.emptyForm();
  saving = false;
  formErreur: string | null = null;
  /** Erreurs de validation par champ (affichées sous chaque champ) */
  fieldErrors: Partial<Record<keyof PersonneForm, string>> = {};

  /* ---- Photo ---- */
  selectedFile: File | null = null;
  photoPreview: string | null = null;
  photoToDelete = false;
  failedPhotos = new Set<string>();

  onPhotoError(id: string): void { this.failedPhotos.add(id); }

  /* ---- Détail ---- */
  showDetail = false;
  detailTarget: Personne | null = null;

  /* ---- Album photos ---- */
  albumPhotos:    any[]    = [];
  albumLoading  = false;
  albumUploading = false;
  albumLightbox: any | null = null;
  albumUploadFile: File | null = null;
  albumUploadPreview: string | null = null;
  albumMeta = { caption: '', datePrise: '', lieuPrise: '' };

  /* ---- Vue ---- */
  viewMode: 'cards' | 'list' = 'cards';

  /* ---- Suppression ---- */
  showDeleteConfirm = false;
  deleteTarget: Personne | null = null;
  deleting = false;

  /* ---- Constantes exposées au template ---- */
  mois = MOIS;
  sexeOptions = SEXE_OPTIONS;
  currentYear = new Date().getFullYear();

  trackById(_: number, item: Personne): string { return item.id; }
  trackByPhotoId(_: number, item: any): string { return item.id; }

  /* ---- Helpers ---- */
  getInitiales  = getInitiales;
  getAgeLabel   = getAgeLabel;
  estVivant     = estVivant;
  getNomComplet = getNomComplet;
  getPhotoUrl   = getPhotoUrl;
  extractAnnee  = extractAnnee;

  /* ── Destinataires de la notification ── */
  membres: Membre[] = [];
  notifyUserIds: string[] | null = null;
  albumNotifyUserIds: string[] | null = null;

  constructor(private api: ApiService, private route: ActivatedRoute, private ngZone: NgZone, private auth: AuthService) {}

  ngOnInit(): void {
    this.loadPersonnes();
    this.api.getCurrentFamille().pipe(catchError(() => of(null))).subscribe(res => {
      if (res) this.membres = res.membres.filter(m => m.user.id !== this.auth.getUser()?.id);
    });
  }

  private loadPersonnes(): void {
    this.loading = true;
    this.failedPhotos.clear();
    this.api.getPersonnes().subscribe({
      next: (data) => {
        this.toutes = data;
        this.loading = false;

        const id = this.route.snapshot.queryParams['id'];
        if (id) {
          const found = this.toutes.find(p => String(p.id) === String(id));
          if (found) this.openDetail(found);
        }
      },
      error: ()     => { this.erreur = 'Impossible de charger les membres.'; this.loading = false; },
    });
  }

  get personnesFiltrees(): Personne[] {
    return this.toutes.filter((p) => {
      const q = this.searchQuery.toLowerCase();
      const nom = `${p.prenoms ?? ''} ${p.nomUsage ?? p.nomNaissance ?? ''}`.toLowerCase();
      const matchSearch = !q || nom.includes(q) || (p.lieuNaissance ?? '').toLowerCase().includes(q) || (p.site ?? '').toLowerCase().includes(q);
      const matchFiltre =
        this.filtreActif === 'tous'    ? true :
        this.filtreActif === 'hommes'  ? p.sexe === 'M' :
        this.filtreActif === 'femmes'  ? p.sexe === 'F' :
        this.filtreActif === 'vivants' ? estVivant(p) :
        this.filtreActif === 'decedes' ? !estVivant(p) : true;
      return matchSearch && matchFiltre;
    });
  }

  /* ===== Formulaire ===== */

  private emptyForm(): PersonneForm {
    return {
      prenoms: '', nomNaissance: '', nomUsage: '', sexe: 'M',
      nais_annee: '', nais_mois: '', nais_jour: '', lieuNaissance: '', site: '',
      estDecede: false,
      deces_annee: '', deces_mois: '', deces_jour: '', lieuDeces: '',
      biographie: '', notes: '',
      visibilite: 'famille',
    };
  }

  openCreate(): void {
    this.editTarget = null;
    this.form = this.emptyForm();
    this.selectedFile = null;
    this.photoPreview = null;
    this.photoToDelete = false;
    this.notifyUserIds = null;
    this.formErreur = null;
    this.fieldErrors = {};
    this.showForm = true;
  }

  openEdit(p: Personne, event?: Event): void {
    event?.stopPropagation();
    this.editTarget = p;
    const [ny, nm, nd] = this.splitDate(p.dateNaissance);
    const [dy, dm, dd] = this.splitDate(p.dateDeces);
    this.form = {
      prenoms:      p.prenoms      ?? '',
      nomNaissance: p.nomNaissance ?? '',
      nomUsage:     p.nomUsage     ?? '',
      sexe:         p.sexe         ?? 'M',
      nais_annee: ny, nais_mois: nm, nais_jour: nd,
      lieuNaissance: p.lieuNaissance ?? '',
      site: p.site ?? '',
      estDecede: !!p.dateDeces,
      deces_annee: dy, deces_mois: dm, deces_jour: dd,
      lieuDeces: p.lieuDeces ?? '',
      biographie: p.biographie ?? '',
      notes:      p.notes      ?? '',
      visibilite: p.visibilite ?? 'famille',
    };
    this.selectedFile = null;
    this.photoPreview = p.photoUrl;
    this.photoToDelete = false;
    this.formErreur = null;
    this.fieldErrors = {};
    this.showForm = true;
  }

  onFileSelect(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.selectedFile = file;
    this.photoToDelete = false;
    const reader = new FileReader();
    reader.onload = (e) => {
      this.ngZone.run(() => {
        this.photoPreview = e.target?.result as string;
      });
    };
    reader.readAsDataURL(file);
    input.value = '';
  }

  removeSelectedPhoto(): void {
    this.selectedFile = null;
    this.photoPreview = null;
    this.photoToDelete = !!this.editTarget?.photoUrl;
  }

  openDetail(p: Personne): void {
    this.detailTarget = p;
    this.showDetail = true;
    this.loadAlbum(p.id);
  }

  loadAlbum(personneId: string): void {
    this.albumPhotos  = [];
    this.albumLoading = true;
    this.api.getPhotos(personneId).subscribe({
      next:  photos => { this.albumPhotos = photos; this.albumLoading = false; },
      error: ()     => { this.albumLoading = false; },
    });
  }

  onAlbumFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.albumUploadFile = file;
    const reader = new FileReader();
    reader.onload = e => { this.albumUploadPreview = e.target?.result as string; };
    reader.readAsDataURL(file);
  }

  uploadAlbumPhoto(): void {
    if (!this.albumUploadFile || !this.detailTarget || this.albumUploading) return;
    this.albumUploading = true;
    this.api.uploadAlbumPhoto(this.detailTarget.id, this.albumUploadFile, {
      caption:   this.albumMeta.caption   || undefined,
      datePrise: this.albumMeta.datePrise || undefined,
      lieuPrise: this.albumMeta.lieuPrise || undefined,
      notifyUserIds: this.albumNotifyUserIds,
    }).subscribe({
      next: photo => {
        this.albumPhotos  = [photo, ...this.albumPhotos];
        this.albumUploading    = false;
        this.albumUploadFile   = null;
        this.albumUploadPreview = null;
        this.albumMeta = { caption: '', datePrise: '', lieuPrise: '' };
        this.albumNotifyUserIds = null;
      },
      error: () => { this.albumUploading = false; },
    });
  }

  cancelAlbumUpload(): void {
    this.albumUploadFile    = null;
    this.albumUploadPreview = null;
    this.albumMeta = { caption: '', datePrise: '', lieuPrise: '' };
  }

  deleteAlbumPhoto(photo: any): void {
    this.api.deleteAlbumPhoto(photo.id).subscribe({
      next: () => { this.albumPhotos = this.albumPhotos.filter(p => p.id !== photo.id); },
    });
  }

  confirmDelete(p: Personne, event?: Event): void {
    event?.stopPropagation();
    this.deleteTarget = p;
    this.showDeleteConfirm = true;
  }

  closeAll(): void {
    this.showForm = false;
    this.showDetail = false;
    this.showDeleteConfirm = false;
    this.editTarget = null;
    this.detailTarget = null;
    this.deleteTarget = null;
    this.deleteErreur = null;
  }

  savePersonne(): void {
    if (this.saving) return;

    if (!this.validateForm()) {
      this.formErreur = 'Merci de corriger les champs signalés en rouge.';
      return;
    }
    this.formErreur = null;
    this.fieldErrors = {};
    this.saving = true;

    const body = {
      prenoms:      this.form.prenoms      || null,
      nomNaissance: this.form.nomNaissance || null,
      nomUsage:     this.form.nomUsage     || null,
      sexe:         this.form.sexe         || null,
      dateNaissance: this.buildDateStr(this.form.nais_annee,  this.form.nais_mois,  this.form.nais_jour),
      lieuNaissance: this.form.lieuNaissance || null,
      site:          this.form.site.trim() || null,
      dateDeces:     this.form.estDecede
        ? this.buildDateStr(this.form.deces_annee, this.form.deces_mois, this.form.deces_jour)
        : null,
      lieuDeces:  this.form.estDecede ? (this.form.lieuDeces  || null) : null,
      biographie: this.form.biographie || null,
      notes:      this.form.notes      || null,
      visibilite: this.form.visibilite,
    };

    const obs = this.editTarget
      ? this.api.updatePersonne(this.editTarget.id, body)
      : this.api.createPersonne({ ...body, notifyUserIds: this.notifyUserIds });

    obs.subscribe({
      next: (saved) => {
        const finish = () => { this.saving = false; this.closeAll(); this.loadPersonnes(); };
        if (this.selectedFile) {
          this.api.uploadPhoto(saved.id, this.selectedFile).subscribe({ next: finish, error: finish });
        } else if (this.photoToDelete) {
          this.api.deletePhoto(saved.id).subscribe({ next: finish, error: finish });
        } else {
          finish();
        }
      },
      error: (err) => { this.saving = false; this.formErreur = err?.error?.error ?? 'Erreur lors de l\'enregistrement.'; },
    });
  }

  deleteErreur: string | null = null;

  deletePersonne(): void {
    if (!this.deleteTarget || this.deleting) return;
    this.deleting = true;
    this.deleteErreur = null;
    this.api.deletePersonne(this.deleteTarget.id).subscribe({
      next: () => {
        this.toutes = this.toutes.filter(p => p.id !== this.deleteTarget!.id);
        this.deleting = false;
        this.closeAll();
      },
      error: (err) => { this.deleting = false; this.deleteErreur = err?.error?.error ?? 'Erreur lors de la suppression.'; },
    });
  }

  /* ===== Utils ===== */

  /** Valide le formulaire et remplit fieldErrors. Retourne true si tout est valide. */
  validateForm(): boolean {
    const f = this.form;
    const e: Partial<Record<keyof PersonneForm, string>> = {};
    const str = (v: unknown) => (v ?? '').toString().trim();

    if (!str(f.prenoms))      e.prenoms = 'Le prénom est obligatoire.';
    if (!str(f.nomNaissance)) e.nomNaissance = 'Le nom de naissance est obligatoire.';

    const na = parseInt(str(f.nais_annee), 10);
    // Date de naissance facultative : aucune, année seule, année + mois, ou date complète.
    if (str(f.nais_annee) && (isNaN(na) || na < 1850 || na > this.currentYear))
      e.nais_annee = `Entre 1850 et ${this.currentYear}.`;
    if (str(f.nais_mois) && !str(f.nais_annee)) e.nais_annee = 'Indiquez l\'année pour préciser le mois.';
    const nj = parseInt(str(f.nais_jour), 10);
    if (str(f.nais_jour) && (isNaN(nj) || nj < 1 || nj > 31)) e.nais_jour = 'Entre 1 et 31.';
    else if (str(f.nais_jour) && !str(f.nais_mois)) e.nais_mois = 'Indiquez le mois pour préciser le jour.';

    if (f.estDecede && str(f.deces_annee)) {
      const da = parseInt(str(f.deces_annee), 10);
      if (isNaN(da) || da < 1850 || da > this.currentYear) e.deces_annee = `Entre 1850 et ${this.currentYear}.`;
      else if (!isNaN(na) && da < na) e.deces_annee = 'Antérieure à la naissance.';
      const dj = parseInt(str(f.deces_jour), 10);
      if (str(f.deces_jour) && (isNaN(dj) || dj < 1 || dj > 31)) e.deces_jour = 'Entre 1 et 31.';
    }
    if (f.estDecede) {
      if (str(f.deces_mois) && !str(f.deces_annee)) e.deces_annee = 'Indiquez l\'année pour préciser le mois.';
      if (str(f.deces_jour) && !str(f.deces_mois) && !e.deces_jour) e.deces_mois = 'Indiquez le mois pour préciser le jour.';
    }

    this.fieldErrors = e;
    return Object.keys(e).length === 0;
  }

  /** Efface l'erreur d'un champ dès que l'utilisateur le modifie */
  clearFieldError(field: keyof PersonneForm): void {
    if (this.fieldErrors[field]) {
      const { [field]: _, ...rest } = this.fieldErrors;
      this.fieldErrors = rest;
      if (Object.keys(rest).length === 0) this.formErreur = null;
    }
  }

  buildDateStr(annee: string, mois: string, jour: string): string | null {
    const a = (annee ?? '').toString().trim();
    const m = (mois  ?? '').toString().trim();
    const j = (jour  ?? '').toString().trim();
    if (!a) return null;
    if (!m) return a;
    if (!j) return `${a}-${m.padStart(2, '0')}`;
    return `${a}-${m.padStart(2, '0')}-${j.padStart(2, '0')}`;
  }

  private splitDate(dateStr: string | null): [string, string, string] {
    if (!dateStr) return ['', '', ''];
    const parts = dateStr.split('-');
    return [parts[0] ?? '', parts[1] ?? '', parts[2] ?? ''];
  }

  getSexeLabel(sexe: string | null): string {
    if (sexe === 'M') return 'Homme';
    if (sexe === 'F') return 'Femme';
    if (sexe === 'autre') return 'Autre';
    return 'N/A';
  }
}
