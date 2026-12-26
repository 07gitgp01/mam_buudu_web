import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';
import { authGuard } from './auth.guard';
import { clientGuard } from './client.guard';
import { roleGuard } from './role.guard';
import { AuthService } from '../services/auth.service';

describe('Guards de navigation', () => {
  let router: jasmine.SpyObj<Router>;
  const route = {} as ActivatedRouteSnapshot;
  const state = {} as RouterStateSnapshot;

  function loginAs(role: string | null): void {
    localStorage.clear();
    if (role) {
      localStorage.setItem('mb_token', 'token');
      localStorage.setItem('mb_user', JSON.stringify({ id: 'u', nom: 'N', prenom: 'P', role, hasCompletedProfile: true }));
    }
    router = jasmine.createSpyObj('Router', ['navigate']);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), { provide: Router, useValue: router }] });
    TestBed.inject(AuthService); // relit mb_user
  }

  const run = (guard: any) => TestBed.runInInjectionContext(() => guard(route, state));

  afterEach(() => localStorage.clear());

  describe('authGuard (espace gestionnaire)', () => {
    it('laisse passer un utilisateur connecté', () => {
      loginAs('admin');
      expect(run(authGuard)).toBeTrue();
    });
    it('renvoie vers /auth/login sans session', () => {
      loginAs(null);
      expect(run(authGuard)).toBeFalse();
      expect(router.navigate).toHaveBeenCalledWith(['/auth/login']);
    });
  });

  describe('clientGuard (espace famille)', () => {
    it('renvoie vers /famille/login sans session', () => {
      loginAs(null);
      expect(run(clientGuard)).toBeFalse();
      expect(router.navigate).toHaveBeenCalledWith(['/famille/login']);
    });
  });

  describe('roleGuard', () => {
    const gestion = roleGuard(['admin', 'gestionnaire']);
    const famille = roleGuard(['membre', 'viewonly']);

    for (const role of ['admin', 'gestionnaire']) {
      it(`${role} : accès à l'espace gestionnaire, renvoyé hors de l'espace famille`, () => {
        loginAs(role);
        expect(run(gestion)).toBeTrue();
        expect(run(famille)).toBeFalse();
        expect(router.navigate).toHaveBeenCalledWith(['/app/home']);
      });
    }

    for (const role of ['membre', 'viewonly']) {
      it(`${role} : accès à l'espace famille, renvoyé hors de l'espace gestionnaire`, () => {
        loginAs(role);
        expect(run(famille)).toBeTrue();
        expect(run(gestion)).toBeFalse();
        expect(router.navigate).toHaveBeenCalledWith(['/famille']);
      });
    }

    it('rôle inconnu : refusé', () => {
      loginAs('pirate');
      expect(run(gestion)).toBeFalse();
      expect(run(famille)).toBeFalse();
    });
  });
});
