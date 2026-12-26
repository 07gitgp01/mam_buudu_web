import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService, AuthUser } from '../../services/auth.service';

export interface Country { iso: string; name: string; dial: string; }

export const COUNTRIES: Country[] = [
  { iso: 'bf', name: 'Burkina Faso', dial: '+226' },
  { iso: 'ml', name: 'Mali',         dial: '+223' },
  { iso: 'ne', name: 'Niger',        dial: '+227' },
  { iso: 'ga', name: 'Gabon',        dial: '+241' },
  { iso: 'ca', name: 'Canada',       dial: '+1'   },
];

type LoginTab = 'email' | 'telephone' | 'username';
type LoginMode = 'membre' | 'viewonly';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
  standalone: false,
})
export class LoginComponent implements OnInit {
  form: FormGroup;
  loading = false;
  errorMsg = '';
  showPassword = false;

  loginMode: LoginMode = 'membre';
  activeTab: LoginTab = 'email';
  countries = COUNTRIES;
  selectedCountry: Country = COUNTRIES[0];
  showCountryPicker = false;
  countrySearch = '';
  localPhone = '';

  constructor(
    private fb: FormBuilder,
    private auth: AuthService,
    private router: Router,
    private route: ActivatedRoute,
  ) {
    this.form = this.fb.group({
      familleCode: ['', Validators.required],
      identifiant: ['', Validators.required],
      password:    ['', [Validators.required, Validators.minLength(6)]],
    });
  }

  ngOnInit(): void {
    if (this.route.snapshot.queryParamMap.get('mode') === 'viewonly') {
      this.setMode('viewonly');
    }
  }

  get f() { return this.form.controls; }

  get filteredCountries(): Country[] {
    const q = this.countrySearch.toLowerCase();
    return q ? this.countries.filter(c => c.name.toLowerCase().includes(q) || c.dial.includes(q)) : this.countries;
  }

  selectCountry(c: Country): void {
    this.selectedCountry = c;
    this.showCountryPicker = false;
    this.countrySearch = '';
    this.updatePhoneIdentifiant();
  }

  updatePhoneIdentifiant(): void {
    const full = `${this.selectedCountry.dial}${this.localPhone.replace(/^0/, '')}`;
    this.form.patchValue({ identifiant: full });
  }

  setTab(tab: LoginTab): void {
    this.activeTab = tab;
    this.form.patchValue({ identifiant: '' });
    this.localPhone = '';
  }

  setMode(mode: LoginMode): void {
    this.loginMode = mode;
    this.setTab(mode === 'viewonly' ? 'username' : 'email');
  }

  get tabPlaceholder(): string {
    return this.activeTab === 'email'    ? 'exemple@email.com'       :
           this.activeTab === 'username' ? 'ex : diallo.ibrahim'     : '';
  }

  get tabIcon(): string {
    return this.activeTab === 'email'    ? 'email'    :
           this.activeTab === 'username' ? 'badge'    : 'phone';
  }

  onGoogleLogin(user: AuthUser): void {
    this.redirectAfterLogin(user.role);
  }

  private redirectAfterLogin(role: string): void {
    if (role === 'admin' || role === 'gestionnaire') {
      this.router.navigate(['/app/home']);
    } else {
      this.router.navigate(['/famille']);
    }
  }

  submit(): void {
    if (this.activeTab === 'telephone') {
      this.updatePhoneIdentifiant();
    }
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.loading = true;
    this.errorMsg = '';
    this.auth.login(this.form.value).subscribe({
      next: () => this.redirectAfterLogin(this.auth.getUser()?.role ?? ''),
      error: (err) => {
        this.errorMsg = err?.error?.error ?? 'Identifiants incorrects.';
        this.loading = false;
      },
    });
  }
}
