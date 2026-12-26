import { environment } from '../../environments/environment';

// URL de l'API selon la configuration Angular :
// - `ng build` (production / gh-pages) → API de prod (Render)
// - `ng serve` (development) → '' : requêtes relatives, proxy vers localhost:3000
// Voir src/environments/.
export const API_BASE_URL = environment.apiBaseUrl;

// Client ID OAuth Google (type « Application Web ») pour « Se connecter avec Google ».
// Vide → le bouton Google n'est pas affiché. Ce n'est pas un secret : il peut être commité.
// Voir console.cloud.google.com > API et services > Identifiants.
export const GOOGLE_CLIENT_ID = '';
