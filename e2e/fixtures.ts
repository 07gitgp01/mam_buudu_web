import { test as base, expect, Page } from '@playwright/test';
import { readFileSync } from 'fs';
import { join } from 'path';
import { API_URL, PROD_API, Seed } from './api';

export const seed: Seed = JSON.parse(readFileSync(join(__dirname, '.seed.json'), 'utf8'));

/**
 * Avec `ng serve`, le web appelle /api en relatif (proxy → localhost:3000).
 * Filet de sécurité : si un build de prod est testé, ses appels vers l'API
 * de prod sont redirigés vers l'API locale, pour ne JAMAIS toucher la prod.
 * Toute erreur 5xx de l'API pendant un test le fait échouer.
 */
export const test = base.extend<{ serverErrors: string[] }>({
  context: async ({ context }, use) => {
    await context.route(`${PROD_API}/**`, async route => {
      const url = route.request().url().replace(PROD_API, API_URL);
      const response = await route.fetch({ url });
      await route.fulfill({ response });
    });
    await use(context);
  },
  serverErrors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('response', r => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });
    await use(errors);
    expect(errors, 'erreurs serveur pendant le test').toEqual([]);
  }, { auto: true }],
});
export { expect };

/** Ouvre l'app déjà connecté (évite de repasser par /login, limité en débit). */
export async function loginAs(page: Page, session: { token: string; user: object }, path: string): Promise<void> {
  await page.addInitScript(([token, user]) => {
    localStorage.setItem('mb_token', token as string);
    localStorage.setItem('mb_user', JSON.stringify(user));
  }, [session.token, session.user] as const);
  await page.goto(path);
}

/** Session « lecture seule » telle que la stocke le web après connexion. */
export function viewonlySession(token: string) {
  return { token, user: { id: 'viewonly', nom: seed.famille.nom, prenom: 'Accès', role: 'viewonly', hasCompletedProfile: true } };
}
