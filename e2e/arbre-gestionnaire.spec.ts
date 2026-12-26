import { expect, loginAs, seed, test } from './fixtures';
import { call } from './api';

// Parcours gestionnaire : membre, enfant, union.
test.describe('Espace gestionnaire : membres et unions', () => {
  test('crée un membre depuis le formulaire', async ({ page }) => {
    const prenom = `Awa${Date.now().toString(36)}`;
    await loginAs(page, seed.admin, '/app/personnes');
    await page.getByRole('button', { name: /Nouveau membre/ }).first().click();
    await page.locator('input[name=prenoms]').fill(prenom);
    await page.locator('input[name=nomNaissance]').fill('Kabore');
    await page.locator('input[name=nais_annee]').fill('1992');
    await page.locator('select[name=nais_mois]').selectOption('03');
    await page.locator('input[name=lieuNaissance]').fill('Koudougou');
    await page.getByRole('button', { name: /Créer le membre/ }).click();

    await expect(page.getByText(prenom).first()).toBeVisible();
    const personnes = await call<any[]>('/api/personnes', undefined, seed.admin.token);
    expect(personnes.find(p => p.prenoms === prenom)).toMatchObject({
      nomNaissance: 'Kabore', dateNaissance: '1992-03', lieuNaissance: 'Koudougou', sexe: 'M',
    });
  });

  test('refuse un membre sans prénom', async ({ page }) => {
    await loginAs(page, seed.admin, '/app/personnes');
    await page.getByRole('button', { name: /Nouveau membre/ }).first().click();
    await page.locator('input[name=nomNaissance]').fill('Kabore');
    await page.getByRole('button', { name: /Créer le membre/ }).click();
    await expect(page.locator('.form-erreur, .form-error, [class*=erreur], [class*=error]').first()).toBeVisible();
  });

  test('modifie puis supprime un membre', async ({ page }) => {
    const p = await call('/api/personnes', { prenoms: 'ASupprimer', nomNaissance: 'Zongo', sexe: 'F', dateNaissance: '1970-01' }, seed.admin.token);
    await loginAs(page, seed.admin, `/app/personnes?id=${p.id}`);
    // Le détail s'ouvre via ?id=
    await page.getByRole('button', { name: 'Modifier' }).first().click();
    await page.locator('input[name=lieuNaissance]').fill('Ouahigouya');
    await page.getByRole('button', { name: /Enregistrer|Mettre à jour|Modifier le membre/ }).last().click();
    await expect.poll(async () => (await call(`/api/personnes/${p.id}`, undefined, seed.admin.token)).lieuNaissance)
      .toBe('Ouahigouya');

    await page.goto(`/app/personnes?id=${p.id}`);
    await page.getByRole('button', { name: /Supprimer/ }).filter({ visible: true }).last().click();
    await page.locator('.confirm-dialog').getByRole('button', { name: /Supprimer/ }).click();
    await expect.poll(async () => {
      const all = await call<any[]>('/api/personnes', undefined, seed.admin.token);
      return all.some(x => x.id === p.id);
    }).toBe(false);
  });

  test('ajoute un enfant existant à une union', async ({ page }) => {
    const kid = await call('/api/personnes', { prenoms: `Petit${Date.now().toString(36)}`, nomNaissance: 'Sawadogo', sexe: 'F', dateNaissance: '2010-09' }, seed.admin.token);
    await loginAs(page, seed.admin, `/app/unions?parentId=${seed.personnes.pere}`);
    // Une seule union pour le père → le panneau « enfants » s'ouvre directement
    const panel = page.locator('.slide-panel.open');
    await expect(panel.getByRole('heading', { name: 'Enfants du couple' })).toBeVisible();
    await panel.getByText(kid.prenoms).click();
    await panel.getByRole('button', { name: /Ajouter \(1/ }).click();
    await expect.poll(async () => {
      const u = await call(`/api/unions/${seed.unionId}`, undefined, seed.admin.token);
      return u.filiations.map((f: any) => f.enfantId);
    }).toContain(kid.id);
  });

  test('crée une seconde union (polygamie) pour le même homme', async ({ page }) => {
    const epouse = await call('/api/personnes', { prenoms: `Salamata${Date.now().toString(36)}`, nomNaissance: 'Zida', sexe: 'F', dateNaissance: '1960' }, seed.admin.token);
    await loginAs(page, seed.admin, '/app/unions');
    // « Ajouter un couple » sur le groupe du chef de famille
    const groupe = page.locator('.ug-group-header', { hasText: 'Boukary Sawadogo' });
    await groupe.getByRole('button', { name: /Ajouter un couple/ }).click();
    const panel = page.locator('.slide-panel.open');
    await expect(panel.getByRole('heading', { name: 'Nouveau couple' })).toBeVisible();
    await panel.getByText(epouse.prenoms).click();
    await panel.getByRole('button', { name: /Sauvegarder/ }).click();
    await expect.poll(async () => {
      const unions = await call<any[]>('/api/unions', undefined, seed.admin.token);
      return unions.filter(u => u.participants.some((p: any) => p.personneId === seed.personnes.pere)).length;
    }).toBe(2);
  });
});
