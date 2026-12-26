import { expect, loginAs, seed, test, viewonlySession } from './fixtures';
import { call } from './api';

let viewonlyToken: string;
test.beforeAll(async () => {
  const r = await call('/api/auth/login', { familleCode: seed.code, username: seed.viewonly.username, password: seed.viewonly.password });
  viewonlyToken = r.token;
});

// Espace famille en lecture seule (membres simples et lien de partage).
for (const role of ['membre', 'viewonly'] as const) {
  test.describe(`Espace famille (${role})`, () => {
    const session = () => (role === 'membre' ? seed.membre : viewonlySession(viewonlyToken));

    test("affiche les membres de l'arbre", async ({ page }) => {
      await loginAs(page, session(), '/famille/membres');
      await expect(page.getByText('Boukary').first()).toBeVisible();
      await expect(page.getByText('Fatimata').first()).toBeVisible();
    });

    test("n'offre aucune action de modification de l'arbre", async ({ page }) => {
      await loginAs(page, session(), '/famille/membres');
      await expect(page.getByText('Boukary').first()).toBeVisible();
      await expect(page.getByRole('button', { name: /Nouveau membre|Modifier|Supprimer/ })).toHaveCount(0);
    });

    test("ne montre pas la biographie d'une personne privée", async ({ page }) => {
      await loginAs(page, session(), '/famille/membres');
      await page.getByText('Rasmata').first().click();
      await expect(page.locator('body')).not.toContainText('BIO-CONFIDENTIELLE');
    });

    test("l'arbre s'affiche", async ({ page }) => {
      await loginAs(page, session(), '/famille/arbre');
      await expect(page.getByText('Boukary').first()).toBeVisible();
    });

    test("propose les quatre modèles d'arbre", async ({ page }) => {
      await loginAs(page, session(), '/famille/arbre');
      await page.getByRole('button', { name: /Ancêtres/ }).click();
      await expect(page.locator('.an-card').first()).toBeVisible();
      await page.getByRole('button', { name: /Éventail/ }).click();
      await expect(page.locator('.fan-root')).toBeVisible();
      await page.getByRole('button', { name: /Liste/ }).click();
      await expect(page.getByRole('table')).toContainText('Boukary');
    });
  });
}
