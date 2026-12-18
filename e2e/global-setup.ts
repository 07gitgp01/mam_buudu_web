import { writeFileSync } from 'fs';
import { join } from 'path';
import { API_URL, call, PASSWORD, Seed } from './api';

/**
 * Crée UNE famille de test par exécution (l'API limite /login et /register
 * à 10 appels / 15 min par IP) : admin, membre, lien lecture seule, un
 * couple avec un enfant et une personne « privée ».
 */
export default async function globalSetup(): Promise<void> {
  try {
    await call('/health');
  } catch {
    throw new Error(`API injoignable sur ${API_URL} : lancez l'API locale (voir README, section Tests).`);
  }
  const u = Date.now().toString(36);
  const email = `e2e-${u}@test.dev`;
  const reg = await call('/api/auth/register', {
    nomFamille: `Sawadogo ${u}`, email, password: PASSWORD,
    nom: 'Sawadogo', prenom: 'Adama', questionSecrete: 'Village ?', reponseSecrete: 'Kaya',
  });
  const admin = reg.token as string;

  const telephone = `+2267${String(Date.now()).slice(-7)}`;
  await call('/api/auth/membres/create',
    { telephone, password: PASSWORD, nom: 'Sawadogo', prenom: 'Mariam', role: 'membre' }, admin);
  const membreLogin = await call('/api/auth/login', { familleCode: reg.famille.codeUnique, telephone, password: PASSWORD });

  const mk = (b: object) => call('/api/personnes', b, admin).then(p => p.id as string);
  const pere = await mk({ prenoms: 'Boukary', nomNaissance: 'Sawadogo', sexe: 'M', dateNaissance: '1950' });
  const mere = await mk({ prenoms: 'Fatimata', nomNaissance: 'Ouedraogo', sexe: 'F', dateNaissance: '1955-02' });
  const enfant = await mk({ prenoms: 'Issa', nomNaissance: 'Sawadogo', sexe: 'M', dateNaissance: '1980-06-12' });
  const prive = await mk({
    prenoms: 'Rasmata', nomNaissance: 'Sawadogo', sexe: 'F', dateNaissance: '1985-01',
    visibilite: 'prive', biographie: 'BIO-CONFIDENTIELLE',
  });
  const union = await call('/api/unions', { type: 'mariage', parentIds: [pere, mere], enfantIds: [enfant] }, admin);

  const seed: Seed = {
    code: reg.famille.codeUnique,
    famille: { id: reg.famille.id, nom: reg.famille.nom },
    admin: { token: admin, user: reg.user, email },
    membre: { token: membreLogin.token, user: membreLogin.user, telephone },
    viewonly: { username: reg.famille.viewonlyUsername, password: reg.famille.viewonlyPassword },
    personnes: { pere, mere, enfant, prive },
    unionId: union.id,
  };
  writeFileSync(join(__dirname, '.seed.json'), JSON.stringify(seed, null, 2));
}
