import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { ToastService } from './toast.service';

// Routes qui gèrent déjà leur propre affichage d'erreur en ligne (formulaires
// auth avec `errorMsg` dédié) — un toast en plus ferait doublon.
const SILENT_PREFIXES = ['/api/auth/'];

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const toast = inject(ToastService);
  const auth = inject(AuthService);
  const router = inject(Router);

  return next(req).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse) {
        const isSilent = SILENT_PREFIXES.some(p => req.url.includes(p));

        // Session expirée ou invalide (token de 30 jours, mot de passe lecture
        // seule régénéré…) : on déconnecte et on renvoie vers la bonne page de
        // connexion, au lieu de laisser l'utilisateur sur des pages vides.
        // Le superadmin a sa propre session (sa_token) : non concerné.
        if (err.status === 401 && !isSilent && !req.url.includes('/api/superadmin') && auth.isLoggedIn()) {
          const role = auth.getUser()?.role;
          auth.logout();
          toast.error('Votre session a expiré. Reconnectez-vous.');
          if (role === 'viewonly') {
            router.navigate(['/auth/login'], { queryParams: { mode: 'viewonly' } });
          } else {
            router.navigate(['/auth/login']);
          }
          return throwError(() => err);
        }

        if (!isSilent) {
          const backendMessage = (err.error as { error?: string } | null)?.error;
          const message = backendMessage
            || (err.status === 0 ? 'Connexion au serveur impossible. Vérifiez votre réseau.' : 'Une erreur est survenue. Réessayez.');
          toast.error(message);
        }
      }
      return throwError(() => err);
    }),
  );
};
