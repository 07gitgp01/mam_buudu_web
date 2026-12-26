<<<<<<< HEAD
# MamBuuduWeb

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 20.3.10.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Karma](https://karma-runner.github.io) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
=======
# mam_buudu_web
Gen tree version web front
>>>>>>> a85caa9a1a736f9fe7c0f12b8494ecde089fa928

## Tests

**Unitaires** (guards, authentification, intercepteurs, modèles) :

```bash
npm test          # navigateur avec rechargement
npm run test:ci   # une passe, Chrome headless (CI / conteneur)
```

**De bout en bout (Playwright)** : le web tourne avec `ng serve` et parle à une **API locale branchée sur une base de test jetable**. En développement, l'URL de l'API vient de `src/environments/` : `ng serve` utilise des requêtes relatives (proxy vers `localhost:3000`), seul `ng build` (production) vise l'API de prod. Par sécurité, les e2e redirigent aussi tout appel vers la prod vers l'API locale.

```bash
# 1. API locale (dépôt mam_buudu_api), base de test vide
export DATABASE_URL=postgresql://postgres:postgres@localhost:5432/mambuudu_test
npx prisma db push && JWT_SECRET=dev npm run dev

# 2. Tests e2e (lance ng serve si besoin)
npx playwright install chromium   # la première fois
npm run e2e
```

Variables : `E2E_API_URL` (défaut `http://localhost:3000`), `E2E_BASE_URL` (défaut `http://localhost:4200`), `PW_CHROMIUM_PATH` (Chromium déjà installé).
L'API limite les connexions à 10 par 15 min et par IP : une exécution complète en utilise environ 6. Redémarrez l'API locale si vous enchaînez les exécutions.
