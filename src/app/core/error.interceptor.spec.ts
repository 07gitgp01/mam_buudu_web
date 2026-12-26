import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { errorInterceptor } from './error.interceptor';
import { ToastService } from './toast.service';
import { AuthService } from '../services/auth.service';

describe('errorInterceptor', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;
  let toast: jasmine.SpyObj<ToastService>;
  let router: jasmine.SpyObj<Router>;

  function loginAs(role: string): void {
    localStorage.setItem('mb_token', 't');
    localStorage.setItem('mb_user', JSON.stringify({ id: 'u', nom: 'N', prenom: 'P', role, hasCompletedProfile: true }));
  }

  beforeEach(() => {
    localStorage.clear();
    toast = jasmine.createSpyObj('ToastService', ['error']);
    router = jasmine.createSpyObj('Router', ['navigate']);
  });
  afterEach(() => { ctrl.verify(); localStorage.clear(); });

  function setup(): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
        { provide: Router, useValue: router },
      ],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
  }

  it("affiche le message d'erreur de l'API", () => {
    setup();
    http.get('/api/personnes').subscribe({ error: () => {} });
    ctrl.expectOne('/api/personnes').flush({ error: 'Personne introuvable' }, { status: 404, statusText: 'NF' });
    expect(toast.error).toHaveBeenCalledWith('Personne introuvable');
  });

  it('reste silencieux sur les routes /api/auth/ (erreur affichée dans le formulaire)', () => {
    setup();
    http.post('/api/auth/login', {}).subscribe({ error: () => {} });
    ctrl.expectOne('/api/auth/login').flush({ error: 'x' }, { status: 401, statusText: 'U' });
    expect(toast.error).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('message réseau quand le serveur est injoignable', () => {
    setup();
    http.get('/api/unions').subscribe({ error: () => {} });
    ctrl.expectOne('/api/unions').error(new ProgressEvent('error'), { status: 0 });
    expect(toast.error).toHaveBeenCalledWith(jasmine.stringContaining('Connexion au serveur impossible'));
  });

  it('401 : déconnecte un gestionnaire et le renvoie vers /auth/login', () => {
    loginAs('gestionnaire');
    setup();
    http.get('/api/personnes').subscribe({ error: () => {} });
    ctrl.expectOne('/api/personnes').flush({ error: 'Token expiré ou invalide' }, { status: 401, statusText: 'U' });
    expect(TestBed.inject(AuthService).isLoggedIn()).toBeFalse();
    expect(router.navigate).toHaveBeenCalledWith(['/auth/login']);
  });

  it("401 : renvoie le lien lecture seule vers l'accès invité", () => {
    loginAs('viewonly');
    setup();
    http.get('/api/personnes').subscribe({ error: () => {} });
    ctrl.expectOne('/api/personnes').flush({}, { status: 401, statusText: 'U' });
    expect(router.navigate).toHaveBeenCalledWith(['/auth/login'], { queryParams: { mode: 'viewonly' } });
  });

  it('401 sur une route superadmin : ne touche pas à la session famille', () => {
    loginAs('admin');
    setup();
    http.get('/api/superadmin/stats').subscribe({ error: () => {} });
    ctrl.expectOne('/api/superadmin/stats').flush({}, { status: 401, statusText: 'U' });
    expect(TestBed.inject(AuthService).isLoggedIn()).toBeTrue();
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
