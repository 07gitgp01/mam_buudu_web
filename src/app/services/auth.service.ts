import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { API_BASE_URL } from '../core/api.config';

export interface LoginDto {
  familleCode: string;   // backend attend "familleCode"
  identifiant: string;   // champ legacy : email ou tel
  password: string;      // backend attend "password"
}

export interface RegisterDto {
  nomFamille:      string;
  prenom:          string;
  nom:             string;
  email:           string;
  password:        string;   // backend attend "password"
  questionSecrete: string;   // obligatoire à l'inscription
  reponseSecrete:  string;   // obligatoire à l'inscription
}

export interface AuthUser {
  id:                  string;
  email?:              string;
  telephone?:          string;
  nom:                 string;
  prenom:              string;
  role:                string;
  hasCompletedProfile: boolean;
  emailVerified?:      boolean;
  personneId?:         string | null;
}

export interface AuthFamille {
  id:         string;
  nom:        string;
  codeUnique: string;
}

interface AuthResponse {
  token:   string;
  user:    AuthUser;     // le backend répond "user" (pas "utilisateur")
  famille: AuthFamille;
}

/** Réponse de POST /api/auth/google : session ouverte, ou choix de famille à faire. */
export type GoogleLoginResponse =
  | AuthResponse
  | { needsFamilleChoice: true; familles: { nom: string; codeUnique: string }[] };

export interface GoogleRegisterDto {
  credential:  string;
  nomFamille:  string;
  prenom?:     string;
  nom?:        string;
  lieu?:       string;
}

/** Profil Google renvoyé par l'API quand aucun compte n'existe encore (code GOOGLE_NO_ACCOUNT). */
export interface GooglePendingSignup {
  credential: string;
  email:      string;
  prenom:     string;
  nom:        string;
}

const GOOGLE_PENDING_KEY = 'mb_google_pending';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private userSubject = new BehaviorSubject<AuthUser | null>(this.loadUser());
  user$ = this.userSubject.asObservable();

  constructor(private http: HttpClient) {}

  login(dto: LoginDto): Observable<AuthResponse> {
    const id = dto.identifiant.trim();
    const identKey =
      id.includes('@')                      ? 'email'     :
      /^[+\d][\d\s\-().]{6,}$/.test(id)    ? 'telephone' :
                                              'username';
    const body: Record<string, string> = {
      familleCode: dto.familleCode,
      password:    dto.password,
      [identKey]:  id,
    };
    return this.http
      .post<AuthResponse>(`${API_BASE_URL}/api/auth/login`, body)
      .pipe(tap((res) => this.save(res.token, res.user)));
  }

  register(dto: RegisterDto): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${API_BASE_URL}/api/auth/register`, dto)
      .pipe(tap((res) => this.save(res.token, res.user)));
  }

  /** Connexion avec Google : `credential` est l'ID token renvoyé par le bouton Google. */
  loginWithGoogle(credential: string, familleCode?: string): Observable<GoogleLoginResponse> {
    const body: Record<string, string> = { credential };
    if (familleCode?.trim()) body['familleCode'] = familleCode.trim();
    return this.http
      .post<GoogleLoginResponse>(`${API_BASE_URL}/api/auth/google`, body)
      .pipe(tap((res) => { if ('token' in res) this.save(res.token, res.user); }));
  }

  /** Création d'un espace familial à partir d'un compte Google. */
  registerWithGoogle(dto: GoogleRegisterDto): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${API_BASE_URL}/api/auth/google/register`, dto)
      .pipe(tap((res) => this.save(res.token, res.user)));
  }

  /** Garde le profil Google le temps de passer de la page de connexion à l'inscription. */
  setGooglePending(p: GooglePendingSignup | null): void {
    if (p) sessionStorage.setItem(GOOGLE_PENDING_KEY, JSON.stringify(p));
    else sessionStorage.removeItem(GOOGLE_PENDING_KEY);
  }

  takeGooglePending(): GooglePendingSignup | null {
    const raw = sessionStorage.getItem(GOOGLE_PENDING_KEY);
    sessionStorage.removeItem(GOOGLE_PENDING_KEY);
    return raw ? JSON.parse(raw) : null;
  }

  sendOtp(contact: string, type: 'email' | 'telephone'): Observable<{ message: string }> {
    const body = type === 'email' ? { email: contact } : { telephone: contact };
    return this.http.post<{ message: string }>(`${API_BASE_URL}/api/auth/send-otp`, body);
  }

  verifyOtp(contact: string, type: 'email' | 'telephone', code: string): Observable<{ registrationToken: string }> {
    const body = type === 'email' ? { email: contact, code } : { telephone: contact, code };
    return this.http.post<{ registrationToken: string }>(`${API_BASE_URL}/api/auth/verify-otp`, body);
  }

  forgotPassword(email: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${API_BASE_URL}/api/auth/forgot-password`, { email });
  }

  resetPassword(token: string, password: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${API_BASE_URL}/api/auth/reset-password`, { token, password });
  }

  sendVerificationEmail(): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${API_BASE_URL}/api/auth/send-verification-email`, {});
  }

  verifyEmail(token: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${API_BASE_URL}/api/auth/verify-email`, { token });
  }

  logout(): void {
    localStorage.removeItem('mb_token');
    localStorage.removeItem('mb_user');
    this.userSubject.next(null);
  }

  isLoggedIn(): boolean {
    return !!localStorage.getItem('mb_token');
  }

  getUser(): AuthUser | null {
    return this.userSubject.value;
  }

  /** Met à jour l'utilisateur stocké (ex. après modification du profil), sans toucher au token. */
  updateUser(user: AuthUser): void {
    localStorage.setItem('mb_user', JSON.stringify(user));
    this.userSubject.next(user);
  }

  private save(token: string, user: AuthUser): void {
    localStorage.setItem('mb_token', token);
    localStorage.setItem('mb_user', JSON.stringify(user));
    this.userSubject.next(user);
  }

  private loadUser(): AuthUser | null {
    const raw = localStorage.getItem('mb_user');
    return raw ? JSON.parse(raw) : null;
  }
}
