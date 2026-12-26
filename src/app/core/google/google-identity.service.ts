import { Injectable } from '@angular/core';
import { GOOGLE_CLIENT_ID } from '../api.config';

/* Types minimaux de Google Identity Services (https://accounts.google.com/gsi/client). */
interface GsiCredentialResponse { credential: string; }
interface GsiButtonOptions {
  type?: 'standard' | 'icon';
  theme?: 'outline' | 'filled_blue' | 'filled_black';
  size?: 'large' | 'medium' | 'small';
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  shape?: 'rectangular' | 'pill' | 'circle' | 'square';
  logo_alignment?: 'left' | 'center';
  width?: number;
  locale?: string;
}
interface GsiApi {
  initialize(cfg: {
    client_id: string;
    callback: (r: GsiCredentialResponse) => void;
    ux_mode?: 'popup' | 'redirect';
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    context?: 'signin' | 'signup' | 'use';
  }): void;
  renderButton(el: HTMLElement, opts: GsiButtonOptions): void;
  disableAutoSelect(): void;
}
declare global {
  interface Window { google?: { accounts: { id: GsiApi } } }
}

const GSI_SRC = 'https://accounts.google.com/gsi/client';

/**
 * Charge le script Google Identity Services une seule fois et affiche le bouton officiel
 * « Se connecter avec Google ». Le bouton renvoie un ID token (credential) que l'API vérifie.
 */
@Injectable({ providedIn: 'root' })
export class GoogleIdentityService {
  private loading?: Promise<GsiApi>;
  private onCredential?: (credential: string) => void;

  get enabled(): boolean {
    return !!GOOGLE_CLIENT_ID;
  }

  private load(): Promise<GsiApi> {
    if (this.loading) return this.loading;
    this.loading = new Promise<GsiApi>((resolve, reject) => {
      if (window.google?.accounts?.id) { resolve(window.google.accounts.id); return; }
      const script = document.createElement('script');
      script.src = GSI_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => window.google?.accounts?.id
        ? resolve(window.google.accounts.id)
        : reject(new Error('Google Identity Services indisponible'));
      script.onerror = () => { this.loading = undefined; reject(new Error('Impossible de charger Google')); };
      document.head.appendChild(script);
    }).then((gsi) => {
      gsi.initialize({
        client_id: GOOGLE_CLIENT_ID,
        ux_mode: 'popup',
        auto_select: false,
        cancel_on_tap_outside: true,
        // Un seul callback global : on le redirige vers le dernier bouton affiché.
        callback: (r) => this.onCredential?.(r.credential),
      });
      return gsi;
    });
    return this.loading;
  }

  async renderButton(
    el: HTMLElement,
    onCredential: (credential: string) => void,
    text: GsiButtonOptions['text'] = 'continue_with',
  ): Promise<void> {
    const gsi = await this.load();
    this.onCredential = onCredential;
    const width = Math.min(400, Math.max(200, Math.floor(el.parentElement?.clientWidth || el.clientWidth || 320)));
    gsi.renderButton(el, {
      type: 'standard', theme: 'outline', size: 'large', shape: 'pill',
      text, logo_alignment: 'center', width, locale: 'fr',
    });
  }

  /** À appeler à la déconnexion pour éviter une reconnexion automatique silencieuse. */
  disableAutoSelect(): void {
    window.google?.accounts?.id?.disableAutoSelect();
  }
}
