import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from './auth.service';
import { API_BASE_URL } from '../core/api.config';

describe('AuthService', () => {
  let service: AuthService;
  let ctrl: HttpTestingController;
  const url = `${API_BASE_URL}/api/auth/login`;
  const reply = {
    token: 'jwt', famille: { id: 'f', nom: 'F', codeUnique: 'ABC123' },
    user: { id: 'u', nom: 'N', prenom: 'P', role: 'membre', hasCompletedProfile: true },
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AuthService);
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { ctrl.verify(); localStorage.clear(); });

  const login = (identifiant: string) => {
    service.login({ familleCode: 'ABC123', identifiant, password: 'motdepasse1' }).subscribe();
    const req = ctrl.expectOne(url);
    const body = req.request.body;
    req.flush(reply);
    return body;
  };

  it("envoie l'identifiant comme email s'il contient @", () => {
    expect(login(' awa@test.dev ')).toEqual({ familleCode: 'ABC123', password: 'motdepasse1', email: 'awa@test.dev' });
  });

  it('reconnaît un numéro de téléphone', () => {
    expect(login('+22670123456').telephone).toBe('+22670123456');
    expect(login('70 12 34 56').telephone).toBe('70 12 34 56');
  });

  it("utilise username sinon (lien lecture seule, ex. 'sawadogo')", () => {
    expect(login('sawadogo').username).toBe('sawadogo');
  });

  it('conserve token et utilisateur après connexion, et les efface à la déconnexion', () => {
    login('awa@test.dev');
    expect(service.isLoggedIn()).toBeTrue();
    expect(service.getUser()?.role).toBe('membre');
    service.logout();
    expect(service.isLoggedIn()).toBeFalse();
    expect(service.getUser()).toBeNull();
    expect(localStorage.getItem('mb_user')).toBeNull();
  });

  it("ne garde rien si la connexion échoue", () => {
    service.login({ familleCode: 'ABC123', identifiant: 'x@y.z', password: 'bad' }).subscribe({ error: () => {} });
    ctrl.expectOne(url).flush({ error: 'Identifiant ou mot de passe incorrect' }, { status: 401, statusText: 'U' });
    expect(service.isLoggedIn()).toBeFalse();
  });
});
