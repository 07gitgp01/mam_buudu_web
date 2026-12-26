import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import {
  Personne, getInitiales, extractAnnee, estVivant,
  getNomComplet, getAgeLabel, getPhotoUrl,
} from '../../models/personne.model';
import { Union } from '../../models/union.model';
import { compterGenerations } from '../../models/generations';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { forkJoin, of } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { ajouterBandeauLogo } from '../../shared/logo-export';
import { ToastService } from '../../core/toast.service';

/** Branche d'union pour une personne polygame */
export interface UnionBranch {
  union: Union;
  partner?: Personne;
  children: TreeNode[];
}

/** Statut d'une union */
export type UnionStatus = 'active' | 'divorced' | 'widowed';

export type ArbreViewMode = 'arbre' | 'ancetres' | 'eventail' | 'liste';
export type ListeSortField = 'nom' | 'naissance' | 'deces';

/** Nœud récursif de la vue Ancêtres (pedigree) — personne peut être null (ancêtre inconnu) */
export interface AncestorNode {
  personne: Personne | null;
  generation: number;
  pere: AncestorNode | null;
  mere: AncestorNode | null;
}

/** Un secteur de la vue Éventail, prêt à être dessiné en SVG */
export interface FanWedge {
  personne: Personne | null;
  generation: number;
  path: string;
  labelX: number;
  labelY: number;
  fontSize: number;
}

/** Nœud récursif de l'arbre */
export interface TreeNode {
  type: 'union' | 'solo' | 'multi'; // 'multi' = plusieurs unions
  p1: Personne;
  p2?: Personne;
  union?: Union;
  isRoot: boolean;
  children: TreeNode[];
  // Uniquement pour type === 'multi'
  unions?: UnionBranch[];
}

@Component({
  selector: 'app-tree',
  templateUrl: './tree.component.html',
  styleUrl: './tree.component.scss',
  standalone: false,
})
export class TreeComponent implements OnInit, OnDestroy {
  loading = true;
  erreur: string | null = null;
  treeRoots: TreeNode[] = [];

  @ViewChild('treeVisual', { static: false }) treeVisual?: ElementRef<HTMLElement>;
  @ViewChild('treeCanvas', { static: false }) treeCanvas?: ElementRef<HTMLElement>;

  getInitiales  = getInitiales;
  extractAnnee  = extractAnnee;
  estVivant     = estVivant;
  getNomComplet = getNomComplet;
  getAgeLabel   = getAgeLabel;
  getPhotoUrl   = getPhotoUrl;

  // ── Données brutes ───────────────────────────────────────────────────────
  private allPersonnes: Personne[] = [];
  private allUnions:    Union[]    = [];

  // ── Stats ────────────────────────────────────────────────────────────────
  get totalPersonnes(): number { return this.allPersonnes.length; }
  totalGenerations = 0;

  trackByNode(_: number, node: TreeNode): string { return node.p1.id; }
  trackByPersonneId(_: number, p: Personne): string { return p.id; }
  trackByBranch(_: number, branch: UnionBranch): string { return branch.union?.id ?? branch.partner?.id ?? String(_); }

  /** Construit l'arbre affiché et compte ses générations. */
  private afficherArbre(personnes: Personne[], unions: Union[]): void {
    this.treeRoots        = this.buildTree(personnes, unions);
    this.totalGenerations = compterGenerations(personnes, unions);
    this.actualiserAncetres();
  }

  // ── Sélecteur de vue (Arbre / Ancêtres / Éventail / Liste) ──────────────
  viewMode: ArbreViewMode = 'arbre';

  setViewMode(mode: ArbreViewMode): void {
    this.viewMode = mode;
    if ((mode === 'ancetres' || mode === 'eventail') && !this.ancetresRoot) {
      this.initAncetresRoot();
    }
  }

  arbreMirror = false;

  toggleArbreMirror(): void {
    this.arbreMirror = !this.arbreMirror;
  }

  // ── Vue Liste ────────────────────────────────────────────────────────────
  listeSearch = '';
  listeSortField: ListeSortField = 'nom';
  listeSortAsc = true;

  get listePersonnes(): Personne[] {
    const q = this.listeSearch.toLowerCase().trim();
    let list = q
      ? this.allPersonnes.filter(p => getNomComplet(p).toLowerCase().includes(q))
      : this.allPersonnes.slice();

    const dir = this.listeSortAsc ? 1 : -1;
    list = list.sort((a, b) => {
      if (this.listeSortField === 'nom') {
        return getNomComplet(a).localeCompare(getNomComplet(b)) * dir;
      }
      const va = this.listeSortField === 'naissance' ? a.dateNaissance : a.dateDeces;
      const vb = this.listeSortField === 'naissance' ? b.dateNaissance : b.dateDeces;
      if (!va && !vb) return 0;
      if (!va) return 1;
      if (!vb) return -1;
      return va.localeCompare(vb) * dir;
    });
    return list;
  }

  setListeSort(field: ListeSortField): void {
    if (this.listeSortField === field) {
      this.listeSortAsc = !this.listeSortAsc;
    } else {
      this.listeSortField = field;
      this.listeSortAsc = true;
    }
  }

  // ── Vue Ancêtres (pedigree horizontal) ──────────────────────────────────
  readonly ancetresMaxGenOptions = [3, 4, 5, 6];
  ancetresMaxGen = 5;
  ancetresRootId = '';
  ancetresRoot: AncestorNode | null = null;
  showAncetresPicker = false;
  ancetresSearchQuery = '';
  ancetresMirror = false;

  toggleAncetresMirror(): void {
    this.ancetresMirror = !this.ancetresMirror;
  }

  get ancetresCandidates(): Personne[] {
    const q = this.ancetresSearchQuery.toLowerCase().trim();
    const list = q
      ? this.allPersonnes.filter(p => getNomComplet(p).toLowerCase().includes(q))
      : this.allPersonnes;
    return list.slice(0, 30);
  }

  /** Sans personne liée au compte : celle dont l'ascendance connue remonte le plus loin. */
  private ascendanceLaPlusLongue(): string {
    const parents = new Map<string, string[]>();
    for (const u of this.allUnions) {
      for (const f of u.filiations) {
        if (!parents.has(f.enfantId)) parents.set(f.enfantId, u.participants.map(p => p.personneId));
      }
    }
    const remontee = (id: string, chemin: Set<string>): number => {
      if (chemin.has(id)) return 0; // boucle dans les données
      const suite = new Set(chemin).add(id);
      return Math.max(0, ...(parents.get(id) ?? []).map(p => 1 + remontee(p, suite)));
    };
    let meilleur = '';
    let record = -1;
    for (const p of this.allPersonnes) {
      const n = remontee(p.id, new Set());
      if (n > record) { record = n; meilleur = p.id; }
    }
    return meilleur;
  }

  private initAncetresRoot(): void {
    const linkedId = this.auth.getUser()?.personneId;
    const defaultPerson = (linkedId && this.allPersonnes.some(p => p.id === linkedId))
      ? linkedId
      : this.ascendanceLaPlusLongue();
    this.setAncetresRoot(defaultPerson ? this.allPersonnes.find(p => p.id === defaultPerson) ?? null : null);
  }

  setAncetresRoot(p: Personne | null): void {
    this.ancetresRootId      = p?.id ?? '';
    this.showAncetresPicker  = false;
    this.ancetresSearchQuery = '';
    this.ancetresRoot        = p ? this.buildAncestorNode(p.id, 0) : null;
    this.rebuildFan();
  }

  setAncetresMaxGen(gen: number): void {
    this.ancetresMaxGen = gen;
    if (this.ancetresRootId) {
      this.ancetresRoot = this.buildAncestorNode(this.ancetresRootId, 0);
    }
    this.rebuildFan();
  }

  private findParentUnion(personId: string): Union | undefined {
    return this.allUnions.find(u => u.filiations.some(f => f.enfantId === personId));
  }

  private buildAncestorNode(personId: string | null, generation: number): AncestorNode {
    const empty: AncestorNode = { personne: null, generation, pere: null, mere: null };
    if (!personId) return empty;
    const personne = this.allPersonnes.find(p => p.id === personId) ?? null;
    if (!personne || generation >= this.ancetresMaxGen) {
      return { personne, generation, pere: null, mere: null };
    }

    const union = this.findParentUnion(personId);
    let pereId: string | null = null;
    let mereId: string | null = null;
    if (union) {
      for (const part of union.participants) {
        const parent = this.allPersonnes.find(p => p.id === part.personneId);
        if (!parent) continue;
        if (parent.sexe === 'M' && !pereId) pereId = parent.id;
        else if (parent.sexe === 'F' && !mereId) mereId = parent.id;
      }
      // Sexe non renseigné : le parent restant prend la place libre, dans l'ordre
      for (const part of union.participants) {
        if (part.personneId === pereId || part.personneId === mereId) continue;
        if (!pereId) pereId = part.personneId;
        else if (!mereId) mereId = part.personneId;
      }
    }

    return {
      personne, generation,
      pere: this.buildAncestorNode(pereId, generation + 1),
      mere: this.buildAncestorNode(mereId, generation + 1),
    };
  }

  trackByAncestor(_: number, node: AncestorNode): string { return node.personne?.id ?? `empty-${node.generation}-${_}`; }

  // ── Vue Éventail (fan chart) ────────────────────────────────────────────
  readonly fanRootRadius = 55;
  readonly fanRingWidth  = 68;
  fanWedges: FanWedge[] = [];
  eventailMirror = false;

  toggleEventailMirror(): void {
    this.eventailMirror = !this.eventailMirror;
  }

  /** Rayon utile : s'arrête à la dernière génération affichée. */
  get fanRadius(): number {
    const generations = Math.max(1, ...this.fanWedges.map(w => w.generation));
    return this.fanRootRadius + generations * this.fanRingWidth;
  }

  get fanViewBox(): string {
    const r = this.fanRadius + 20;
    return `${-r} ${-r} ${r * 2} ${r + this.fanRootRadius + 10}`; // la racine dépasse sous l'axe
  }

  trackByWedge(_: number, w: FanWedge): string { return w.personne?.id ?? `wedge-${w.generation}-${_}`; }

  private rebuildFan(): void {
    this.fanWedges = [];
    if (!this.ancetresRoot) return;
    this.collectFanWedges(this.ancetresRoot.pere, 180, 270);
    this.collectFanWedges(this.ancetresRoot.mere, 270, 360);
  }

  private collectFanWedges(node: AncestorNode | null, angleStart: number, angleEnd: number): void {
    if (!node) return;
    const innerR = this.fanRootRadius + (node.generation - 1) * this.fanRingWidth;
    const outerR = innerR + this.fanRingWidth;
    const mid    = (angleStart + angleEnd) / 2;
    const midR   = (innerR + outerR) / 2;
    const label  = this.polarToPoint(midR, mid);

    this.fanWedges.push({
      personne:   node.personne,
      generation: node.generation,
      path:       this.describeFanSector(innerR, outerR, angleStart, angleEnd),
      labelX:     label.x,
      labelY:     label.y,
      fontSize:   Math.max(8, 13 - node.generation * 1.4),
    });

    if (node.personne) {
      this.collectFanWedges(node.pere, angleStart, mid);
      this.collectFanWedges(node.mere, mid, angleEnd);
    }
  }

  private polarToPoint(r: number, angleDeg: number): { x: number; y: number } {
    const rad = (angleDeg * Math.PI) / 180;
    return { x: r * Math.cos(rad), y: r * Math.sin(rad) };
  }

  private describeFanSector(innerR: number, outerR: number, angleStart: number, angleEnd: number): string {
    const outerStart = this.polarToPoint(outerR, angleStart);
    const outerEnd    = this.polarToPoint(outerR, angleEnd);
    const innerEnd    = this.polarToPoint(innerR, angleEnd);
    const innerStart  = this.polarToPoint(innerR, angleStart);
    const largeArc = (angleEnd - angleStart) > 180 ? 1 : 0;
    return [
      `M ${outerStart.x} ${outerStart.y}`,
      `A ${outerR} ${outerR} 0 ${largeArc} 1 ${outerEnd.x} ${outerEnd.y}`,
      `L ${innerEnd.x} ${innerEnd.y}`,
      `A ${innerR} ${innerR} 0 ${largeArc} 0 ${innerStart.x} ${innerStart.y}`,
      'Z',
    ].join(' ');
  }

  /** Après un (re)chargement : garde la personne choisie et reconstruit ses ancêtres. */
  private actualiserAncetres(): void {
    if (this.ancetresRootId) {
      this.setAncetresMaxGen(this.ancetresMaxGen);
    } else if (this.viewMode === 'ancetres' || this.viewMode === 'eventail') {
      this.initAncetresRoot();
    }
  }

  // ── Sélection de racine ──────────────────────────────────────────────────
  rootPersonId   = '';
  rootPersonName = '';
  showRootPicker = false;
  rootSearchQuery = '';

  get rootCandidates(): Personne[] {
    const q = this.rootSearchQuery.toLowerCase().trim();
    const list = q
      ? this.allPersonnes.filter(p => getNomComplet(p).toLowerCase().includes(q))
      : this.allPersonnes;
    return list.slice(0, 30);
  }

  // ── Canvas transform ─────────────────────────────────────────────────────
  scale = 1;
  readonly minScale = 0.3;
  readonly maxScale = 2.5;
  translateX = 0;
  translateY = 0;
  isDragging = false;
  private dragMoved = false;
  private dragOrigin = { x: 0, y: 0 };
  private startTranslate = { x: 0, y: 0 };
  private captureTarget: HTMLElement | null = null;
  private captureId = 0;

  // ── Panneau détail ───────────────────────────────────────────────────────
  selectedPerson: Personne | null = null;
  showDetail = false;
  failedPhotos = new Set<string>();

  // ── Quick-add (raccourcis arbre) ─────────────────────────────────────────
  showQuickAdd     = false;
  quickAddMode: 'child' | 'partner' | null = null;
  quickAddTarget: TreeNode | null  = null;
  quickAddUnionId: string | null   = null; // union cible pour les enfants
  quickAddTab: 'select' | 'create' = 'select';
  quickAddSearch   = '';
  quickAddSelected = '';
  quickAddSaving   = false;
  quickAddErreur: string | null = null;
  quickCreateForm  = { prenoms: '', nomNaissance: '', nomUsage: '', sexe: 'M', dateNaissance: '' };

  // ── Mode kiosque ─────────────────────────────────────────────────────────
  isKiosk = false;
  exporting = false;

  // ── Tooltip ──────────────────────────────────────────────────────────────
  hoveredPerson: Personne | null = null;
  tooltipX = 0;
  tooltipY = 0;
  private tooltipHideTimer: any = null;

  private readonly onDocPointerOver = (e: PointerEvent): void => {
    if (!this.hoveredPerson) return;
    if (!(e.target as HTMLElement).closest('.ts-person, .ts-solo-card')) {
      this.clearTooltip();
    }
  };

  constructor(private api: ApiService, private toast: ToastService, private auth: AuthService) {}

  ngOnInit(): void {
    document.addEventListener('pointerover', this.onDocPointerOver, { passive: true });
    this.reload();
  }

  private reload(): void {
    this.loading = true;
    this.erreur = '';
    forkJoin({ personnes: this.api.getPersonnes(), unions: this.api.getUnions() }).subscribe({
      next: ({ personnes, unions }) => {
        this.allPersonnes = personnes;
        this.allUnions    = unions;
        this.afficherArbre(personnes, unions);
        this.loading      = false;
      },
      error: () => {
        this.erreur  = 'Impossible de charger l\'arbre.';
        this.loading = false;
      },
    });
  }

  /* ===== Import GEDCOM ===== */
  importing = false;

  onGedcomFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // permet de resélectionner le même fichier ensuite
    if (!file || this.importing) return;

    this.importing = true;
    this.api.importGedcom(file).subscribe({
      next: (res) => {
        this.importing = false;
        this.toast.success(`Import réussi : ${res.personnesCreees} personne(s) et ${res.unionsCreees} union(s) créées.`);
        this.reload();
      },
      // Pas de toast d'erreur ici : l'intercepteur HTTP global en affiche déjà un
      // automatiquement avec le message renvoyé par le backend.
      error: () => { this.importing = false; },
    });
  }

  ngOnDestroy(): void {
    document.removeEventListener('pointerover', this.onDocPointerOver);
    clearTimeout(this.tooltipHideTimer);
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Construction récursive de l'arbre
  // ══════════════════════════════════════════════════════════════════════════

  buildTree(personnes: Personne[], unions: Union[]): TreeNode[] {
    const childIds      = new Set(unions.flatMap(u => u.filiations.map(f => f.enfantId)));
    const placedPersons = new Set<string>();
    const placedUnions  = new Set<string>();

    const buildNode = (pid: string): TreeNode | null => {
      if (placedPersons.has(pid)) return null;
      const person = personnes.find(p => p.id === pid);
      if (!person) return null;
      placedPersons.add(pid);

      // Toutes les unions non encore placées pour cette personne
      const myUnions = unions
        .filter(u => !placedUnions.has(u.id) && u.participants.some(pt => pt.personneId === pid))
        .sort((a, b) => (extractAnnee(a.dateDebut) ?? 0) - (extractAnnee(b.dateDebut) ?? 0));

      // ── Cas 1 : aucune union → solo ──────────────────────────────────────
      if (myUnions.length === 0) {
        return { type: 'solo', p1: person, isRoot: !childIds.has(pid), children: [], unions: [] };
      }

      // ── Cas 2 : une seule union → comportement classique ─────────────────
      if (myUnions.length === 1) {
        const u = myUnions[0];
        placedUnions.add(u.id);
        const partnerPart = u.participants.filter(pt => pt.personneId !== pid)
          .sort((a, b) => (a.ordre ?? 1) - (b.ordre ?? 1))[0];
        let partner: Personne | undefined;
        if (partnerPart && !placedPersons.has(partnerPart.personneId)) {
          partner = personnes.find(p => p.id === partnerPart.personneId);
          if (partner) placedPersons.add(partner.id);
        }
        const children = u.filiations.map(f => buildNode(f.enfantId)).filter((n): n is TreeNode => n !== null);
        return { type: 'union', p1: person, p2: partner, union: u, isRoot: !childIds.has(pid), children };
      }

      // ── Cas 3 : plusieurs unions → nœud multi ────────────────────────────
      const unionBranches: UnionBranch[] = myUnions.map(u => {
        placedUnions.add(u.id);
        const partnerPart = u.participants.filter(pt => pt.personneId !== pid)
          .sort((a, b) => (a.ordre ?? 1) - (b.ordre ?? 1))[0];
        let partner: Personne | undefined;
        if (partnerPart && !placedPersons.has(partnerPart.personneId)) {
          partner = personnes.find(p => p.id === partnerPart.personneId);
          if (partner) placedPersons.add(partner.id);
        }
        const children = u.filiations.map(f => buildNode(f.enfantId)).filter((n): n is TreeNode => n !== null);
        return { union: u, partner, children };
      });

      return { type: 'multi', p1: person, isRoot: !childIds.has(pid), children: [], unions: unionBranches };
    };

    // Candidats racines = non-enfants dont AUCUN partenaire n'est lui-même un enfant.
    // Si le partenaire d'une personne est un enfant (ex. TENE TENE dont le partenaire
    // POKO est enfant de KOUMA), cette personne sera ajoutée automatiquement comme
    // partenaire lors de la construction du sous-arbre de KOUMA.
    const rootCandidates = personnes.filter(p => {
      if (childIds.has(p.id)) return false; // est lui-même un enfant → pas racine

      // Vérifier si l'un de ses partenaires (dans n'importe quelle union) est un enfant
      const hasChildPartner = unions.some(u =>
        u.participants.some(pt => pt.personneId === p.id) &&
        u.participants.some(pt => pt.personneId !== p.id && childIds.has(pt.personneId))
      );
      // Si un partenaire est enfant, cette personne sera prise en charge comme partenaire
      return !hasChildPartner;
    });

    // Vérification LAZY : sauter les candidats déjà placés comme partenaires.
    const roots: TreeNode[] = [];
    for (const p of rootCandidates) {
      if (placedPersons.has(p.id)) continue;
      const node = buildNode(p.id);
      if (node) roots.push(node);
    }
    return roots;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Sélection de racine
  // ══════════════════════════════════════════════════════════════════════════

  setRoot(p: Personne | null): void {
    this.rootPersonId    = p?.id ?? '';
    this.rootPersonName  = p ? getNomComplet(p) : '';
    this.showRootPicker  = false;
    this.rootSearchQuery = '';
    this.resetView();
    if (!p) {
      this.afficherArbre(this.allPersonnes, this.allUnions);
    } else {
      const sub = this.extractSubtree(p.id);
      this.afficherArbre(sub.personnes, sub.unions);
    }
  }

  private extractSubtree(personId: string): { personnes: Personne[], unions: Union[] } {
    const inclPersonIds = new Set<string>();
    const inclUnionIds  = new Set<string>();
    const queue = [personId];
    while (queue.length) {
      const pid = queue.pop()!;
      if (inclPersonIds.has(pid)) continue;
      inclPersonIds.add(pid);
      for (const union of this.allUnions) {
        if (inclUnionIds.has(union.id)) continue;
        if (!union.participants.some(p => p.personneId === pid)) continue;
        inclUnionIds.add(union.id);
        union.participants.forEach(p => inclPersonIds.add(p.personneId));
        union.filiations.forEach(f => { if (!inclPersonIds.has(f.enfantId)) queue.push(f.enfantId); });
      }
    }
    return {
      personnes: this.allPersonnes.filter(p => inclPersonIds.has(p.id)),
      unions:    this.allUnions.filter(u => inclUnionIds.has(u.id)),
    };
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Helpers template
  // ══════════════════════════════════════════════════════════════════════════
  // Quick-add — raccourcis depuis l'arbre
  // ══════════════════════════════════════════════════════════════════════════

  openQuickAdd(node: TreeNode, mode: 'child' | 'partner', unionId: string | null, event: Event): void {
    event.stopPropagation();
    this.clearTooltip();
    this.quickAddTarget   = node;
    this.quickAddMode     = mode;
    this.quickAddUnionId  = unionId;
    this.quickAddTab      = 'select';
    this.quickAddSearch   = '';
    this.quickAddSelected = '';
    this.quickCreateForm  = {
      prenoms: '', nomNaissance: '', nomUsage: '',
      sexe: mode === 'partner' ? (node.p1.sexe === 'M' ? 'F' : 'M') : 'M',
      dateNaissance: '',
    };
    this.quickAddErreur = null;
    this.showQuickAdd = true;
  }

  closeQuickAdd(): void {
    this.showQuickAdd = false; this.quickAddTarget = null;
    this.quickAddMode = null; this.quickAddSelected = '';
    this.quickAddErreur = null;
  }

  get quickAddPersonnes(): Personne[] {
    if (!this.quickAddTarget || !this.quickAddMode) return [];
    const q = this.quickAddSearch.toLowerCase().trim();
    const excluded = new Set<string>();

    if (this.quickAddMode === 'child' && this.quickAddUnionId) {
      const u = this.allUnions.find(u => u.id === this.quickAddUnionId);
      if (u) {
        u.participants.forEach(p => excluded.add(p.personneId));
        u.filiations.forEach(f => excluded.add(f.enfantId));
      }
    } else if (this.quickAddMode === 'partner') {
      excluded.add(this.quickAddTarget.p1.id);
      if (this.quickAddTarget.p2) excluded.add(this.quickAddTarget.p2.id);
    }

    return this.allPersonnes.filter(p => {
      if (excluded.has(p.id)) return false;
      return !q || getNomComplet(p).toLowerCase().includes(q);
    });
  }

  saveQuickAdd(): void {
    if (this.quickAddSaving || !this.quickAddTarget || !this.quickAddMode) return;

    if (this.quickAddTab === 'select' && !this.quickAddSelected) {
      this.quickAddErreur = 'Sélectionnez un membre.';
      return;
    }
    if (this.quickAddTab === 'create' && (!this.quickCreateForm.prenoms.trim() || !this.quickCreateForm.nomNaissance.trim())) {
      this.quickAddErreur = 'Le prénom et le nom de naissance sont requis.';
      return;
    }
    this.quickAddErreur = null;
    this.quickAddSaving = true;

    const personObs = this.quickAddTab === 'select'
      ? of({ id: this.quickAddSelected } as Personne)
      : this.api.createPersonne({
          prenoms:      this.quickCreateForm.prenoms,
          nomNaissance: this.quickCreateForm.nomNaissance,
          nomUsage:     this.quickCreateForm.nomUsage || undefined,
          sexe:         this.quickCreateForm.sexe as 'M' | 'F',
          dateNaissance: this.quickCreateForm.dateNaissance || null,
        });

    const target = this.quickAddTarget;
    const mode   = this.quickAddMode;
    const uid    = this.quickAddUnionId;

    personObs.pipe(
      switchMap(person => mode === 'child' && uid
        ? this.api.addEnfantToUnion(uid, person.id)
        : this.api.createUnion({ type: 'mariage', parentIds: [target.p1.id, person.id] })
      ),
      switchMap(() => forkJoin({ personnes: this.api.getPersonnes(), unions: this.api.getUnions() }))
    ).subscribe({
      next: ({ personnes, unions }) => {
        this.allPersonnes = personnes;
        this.allUnions    = unions;
        const sub = this.rootPersonId ? this.extractSubtree(this.rootPersonId) : { personnes, unions };
        this.afficherArbre(sub.personnes, sub.unions);
        this.quickAddSaving = false;
        this.closeQuickAdd();
      },
      error: (err) => {
        this.quickAddSaving = false;
        this.quickAddErreur = err?.error?.error ?? "Erreur lors de l'ajout.";
      },
    });
  }

  // ══════════════════════════════════════════════════════════════════════════

  get treeTransform(): string {
    const mirror = this.arbreMirror ? ' translateY(100%) scaleY(-1)' : '';
    return `translate(${this.translateX}px, ${this.translateY}px) scale(${this.scale})${mirror}`;
  }

  typeLabel(type: string | null): string {
    const map: Record<string, string> = {
      mariage: 'Mariage', pacs: 'PACS', union_libre: 'Union libre',
      fiancailles: 'Fiançailles', adoption: 'Adoption', polygamie: 'Polygamie',
    };
    return map[type ?? ''] ?? type ?? '';
  }

  yearLabel(p: Personne): string {
    const n = extractAnnee(p.dateNaissance);
    if (!n) return '';
    if (!estVivant(p)) return `${n} – ${extractAnnee(p.dateDeces) ?? '?'}`;
    return `${n} – présent`;
  }

  /** Demi-largeur approximative d'un nœud pour le calcul de la barre horizontale. */
  barInset(node: TreeNode): number {
    return (node.type === 'union' || node.type === 'multi') ? 155 : 70;
  }

  // ── Statut d'une union (pour affichage polygamie / divorce / veuvage) ───
  unionStatus(br: UnionBranch): UnionStatus {
    if (!br.union.dateFin) return 'active';
    if (br.partner && !estVivant(br.partner)) return 'widowed';
    return 'divorced';
  }

  unionHeartIcon(br: UnionBranch): string {
    return this.unionStatus(br) === 'divorced' ? 'heart_broken' : 'favorite';
  }

  unionStatusLabel(br: UnionBranch): string {
    const s = this.unionStatus(br);
    if (s === 'divorced') return 'Divorcé(e)';
    if (s === 'widowed')  return 'Veuf/Veuve';
    return '';
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Détail & tooltip
  // ══════════════════════════════════════════════════════════════════════════

  openDetail(p: Personne): void {
    if (this.dragMoved) return;
    this.selectedPerson = p;
    this.showDetail = true;
  }

  closeDetail(): void { this.showDetail = false; this.selectedPerson = null; }

  onPhotoError(id: string): void { this.failedPhotos.add(id); }

  showTooltip(p: Personne, event: MouseEvent): void {
    if (this.isDragging || this.dragMoved) return;
    clearTimeout(this.tooltipHideTimer);
    this.hoveredPerson = p;
    this.repositionTooltip(event);
  }

  moveTooltip(event: MouseEvent): void {
    if (!this.hoveredPerson || this.isDragging || this.dragMoved) return;
    this.repositionTooltip(event);
  }

  hideTooltip(): void { this.tooltipHideTimer = setTimeout(() => { this.hoveredPerson = null; }, 80); }

  clearTooltip(): void { clearTimeout(this.tooltipHideTimer); this.hoveredPerson = null; }

  private repositionTooltip(event: MouseEvent): void {
    const tw = 240;
    this.tooltipX = event.clientX + 14 + tw > window.innerWidth ? event.clientX - tw - 14 : event.clientX + 14;
    this.tooltipY = event.clientY - 10;
  }

  tooltipAge(p: Personne): string {
    const n = extractAnnee(p.dateNaissance);
    if (!n) return '';
    if (!estVivant(p)) {
      const d = extractAnnee(p.dateDeces);
      return `${n} – ${d ?? '?'}${d ? '  ('+(d-n)+' ans)' : ''}`;
    }
    return `${n} – présent  (${new Date().getFullYear() - n} ans)`;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Zoom / Drag / Kiosque / Export
  // ══════════════════════════════════════════════════════════════════════════

  zoomIn(): void  { this.zoomAtCenter(this.scale + 0.15); }
  zoomOut(): void { this.zoomAtCenter(this.scale - 0.15); }

  resetView(): void {
    this.scale = 1;
    this.translateX = 0;
    this.translateY = 0;
  }

  private zoomAtCenter(newScale: number): void {
    const canvas = this.treeCanvas?.nativeElement;
    if (!canvas) { this.updateScale(newScale); return; }
    const rect = canvas.getBoundingClientRect();
    this.applyZoom(newScale, rect.width / 2, rect.height / 2);
  }

  private applyZoom(newScale: number, originX: number, originY: number): void {
    const clamped = Math.max(this.minScale, Math.min(this.maxScale, Number(newScale.toFixed(2))));
    const ratio   = clamped / this.scale;
    this.translateX = originX - ratio * (originX - this.translateX);
    this.translateY = originY - ratio * (originY - this.translateY);
    this.scale = clamped;
  }

  private updateScale(newScale: number): void {
    this.scale = Math.max(this.minScale, Math.min(this.maxScale, Number(newScale.toFixed(2))));
  }

  onWheel(event: WheelEvent): void {
    if (!event.ctrlKey) return;
    event.preventDefault();
    const canvas = this.treeCanvas?.nativeElement;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      this.applyZoom(this.scale - event.deltaY * 0.001, event.clientX - rect.left, event.clientY - rect.top);
    } else {
      this.updateScale(this.scale - event.deltaY * 0.001);
    }
  }

  startDrag(event: PointerEvent): void {
    if (event.button !== 0) return;
    this.clearTooltip();
    this.isDragging     = true;
    this.dragMoved      = false;
    this.dragOrigin     = { x: event.clientX, y: event.clientY };
    this.startTranslate = { x: this.translateX, y: this.translateY };
    this.captureTarget  = event.currentTarget as HTMLElement;
    this.captureId      = event.pointerId;
  }

  drag(event: PointerEvent): void {
    if (!this.isDragging) return;
    const dx = event.clientX - this.dragOrigin.x;
    const dy = event.clientY - this.dragOrigin.y;
    if (!this.dragMoved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
      this.dragMoved = true;
      try { this.captureTarget?.setPointerCapture(this.captureId); } catch {}
    }
    this.translateX = this.startTranslate.x + dx;
    this.translateY = this.startTranslate.y + dy;
  }

  endDrag(event: PointerEvent): void {
    if (!this.isDragging) return;
    this.isDragging = false;
    if (this.dragMoved) {
      try { this.captureTarget?.releasePointerCapture(this.captureId); } catch {}
    }
    this.captureTarget = null;
    setTimeout(() => { this.dragMoved = false; }, 50);
  }

  toggleKiosk(): void {
    if (!this.isKiosk) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      this.isKiosk = true;
    } else {
      document.exitFullscreen?.().catch(() => {});
      this.isKiosk = false;
    }
  }

  async exportTree(): Promise<void> {
    if (!this.treeVisual || this.exporting) return;
    this.exporting = true;
    try {
      const arbre = await html2canvas(this.treeVisual.nativeElement, {
        backgroundColor: '#F0F4FF', scale: 2, useCORS: true, logging: false,
      });
      const canvas = ajouterBandeauLogo(arbre, '#F0F4FF', 2);
      canvas.toBlob(blob => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        Object.assign(document.createElement('a'), { href: url, download: 'arbre-familial.png' }).click();
        URL.revokeObjectURL(url);
      }, 'image/png');
    } finally { this.exporting = false; }
  }

  async exportTreePdf(): Promise<void> {
    if (!this.treeVisual || this.exporting) return;
    this.exporting = true;
    try {
      const arbre   = await html2canvas(this.treeVisual.nativeElement, { backgroundColor: '#F0F4FF', scale: 2, useCORS: true, logging: false });
      const canvas  = ajouterBandeauLogo(arbre, '#F0F4FF', 2);
      const imgData = canvas.toDataURL('image/png');
      const pdf     = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pw = pdf.internal.pageSize.getWidth();
      const ph = pdf.internal.pageSize.getHeight();
      const m  = 10;
      const pdfW = pw - m * 2;
      const pdfH = Math.min((pdf.getImageProperties(imgData).height * pdfW) / pdf.getImageProperties(imgData).width, ph - m * 2);
      pdf.addImage(imgData, 'PNG', m, m, pdfW, pdfH);
      pdf.save('arbre-familial.pdf');
    } finally { this.exporting = false; }
  }
}
