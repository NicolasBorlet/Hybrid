# Hybrid — appli multisport + coach IA

Lecture seule de vos séances (Strava, Liftosaur, import `.fit` Swim.com),
stockage local, et un coach IA greffé par-dessus. Aucune saisie de séance :
l'app reflète des données externes et calcule des agrégats. Voir les specs
d'origine pour le périmètre complet.

## Architecture de rendu & cache

- **SSR partout** : chaque page est rendue dynamiquement à la requête (Partial
  Prerendering — shell statique + contenu streamé côté serveur). Pas de SSG.
- **Cache court au niveau de la donnée** pour les APIs externes (surtout Strava,
  §2.2). On utilise le **Data Cache de Next.js 16** (`cacheComponents` +
  directive `use cache` + `cacheLife` + `cacheTag`) : la réponse Strava est
  considérée valide `STRAVA_CACHE_TTL` secondes. La page lit cette donnée en
  cache au lieu de retaper l'API à chaque affichage → respect des rate limits.
- **Bouton « Rafraîchir »** : force un `updateTag(...)` qui expire
  immédiatement le cache, puis retape l'API et stocke les nouvelles séances
  (déclenchant le Mode A du coach). Le simple chargement de page sert la
  version cachée.

Pièces clés :

| Fichier | Rôle |
|---|---|
| `lib/strava.ts` | OAuth2 lecture seule + `getCachedStravaActivities` (`use cache`) |
| `lib/liftosaur.ts` | Lecture cachée de la clé API perso (Bearer, GET) |
| `lib/fit.ts` | Parsing `.fit` serveur (Swim.com) |
| `lib/coach.ts` | Coach IA — Mode A (Haiku) / Mode B (Opus) |
| `lib/aggregates.ts` | Agrégats hebdo (payload stable pour le Mode B) |
| `app/actions.ts` | Server actions : sync, import, export, bilan |
| `proxy.ts` | Protection d'accès par mot de passe (§4.3) |

## Démarrage

```bash
cp .env.example .env.local   # renseigner les clés
npm install
npm run dev
```

Toutes les intégrations sont optionnelles et dégradent proprement : sans clé,
la source correspondante affiche « non configuré » et l'app reste utilisable.

### Variables d'environnement

Voir `.env.example`. En résumé : `APP_PASSWORD` (accès), `DATABASE_URL`
(SQLite/Turso), les clés Strava OAuth + `STRAVA_CACHE_TTL`, `LIFTOSAUR_API_KEY`,
et `ANTHROPIC_API_KEY` (+ modèles du coach). Tokens et clés restent **côté
serveur**, jamais exposés au navigateur.

## Base de données

SQLite via `@libsql/client` (fichier local en dev, Turso en prod), mappé avec
Drizzle ORM. Les tables sont créées de façon idempotente au premier accès
(`ensureSchema`).

## Scripts

- `npm run dev` — développement
- `npm run build` / `npm run start` — production
- `npm run lint` — ESLint
