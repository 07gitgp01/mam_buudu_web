import { expect, loginAs, seed, test } from './fixtures';
import { PASSWORD } from './api';

test.describe('Connexion et accès par rôle', () => {
  test("l'admin se connecte par email et arrive sur l'espace gestionnaire", async ({ page }) => {
    await page.goto('/auth/login');
    await page.locator('[formcontrolname=familleCode]').fill(seed.code);
    await page.locator('[formcontrolname=identifiant]').fill(seed.admin.email);
    await page.locator('[formcontrolname=password]').fill(PASSWORD);
    await page.getByRole('button', { name: /Se connecter/ }).click();
    await expect(page).toHaveURL(/\/app\/home/);
    expect(await page.evaluate(() => localStorage.getItem('mb_token'))).toBeTruthy();
  });

  test('un mauvais mot de passe affiche une erreur et reste sur la page', async ({ page }) => {
    await page.goto('/auth/login');
    await page.locator('[formcontrolname=familleCode]').fill(seed.code);
    await page.locator('[formcontrolname=identifiant]').fill(seed.admin.email);
    await page.locator('[formcontrolname=password]').fill('mauvais-mdp');
    await page.getByRole('button', { name: /Se connecter/ }).click();
    await expect(page.getByText('Identifiant ou mot de passe incorrect')).toBeVisible();
    await expect(page).toHaveURL(/\/auth\/login/);
  });

  test("le lien lecture seule se connecte depuis l'accès invité", async ({ page }) => {
    await page.goto('/famille/login'); // ancien lien : redirigé vers la connexion unifiée
    await expect(page).toHaveURL(/\/auth\/login/);
    await page.locator('[formcontrolname=familleCode]').fill(seed.code);
    await page.getByRole('button', { name: /Accès invité/ }).click();
    await page.locator('[formcontrolname=identifiant]').fill(seed.viewonly.username);
    await page.locator('[formcontrolname=password]').fill(seed.viewonly.password);
    await page.locator('button[type=submit]').click();
    await expect(page).toHaveURL(/\/famille\/home/);
  });

  test('sans session, /app renvoie vers la connexion', async ({ page }) => {
    await page.goto('/app/personnes');
    await expect(page).toHaveURL(/\/auth\/login/);
  });

  test("un membre simple ne peut pas ouvrir l'espace gestionnaire", async ({ page }) => {
    await loginAs(page, seed.membre, '/app/personnes');
    await expect(page).toHaveURL(/\/famille/);
  });

  test("l'admin ne peut pas ouvrir l'espace famille lecture seule", async ({ page }) => {
    await loginAs(page, seed.admin, '/famille/membres');
    await expect(page).toHaveURL(/\/app\/home/);
  });

  test('un token expiré renvoie vers la connexion au lieu de pages vides', async ({ page }) => {
    await loginAs(page, { token: 'token.expire.invalide', user: seed.admin.user }, '/app/personnes');
    await expect(page).toHaveURL(/\/auth\/login/);
    expect(await page.evaluate(() => localStorage.getItem('mb_token'))).toBeNull();
  });
});
