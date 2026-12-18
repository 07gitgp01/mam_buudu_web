import { AfterViewInit, Component, ElementRef, EventEmitter, Input, NgZone, Output, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { AuthService, AuthUser } from '../../services/auth.service';
import { GoogleIdentityService } from './google-identity.service';

/**
 * Bloc « Continuer avec Google » réutilisable (connexion gestionnaire et espace famille).
 * - une seule famille → session ouverte directement ;
 * - plusieurs familles → l'utilisateur choisit ;
 * - aucun compte → proposition de créer un espace familial avec Google.
 */
@Component({
  selector: 'app-google-login',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="g-login" *ngIf="google.enabled">
      <div class="g-btn-wrap" [class.g-busy]="loading">
        <div #btn class="g-btn"></div>
        <span class="g-spinner" *ngIf="loading"></span>
      </div>

      <div class="g-choice" *ngIf="familles.length">
        <p>Vous êtes membre de plusieurs familles. Laquelle ouvrir ?</p>
        <button type="button" class="g-famille" *ngFor="let f of familles" (click)="choisir(f.codeUnique)" [disabled]="loading">
          <span class="material-icons-round">groups</span>
          <span class="g-famille-nom">{{ f.nom }}</span>
          <span class="g-famille-code">{{ f.codeUnique }}</span>
        </button>
      </div>

      <div class="g-msg" *ngIf="noAccountEmail">
        <span class="material-icons-round">info</span>
        <span>
          Aucun compte n'est lié à <strong>{{ noAccountEmail }}</strong>.
          Si un proche gère déjà votre famille, demandez-lui de vous ajouter avec cette adresse.
          <a (click)="creerEspace()" class="g-link">Créer un espace familial avec Google</a>
        </span>
      </div>

      <div class="g-msg g-error" *ngIf="errorMsg">
        <span class="material-icons-round">error_outline</span>
        <span>{{ errorMsg }}</span>
      </div>

      <div class="g-sep"><span>ou</span></div>
    </div>
  `,
  styles: [`
    .g-login { display: flex; flex-direction: column; gap: 12px; margin-bottom: 4px; }
    .g-btn-wrap { position: relative; display: flex; justify-content: center; min-height: 44px; }
    .g-btn-wrap.g-busy .g-btn { opacity: .5; pointer-events: none; }
    .g-btn { width: 100%; display: flex; justify-content: center; }
    .g-spinner { position: absolute; top: 50%; left: 50%; width: 20px; height: 20px; margin: -10px 0 0 -10px;
      border: 2px solid #CBD5E1; border-top-color: #15803D; border-radius: 50%; animation: g-spin .8s linear infinite; }
    @keyframes g-spin { to { transform: rotate(360deg); } }
    .g-choice { display: flex; flex-direction: column; gap: 8px; }
    .g-choice p { margin: 0; font-size: 13px; color: #475569; }
    .g-famille { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border: 1px solid #E2E8F0;
      border-radius: 12px; background: #fff; cursor: pointer; font: inherit; text-align: left; }
    .g-famille:hover { border-color: #15803D; background: #F0FDF4; }
    .g-famille .material-icons-round { color: #15803D; font-size: 20px; }
    .g-famille-nom { flex: 1; font-weight: 600; color: #0F172A; }
    .g-famille-code { font-size: 12px; color: #64748B; letter-spacing: .05em; }
    .g-msg { display: flex; gap: 8px; align-items: flex-start; padding: 10px 12px; border-radius: 10px;
      background: #F0FDF4; color: #14532D; font-size: 13px; line-height: 1.45; }
    .g-msg .material-icons-round { font-size: 18px; }
    .g-msg.g-error { background: #FEF2F2; color: #991B1B; }
    .g-link { display: block; margin-top: 6px; font-weight: 600; color: #15803D; cursor: pointer; text-decoration: underline; }
    .g-sep { display: flex; align-items: center; gap: 12px; color: #94A3B8; font-size: 12px; text-transform: uppercase; }
    .g-sep::before, .g-sep::after { content: ''; flex: 1; height: 1px; background: #E2E8F0; }
  `],
})
export class GoogleLoginComponent implements AfterViewInit {
  /** Code famille déjà saisi (optionnel) : utilisé si l'utilisateur a plusieurs familles. */
  @Input() familleCode = '';
  @Output() loggedIn = new EventEmitter<AuthUser>();

  @ViewChild('btn') btn?: ElementRef<HTMLElement>;

  loading = false;
  errorMsg = '';
  noAccountEmail = '';
  familles: { nom: string; codeUnique: string }[] = [];
  private credential = '';
  private pending: { email: string; prenom: string; nom: string } | null = null;

  constructor(
    public google: GoogleIdentityService,
    private auth: AuthService,
    private router: Router,
    private zone: NgZone,
  ) {}

  ngAfterViewInit(): void {
    if (!this.google.enabled || !this.btn) return;
    this.google
      .renderButton(this.btn.nativeElement, (cred) => this.zone.run(() => this.onCredential(cred)))
      .catch(() => this.zone.run(() => {
        this.errorMsg = 'La connexion avec Google est momentanément indisponible.';
      }));
  }

  private onCredential(credential: string): void {
    this.credential = credential;
    this.familles = [];
    this.noAccountEmail = '';
    this.send(this.familleCode);
  }

  choisir(code: string): void {
    this.send(code);
  }

  creerEspace(): void {
    if (!this.pending) return;
    this.auth.setGooglePending({ credential: this.credential, ...this.pending });
    this.router.navigate(['/auth/register'], { queryParams: { google: 1 } });
  }

  private send(familleCode?: string): void {
    this.loading = true;
    this.errorMsg = '';
    this.auth.loginWithGoogle(this.credential, familleCode).subscribe({
      next: (res) => {
        this.loading = false;
        if ('needsFamilleChoice' in res) {
          this.familles = res.familles;
          return;
        }
        this.familles = [];
        this.loggedIn.emit(res.user);
      },
      error: (err) => {
        this.loading = false;
        const body = err?.error ?? {};
        if (body.code === 'GOOGLE_NO_ACCOUNT') {
          this.pending = body.google ?? null;
          this.noAccountEmail = body.google?.email ?? '';
          return;
        }
        this.errorMsg = body.error ?? 'Connexion avec Google impossible. Réessayez.';
      },
    });
  }
}
