// En dev : chaîne vide → requêtes relatives (/api/...), le proxy Angular
// (proxy.conf.json, actif via `ng serve`) les transfère vers localhost:3000.
// À remettre sur l'URL de prod avant tout déploiement / build de prod.
// export const API_BASE_URL = '';
export const API_BASE_URL = 'https://mam-buudu-api.onrender.com';

// Client ID OAuth Google (type « Application Web ») pour « Se connecter avec Google ».
// Vide → le bouton Google n'est pas affiché. Ce n'est pas un secret : il peut être commité.
// Voir console.cloud.google.com > API et services > Identifiants.
export const GOOGLE_CLIENT_ID = '';
