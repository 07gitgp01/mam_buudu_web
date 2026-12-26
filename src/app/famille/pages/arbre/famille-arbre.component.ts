import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { forkJoin } from 'rxjs';
import {
  Personne, getInitiales, extractAnnee, estVivant,
  getNomComplet, getAgeLabel, getPhotoUrl,
} from '../../../models/personne.model';
import { Union } from '../../../models/union.model';
import { compterGenerations } from '../../../models/generations';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { ajouterBandeauLogo } from '../../../shared/logo-export';

export interface UnionBranch {
  union: Union;
  partner?: Personne;
  children: TreeNode[];
}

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
  type: 'union' | 'solo' | 'multi';
  p1: Personne;
  p2?: Personne;
  union?: Union;
  isRoot: boolean;
  children: TreeNode[];
  unions?: UnionBranch[];
}

@Component({
  selector: 'app-famille-arbre',
  templateUrl: './famille-arbre.component.html',
  styleUrl: './famille-arbre.component.scss',
  standalone: false,
})
export class FamilleArbreComponent implements OnInit, OnDestroy {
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

  get totalPersonnes(): number { return this._allPersonnes.length; }
  totalGenerations = 0;

  // ── Sélecteur de vue (Arbre / Liste) ────────────────────────────────────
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
      ? this._allPersonnes.filter(p => getNomComplet(p).toLowerCase().includes(q))
      : this._allPersonnes.slice();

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
      ? this._allPersonnes.filter(p => getNomComplet(p).toLowerCase().includes(q))
      : this._allPersonnes;
    return list.slice(0, 30);
  }

  /** Sans personne liée au compte : celle dont l'ascendance connue remonte le plus loin. */
  private ascendanceLaPlusLongue(): string {
    const parents = new Map<string, string[]>();
    for (const u of this._allUnions) {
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
    for (const p of this._allPersonnes) {
      const n = remontee(p.id, new Set());
      if (n > record) { record = n; meilleur = p.id; }
    }
    return meilleur;
  }

  private initAncetresRoot(): void {
    const linkedId = this.auth.getUser()?.personneId;
    const defaultPerson = (linkedId && this._allPersonnes.some(p => p.id === linkedId))
      ? linkedId
      : this.ascendanceLaPlusLongue();
    this.setAncetresRoot(defaultPerson ? this._allPersonnes.find(p => p.id === defaultPerson) ?? null : null);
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
    return this._allUnions.find(u => u.filiations.some(f => f.enfantId === personId));
  }

  private buildAncestorNode(personId: string | null, generation: number): AncestorNode {
    const empty: AncestorNode = { personne: null, generation, pere: null, mere: null };
    if (!personId) return empty;
    const personne = this._allPersonnes.find(p => p.id === personId) ?? null;
    if (!personne || generation >= this.ancetresMaxGen) {
      return { personne, generation, pere: null, mere: null };
    }

    const union = this.findParentUnion(personId);
    let pereId: string | null = null;
    let mereId: string | null = null;
    if (union) {
      for (const part of union.participants) {
        const parent = this._allPersonnes.find(p => p.id === part.personneId);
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

  trackByNode(_: number, node: TreeNode): string { return node.p1.id; }
  trackByBranch(_: number, branch: UnionBranch): string { return branch.union?.id ?? branch.partner?.id ?? String(_); }
  trackByPersonneId(_: number, p: Personne): string { return p.id; }

  private _allPersonnes: Personne[] = [];
  private _allUnions:    Union[]    = [];

  /** Après un (re)chargement : garde la personne choisie et reconstruit ses ancêtres. */
  private actualiserAncetres(): void {
    if (this.ancetresRootId) {
      this.setAncetresMaxGen(this.ancetresMaxGen);
    } else if (this.viewMode === 'ancetres' || this.viewMode === 'eventail') {
      this.initAncetresRoot();
    }
  }

  // ── Sélection de racine ──────────────────────────────────────────────────
  rootPersonId    = '';
  rootPersonName  = '';
  showRootPicker  = false;
  rootSearchQuery = '';

  get rootCandidates(): Personne[] {
    const q = this.rootSearchQuery.toLowerCase().trim();
    const list = q
      ? this._allPersonnes.filter(p => getNomComplet(p).toLowerCase().includes(q))
      : this._allPersonnes;
    return list.slice(0, 30);
  }

  setRoot(p: Personne | null): void {
    this.rootPersonId    = p?.id ?? '';
    this.rootPersonName  = p ? getNomComplet(p) : '';
    this.showRootPicker  = false;
    this.rootSearchQuery = '';
    this.resetView();
    if (!p) {
      this.afficherArbre(this._allPersonnes, this._allUnions);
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
      for (const union of this._allUnions) {
        if (inclUnionIds.has(union.id)) continue;
        if (!union.participants.some(p => p.personneId === pid)) continue;
        inclUnionIds.add(union.id);
        union.participants.forEach(p => inclPersonIds.add(p.personneId));
        union.filiations.forEach(f => { if (!inclPersonIds.has(f.enfantId)) queue.push(f.enfantId); });
      }
    }
    return {
      personnes: this._allPersonnes.filter(p => inclPersonIds.has(p.id)),
      unions:    this._allUnions.filter(u => inclUnionIds.has(u.id)),
    };
  }

  /** Construit l'arbre affiché et compte ses générations. */
  private afficherArbre(personnes: Personne[], unions: Union[]): void {
    this.treeRoots        = this.buildTree(personnes, unions);
    this.totalGenerations = compterGenerations(personnes, unions);
    this.actualiserAncetres();
  }

  // ── Canvas ───────────────────────────────────────────────────────────────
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

  // ── Détail ───────────────────────────────────────────────────────────────
  selectedPerson: Personne | null = null;
  showDetail = false;
  failedPhotos = new Set<string>();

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

  constructor(private api: ApiService, private auth: AuthService) {}

  ngOnInit(): void {
    document.addEventListener('pointerover', this.onDocPointerOver, { passive: true });
    forkJoin({ personnes: this.api.getPersonnes(), unions: this.api.getUnions() }).subscribe({
      next: ({ personnes, unions }) => {
        this._allPersonnes = personnes;
        this._allUnions    = unions;
        this.afficherArbre(personnes, unions);
        this.loading       = false;
      },
      error: () => {
        this.erreur  = 'Impossible de charger l\'arbre.';
        this.loading = false;
      },
    });
  }

  ngOnDestroy(): void {
    document.removeEventListener('pointerover', this.onDocPointerOver);
    clearTimeout(this.tooltipHideTimer);
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Construction récursive (même algorithme que tree.component.ts)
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

      const myUnions = unions
        .filter(u => !placedUnions.has(u.id) && u.participants.some(pt => pt.personneId === pid))
        .sort((a, b) => (extractAnnee(a.dateDebut) ?? 0) - (extractAnnee(b.dateDebut) ?? 0));

      if (myUnions.length === 0) {
        return { type: 'solo', p1: person, isRoot: !childIds.has(pid), children: [], unions: [] };
      }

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

      // Plusieurs unions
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

    // Candidats racines : non-enfants dont aucun partenaire n'est lui-même un enfant
    const rootCandidates = personnes.filter(p => {
      if (childIds.has(p.id)) return false;
      return !unions.some(u =>
        u.participants.some(pt => pt.personneId === p.id) &&
        u.participants.some(pt => pt.personneId !== p.id && childIds.has(pt.personneId))
      );
    });

    const roots: TreeNode[] = [];
    for (const p of rootCandidates) {
      if (placedPersons.has(p.id)) continue;
      const node = buildNode(p.id);
      if (node) roots.push(node);
    }
    return roots;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Helpers template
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

  barInset(node: TreeNode): number { return (node.type === 'union' || node.type === 'multi') ? 155 : 70; }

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

  openDetail(p: Personne): void { if (this.dragMoved) return; this.selectedPerson = p; this.showDetail = true; }
  closeDetail(): void { this.showDetail = false; this.selectedPerson = null; }
  onPhotoError(id: string): void { this.failedPhotos.add(id); }

  showTooltip(p: Personne, event: MouseEvent): void {
    if (this.isDragging || this.dragMoved) return;
    clearTimeout(this.tooltipHideTimer);
    this.hoveredPerson = p;
    const tw = 240;
    this.tooltipX = event.clientX + 14 + tw > window.innerWidth ? event.clientX - tw - 14 : event.clientX + 14;
    this.tooltipY = event.clientY - 10;
  }

  moveTooltip(event: MouseEvent): void {
    if (!this.hoveredPerson || this.isDragging || this.dragMoved) return;
    const tw = 240;
    this.tooltipX = event.clientX + 14 + tw > window.innerWidth ? event.clientX - tw - 14 : event.clientX + 14;
    this.tooltipY = event.clientY - 10;
  }

  hideTooltip(): void { this.tooltipHideTimer = setTimeout(() => { this.hoveredPerson = null; }, 80); }
  clearTooltip(): void { clearTimeout(this.tooltipHideTimer); this.hoveredPerson = null; }

  tooltipAge(p: Personne): string {
    const n = extractAnnee(p.dateNaissance);
    if (!n) return '';
    if (!estVivant(p)) {
      const d = extractAnnee(p.dateDeces);
      return `${n} – ${d ?? '?'}${d ? '  ('+(d-n)+' ans)' : ''}`;
    }
    return `${n} – présent  (${new Date().getFullYear() - n} ans)`;
  }

  // ── Zoom / Drag / Kiosque ─────────────────────────────────────────────────
  zoomIn(): void  { this.zoomAtCenter(this.scale + 0.15); }
  zoomOut(): void { this.zoomAtCenter(this.scale - 0.15); }

  resetView(): void { this.scale = 1; this.translateX = 0; this.translateY = 0; }

  private zoomAtCenter(newScale: number): void {
    const canvas = this.treeCanvas?.nativeElement;
    if (!canvas) { this.updateScale(newScale); return; }
    const rect = canvas.getBoundingClientRect();
    this.applyZoom(newScale, rect.width / 2, rect.height / 2);
  }

  private applyZoom(newScale: number, oX: number, oY: number): void {
    const c = Math.max(this.minScale, Math.min(this.maxScale, Number(newScale.toFixed(2))));
    const r = c / this.scale;
    this.translateX = oX - r * (oX - this.translateX);
    this.translateY = oY - r * (oY - this.translateY);
    this.scale = c;
  }

  private updateScale(n: number): void {
    this.scale = Math.max(this.minScale, Math.min(this.maxScale, Number(n.toFixed(2))));
  }

  onWheel(event: WheelEvent): void {
    if (!event.ctrlKey) return;
    event.preventDefault();
    const canvas = this.treeCanvas?.nativeElement;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      this.applyZoom(this.scale - event.deltaY * 0.001, event.clientX - rect.left, event.clientY - rect.top);
    } else { this.updateScale(this.scale - event.deltaY * 0.001); }
  }

  startDrag(event: PointerEvent): void {
    if (event.button !== 0) return;
    this.clearTooltip();
    this.isDragging = true; this.dragMoved = false;
    this.dragOrigin = { x: event.clientX, y: event.clientY };
    this.startTranslate = { x: this.translateX, y: this.translateY };
    this.captureTarget = event.currentTarget as HTMLElement;
    this.captureId = event.pointerId;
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
    if (this.dragMoved) try { this.captureTarget?.releasePointerCapture(this.captureId); } catch {}
    this.captureTarget = null;
    setTimeout(() => { this.dragMoved = false; }, 50);
  }

  toggleKiosk(): void {
    if (!this.isKiosk) { document.documentElement.requestFullscreen?.().catch(() => {}); this.isKiosk = true; }
    else { document.exitFullscreen?.().catch(() => {}); this.isKiosk = false; }
  }

  async exportPDF(): Promise<void> {
    if (!this.treeVisual || this.exporting) return;
    this.exporting = true;
    try {
      const h2c = (await import('html2canvas')).default;
      const { jsPDF } = await import('jspdf');
      const arbre   = await h2c(this.treeVisual.nativeElement, { backgroundColor: '#F5F3FF', scale: 1.5, useCORS: true });
      const canvas  = ajouterBandeauLogo(arbre, '#F5F3FF', 1.5);
      const imgData = canvas.toDataURL('image/jpeg', 0.85);
      const pdf     = new jsPDF({ orientation: canvas.width > canvas.height ? 'landscape' : 'portrait', unit: 'px', format: [canvas.width, canvas.height] });
      pdf.addImage(imgData, 'JPEG', 0, 0, canvas.width, canvas.height);
      pdf.save('arbre-familial.pdf');
    } finally { this.exporting = false; }
  }
}
