import { environment } from '../../environments/environment';

// URL de l'API selon la configuration Angular :
// - `ng build` (production / gh-pages) → API de prod (Render)
// - `ng serve` (development) → '' : requêtes relatives, proxy vers localhost:3000
// Voir src/environments/.
export const API_BASE_URL = environment.apiBaseUrl;
