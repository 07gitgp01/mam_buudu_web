import { AfterViewInit, Component, ElementRef, NgZone, OnInit, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService, AuthUser } from '../../services/auth.service';
import { GoogleIdentityService } from '../../core/google/google-identity.service';

/** Champs qui ne servent pas quand on s'inscrit avec Google. */
const CHAMPS_HORS_GOOGLE = ['contact', 'password', 'questionSecrete', 'reponseSecrete'];

/** Lit le profil affichable d'un ID token Google (l'API, elle, vérifie la signature). */
function lireProfilGoogle(credential: string): { email: string; prenom: string; nom: string } | null {
  try {
    const b64 = credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(b64).split('').map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''),
    );
    const p = JSON.parse(json);
    return { email: p.email ?? '', prenom: p.given_name ?? p.name ?? '', nom: p.family_name ?? '' };
  } catch {
    return null;
  }
}

@Component({
  selector: 'app-register',
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss',
  standalone: false,
})
export class RegisterComponent implements OnInit, AfterViewInit {
  form: FormGroup;

  contactType: 'email' | 'tel' = 'email';
  loading      = false;
  errorMsg     = '';
  showPassword = false;

  @ViewChild('googleBtn') googleBtn?: ElementRef<HTMLElement>;
  googleEnabled = false;
  googleProfile: { email: string; prenom: string; nom: string } | null = null;
  private googleCredential = '';

  readonly questions = [
    'Quel est le prénom de votre mère ?',
    'Quel est le nom de votre ville natale ?',
    "Quel est le nom de votre animal de compagnie d'enfance ?",
    "Quel est le prénom de votre meilleur(e) ami(e) d'enfance ?",
    'Quel est le nom de votre école primaire ?',
  ];

  constructor(
    private fb:     FormBuilder,
    private auth:   AuthService,
    private router: Router,
    private route:  ActivatedRoute,
    private google: GoogleIdentityService,
    private zone:   NgZone,
  ) {
    this.googleEnabled = this.google.enabled;
    this.form = this.fb.group({
      contact:         ['', [Validators.required, Validators.email]],
      nomFamille:      ['', [Validators.required, Validators.minLength(2)]],
      prenom:          ['', Validators.required],
      nom:             ['', Validators.required],
      password:        ['', [Validators.required, Validators.minLength(8)]],
      questionSecrete: ['', Validators.required],
      reponseSecrete:  ['', [Validators.required, Validators.minLength(2)]],
    });
  }

  get f() { return this.form.controls; }

  ngOnInit(): void {
    // Arrivée depuis la page de connexion : « aucun compte, créer un espace avec Google ».
    if (this.route.snapshot.queryParamMap.get('google')) {
      const pending = this.auth.takeGooglePending();
      if (pending) this.utiliserGoogle(pending.credential, pending);
    }
  }

  ngAfterViewInit(): void {
    this.afficherBoutonGoogle();
  }

  private afficherBoutonGoogle(): void {
    if (!this.googleEnabled || this.googleProfile) return;
    // Le bouton est dans un @if : on attend qu'il soit rendu.
    setTimeout(() => {
      if (!this.googleBtn) return;
      this.google
        .renderButton(this.googleBtn.nativeElement, (cred) => this.zone.run(() => this.utiliserGoogle(cred)), 'signup_with')
        .catch(() => this.zone.run(() => (this.googleEnabled = false)));
    });
  }

  private utiliserGoogle(credential: string, profil?: { email: string; prenom: string; nom: string }): void {
    const p = profil ?? lireProfilGoogle(credential);
    if (!p) { this.errorMsg = 'Réponse Google illisible. Réessayez.'; return; }
    this.googleCredential = credential;
    this.googleProfile = p;
    this.errorMsg = '';
    for (const c of CHAMPS_HORS_GOOGLE) this.form.get(c)!.disable();
    this.form.patchValue({
      prenom: this.form.value.prenom || p.prenom,
      nom:    this.form.value.nom    || p.nom,
    });
  }

  quitterGoogle(): void {
    this.googleCredential = '';
    this.googleProfile = null;
    for (const c of CHAMPS_HORS_GOOGLE) this.form.get(c)!.enable();
    this.afficherBoutonGoogle();
  }

  private redirectAfterLogin(user: AuthUser): void {
    const role = user.role;
    this.router.navigate([role === 'admin' || role === 'gestionnaire' ? '/app/home' : '/famille']);
  }

  private submitGoogle(): void {
    const { nomFamille, prenom, nom } = this.form.getRawValue();
    this.auth.registerWithGoogle({ credential: this.googleCredential, nomFamille, prenom, nom }).subscribe({
      next: () => this.router.navigate(['/app/home']),
      error: (err) => {
        // Le compte existe déjà : on connecte simplement l'utilisateur.
        if (err?.error?.code === 'GOOGLE_ACCOUNT_EXISTS') {
          this.auth.loginWithGoogle(this.googleCredential).subscribe({
            next: (res) => {
              if ('token' in res) this.redirectAfterLogin(res.user);
              else this.router.navigate(['/auth/login']);
            },
            error: (e) => {
              this.errorMsg = e?.error?.error ?? 'Un compte existe déjà avec cet e-mail.';
              this.loading = false;
            },
          });
          return;
        }
        this.errorMsg = err?.error?.error ?? 'Une erreur est survenue. Veuillez réessayer.';
        this.loading  = false;
      },
    });
  }

  setContactType(type: 'email' | 'tel'): void {
    if (type === this.contactType) return;
    this.contactType = type;
    this.errorMsg    = '';
    const ctrl = this.form.get('contact')!;
    ctrl.reset('');
    ctrl.setValidators(
      type === 'email'
        ? [Validators.required, Validators.email]
        : [Validators.required, Validators.pattern(/^[+0-9][\d\s\-()+]{6,20}$/)]
    );
    ctrl.updateValueAndValidity();
  }

  submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    this.loading  = true;
    this.errorMsg = '';

    if (this.googleProfile) { this.submitGoogle(); return; }

    const isEmail = this.contactType === 'email';
    const { contact, nomFamille, prenom, nom, password, questionSecrete, reponseSecrete } = this.form.value;

    const payload = {
      nomFamille, prenom, nom, password, questionSecrete, reponseSecrete,
      email:     isEmail ? contact : undefined,
      telephone: !isEmail ? contact : undefined,
    };

    this.auth.register(payload).subscribe({
      next: () => this.router.navigate(['/app/home']),
      error: (err) => {
        this.errorMsg = err?.error?.error ?? 'Une erreur est survenue. Veuillez réessayer.';
        this.loading  = false;
      },
    });
  }

  get passwordStrength(): { level: number; label: string; color: string } {
    const pwd = this.form.get('password')?.value ?? '';
    if (!pwd) return { level: 0, label: '', color: '' };
    let score = 0;
    if (pwd.length >= 8) score++;
    if (/[A-Z]/.test(pwd)) score++;
    if (/[0-9]/.test(pwd)) score++;
    if (/[^A-Za-z0-9]/.test(pwd)) score++;
    if (score <= 1) return { level: 1, label: 'Faible',  color: '#EF4444' };
    if (score === 2) return { level: 2, label: 'Moyen',   color: '#F59E0B' };
    if (score === 3) return { level: 3, label: 'Bon',     color: '#10B981' };
    return                { level: 4, label: 'Fort',     color: '#059669' };
  }

  get familleCodePreview(): string {
    const nom = this.form.get('nomFamille')?.value ?? '';
    if (!nom || nom.trim().length < 2) return '';
    const clean = nom.trim().toUpperCase().replace(/\s+/g, '-').replace(/[^A-Z0-9-]/g, '');
    return `${clean}-${new Date().getFullYear()}`;
  }
}
