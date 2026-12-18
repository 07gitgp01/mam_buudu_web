// `ng serve` (configuration development) : requêtes relatives (/api/...),
// transmises par proxy.conf.json à l'API locale (localhost:3000).
// Remplace environment.ts via fileReplacements (angular.json) : un serveur de
// dev local n'écrit jamais dans la base de prod.
export const environment = {
  production: false,
  apiBaseUrl: '',
};
