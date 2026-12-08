# Élève Campus

## Frontend

Servir le dossier avec VS Code Live Server, idéalement à `http://127.0.0.1:8765`, puis lancer l'API avec `npm run dev`. Les pages utilisent l'API pour les sessions, comptes, ressources et favoris. Le thème reste enregistré localement dans le navigateur.

Les PDF sont consultés dans le lecteur de l'application. Le bouton d'enregistrement conserve une copie dans le stockage du navigateur pour la lecture hors ligne ; cette copie n'est pas ajoutée au dossier « Téléchargements » du système et reste sur cet appareil et dans ce navigateur. La page « Mes documents hors ligne » reste accessible si l'API ou Internet ne répond pas, à condition que l'application ait déjà été ouverte en ligne et que les documents aient été enregistrés. Le navigateur peut supprimer ces données, par exemple si l'utilisateur efface les données du site ou manque d'espace. Une fois le PDF transmis à un appareil pour sa consultation, le site ne peut pas empêcher techniquement sa copie par des outils du navigateur ou du système.

Lors de la publication d'une épreuve, « Tronc commun » est proposé comme filière et apparaît aussi dans le filtre des ressources.

### Installer sur un téléphone

L'application est configurée comme une PWA avec son manifeste, ses icônes et son service worker. Elle doit être publiée en HTTPS pour être installable depuis un téléphone ; l'URL Render est servie en HTTPS.

- **Android** : ouvre le site dans Chrome ou un navigateur compatible, puis touche **Installer Élève Campus** lorsqu'il apparaît (ou choisis **Installer l'application** dans le menu du navigateur).
- **iPhone/iPad** : ouvre le site dans Safari, touche **Partager**, puis **Sur l’écran d’accueil**. Le bouton d'installation de la page affiche aussi cette instruction.
- Les ressources enregistrées hors ligne restent propres au navigateur et à l'appareil utilisés ; elles ne sont pas synchronisées entre appareils.

En local, le frontend appelle `http://127.0.0.1:3000/api`. Si l'API est déployée sur une autre adresse, définir `window.EC_API_URL` avant le script `js/data.js` dans les pages HTML. Pour les cookies de session, préfère une API et un site servis sous le même domaine de base, en HTTPS, et configure `FRONTEND_ORIGIN` avec l'origine exacte du site.

Les anciennes données V1 de `localStorage` ne sont pas importées. Elles ne servent plus à authentifier l'utilisateur ; ne réutilise pas les mots de passe stockés par l'ancienne démo.

- `data/epreuves.js` : 12 épreuves d'exemple ; les nombres de téléchargements sont fictifs.
- `js/data.js` : adaptateur client vers l'API.
- `assets/img/campus.jpg` (optionnel) : photo de la page d'accueil.

## API MVP (Node.js, PostgreSQL, stockage S3-compatible)

L'API fournit les comptes avec mots de passe Argon2id, des sessions serveur opaques dans un cookie `HttpOnly`, les ressources PDF servies au lecteur intégré, les favoris et les opérations admin d'ajout, suppression logique et restauration. Les rôles sont contrôlés par l'API. Les PDF uploadés sont limités à 1,5 Mo et contrôlés par leur signature.

### Démarrage local

Prérequis : Node.js 20+, npm et Docker Desktop (pour PostgreSQL et MinIO locaux).

1. Copier `.env.example` vers `.env`, puis modifier `POSTGRES_PASSWORD`, `DATABASE_URL`, `S3_ACCESS_KEY_ID` et `S3_SECRET_ACCESS_KEY` avec les mêmes identifiants PostgreSQL/MinIO. Ce fichier d'exemple ne contient que des valeurs locales non sécurisées.
2. Installer les dépendances : `npm install`.
3. Démarrer les services : `docker compose up -d`.
4. Créer les tables : `npm run db:migrate`.
5. Importer les 12 PDF d'exemple dans le stockage objet : `npm run db:seed`. Les compteurs fictifs de l'ancienne base ne sont pas importés.
6. Créer le premier administrateur : `npm run admin:create -- admin@exemple.bj`, puis saisir un mot de passe de 12 caractères minimum dans le terminal. Le niveau académique d'un administrateur est `NULL` (non applicable). Cette commande crée un nouveau compte admin et refuse de promouvoir un compte existant ; aucune inscription publique ne peut obtenir le rôle admin.
7. Régler `FRONTEND_ORIGIN` dans `.env` à l'origine exacte de Live Server (le navigateur fourni utilise `http://127.0.0.1:8765`), puis lancer l'API : `npm run dev`. Contrôler `GET http://127.0.0.1:3000/api/health`.
8. Ouvrir le site via l'URL Live Server avec l'hôte `127.0.0.1` (éviter de mélanger `localhost` et `127.0.0.1`) pour que le cookie de session fonctionne comme prévu.

Pour arrêter les services : `docker compose down`. Les données restent dans les volumes ; `docker compose down -v` les efface.

### Utiliser Supabase et Cloudflare R2 (services hébergés)

Cette option évite Docker pour PostgreSQL et les fichiers. L'interface locale peut appeler l'API, mais celle-ci n'est pas encore déployée sur Internet.

1. **Créer la base Supabase**
   - Crée un projet dans le tableau de bord Supabase et conserve le mot de passe de base de données dans un gestionnaire de mots de passe.
   - Dans le projet, ouvre **Connect** puis choisis **Session pooler**. Copie l'URI PostgreSQL fournie ; ne la publie pas. Le mode session est pratique pour une API Node.js persistante, notamment depuis les hébergeurs IPv4.
   - Remplace le mot de passe provisoire dans `DATABASE_URL`. Si le mot de passe contient des caractères réservés (`@`, `:`, `/`, `#`, etc.), utilise l'URI générée par Supabase ou encode correctement ces caractères.
   - Dans **Project Settings → Database → SSL Configuration**, télécharge le certificat CA du projet et enregistre-le comme `api/certs/supabase-ca.crt`. Le backend vérifiera le certificat et le nom d’hôte ; ne désactive pas cette vérification.
2. **Créer le stockage Cloudflare R2**
   - Dans le tableau de bord Cloudflare, active R2 et crée un bucket privé, par exemple `eleve-campus-pdfs`.
   - Dans les paramètres R2, crée un jeton S3 limité à ce bucket avec les permissions nécessaires de lecture et d'écriture. Copie immédiatement l'Access Key ID et la Secret Access Key dans un gestionnaire de mots de passe ; ne les mets jamais dans le frontend ou dans Git.
   - Note l'identifiant du compte Cloudflare. Construis l'endpoint S3 `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`.
3. **Configurer l'API localement pour tester les services distants**
   - Copie `.env.example` vers `.env` et renseigne `DATABASE_URL`, `S3_ENDPOINT`, `S3_REGION=auto`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` et `S3_SECRET_ACCESS_KEY`. Garde `S3_FORCE_PATH_STYLE=true` et règle `S3_CREATE_BUCKET=false`.
   - Lance `npm run db:configure:supabase`. Saisis l'URI **Session pooler** à l'invite masquée ; si elle contient `[YOUR-PASSWORD]` ou `[YOUR-DATABASE-PASSWORD]`, le script demande le mot de passe Database à une seconde invite masquée et l'encode correctement. Il te demande ensuite le chemin du certificat (Entrée garde `api/certs/supabase-ca.crt`) et vérifie le fichier avant de mettre à jour `.env`.
   - R2 ne doit pas recevoir de requête `CreateBucket` par l'API : crée le bucket au tableau de bord avant de lancer les commandes. En développement local avec MinIO, la valeur par défaut `S3_CREATE_BUCKET=true` permet au backend de créer automatiquement le bucket s'il manque.
   - Lance `npm run db:migrate` pour créer les tables dans Supabase. L'import des PDF d'exemple n'est pas nécessaire ; ces documents sont des placeholders de démonstration. Ne lance `npm run db:seed` que si tu veux volontairement copier ces fichiers dans ton bucket R2.
4. **Préparer le lancement**
   - `npm run admin:create -- admin@exemple.bj` crée le compte admin dans la base configurée ; choisis un mot de passe fort et conserve-le en lieu sûr.
   - L'API n'est pas encore hébergée. Quand tu la déploieras, les variables `.env` devront être définies dans les paramètres secrets de l'hébergeur, pas ajoutées au dépôt.
   - Pour les cookies de session, prévois que le site et l'API soient sous le même domaine de base (par exemple `app.exemple.com` et `api.exemple.com`) et configure `FRONTEND_ORIGIN` avec l'origine exacte du site.

Les services hébergés peuvent appliquer des quotas, restrictions réseau ou frais selon le fournisseur et le forfait. Vérifie leurs conditions et paramètres de sécurité avant d'y enregistrer des données réelles. Ne m'envoie ni URL de connexion complète, ni mot de passe, ni clé R2.

### Préparer le déploiement sur Render

Le dépôt contient un Blueprint Render dans `render.yaml`. Le serveur Express sert les pages, les scripts et les styles depuis la même origine que `/api`, afin que les cookies de session et le lecteur hors ligne fonctionnent sans configuration CORS entre deux domaines. Seuls les fichiers de `assets/img` sont exposés comme fichiers statiques ; les PDF restent dans le bucket privé.

1. Dans Render, crée un **Blueprint** à partir du dépôt GitHub `LF-Campus/LF-Campus`, branche `main`, puis vérifie les paramètres du service avant de le créer.
2. À la demande du Blueprint, renseigne `DATABASE_URL` (URI PostgreSQL Supabase Session pooler), `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` et `S3_SECRET_ACCESS_KEY` dans les paramètres Render. Ne mets pas ces valeurs dans Git ou dans le chat. Garde `S3_CREATE_BUCKET=false` : le bucket R2 doit déjà exister.
3. Dans les paramètres du service Render, ajoute le certificat CA Supabase comme **Secret File** nommé `supabase-ca.crt`. Le Blueprint pointe `DATABASE_CA_CERT_PATH` vers `/etc/secrets/supabase-ca.crt`. Ne pousse pas le certificat dans le dépôt.
4. Depuis un environnement sécurisé configuré pour la base de production, vérifie que `DATABASE_URL` pointe vers le bon projet, exécute `npm run db:migrate`, puis crée le compte admin avec `npm run admin:create -- admin@exemple.bj`. La migration met aussi à `NULL` le niveau des administrateurs existants. Ces commandes doivent utiliser le certificat CA Supabase local ; ne les lance pas avant d’avoir confirmé la base cible.
5. Une fois le service démarré, vérifie `https://<nom-du-service>.onrender.com/api/health`, puis teste inscription, connexion, lecture d’un PDF et ajout d’un document hors ligne. Render fournit `RENDER_EXTERNAL_URL`, utilisé comme origine frontend par défaut ; aucune URL d’origine à copier dans le dépôt n’est nécessaire.

Si tu ajoutes ensuite un domaine personnalisé, renseigne `FRONTEND_ORIGIN` dans Render avec l’origine HTTPS exacte de ce domaine.

Le Blueprint sélectionne le plan **Free** afin d’éviter de déclencher des frais par défaut. Selon la documentation Render, un service Free s’endort après 15 minutes sans trafic et son redémarrage peut prendre environ une minute. Ce plan convient à une démonstration ponctuelle, pas à une plateforme de production toujours disponible ; choisis un plan payant dans le tableau de bord si la disponibilité est nécessaire. Consulte les limites et tarifs Render avant de valider la création.

### Endpoints

| Méthode | Route | Accès |
|---|---|---|
| GET | `/api/health` | Public |
| POST | `/api/auth/register` | Public, limité en fréquence |
| POST | `/api/auth/login` | Public, limité en fréquence |
| GET | `/api/auth/me` | Connecté |
| POST | `/api/auth/logout` | Connecté |
| GET | `/api/resources` | Connecté ; filtres `q`, `faculty`, `level`, `subject`, `year`, `type`, `limit`, `offset` |
| GET | `/api/resources/:id` | Connecté |
| GET | `/api/resources/:id/file` | Connecté ; transmet le PDF au lecteur de l'application |
| GET / PUT / DELETE | `/api/me/favorites[/:id]` | Connecté |
| POST | `/api/admin/resources` | Admin ; `multipart/form-data`, champs `title`, `subject`, `faculty`, `level`, `year`, `type`, `file` |
| DELETE | `/api/admin/resources/:id` | Admin ; suppression logique |
| POST | `/api/admin/resources/:id/restore` | Admin |

Les anciens compteurs et historiques de téléchargements peuvent rester dans la base, mais la nouvelle interface ne les alimente plus.

### Limites avant mise en production

- L'API et le stockage sont configurés, mais l'API n'est pas encore hébergée sur Internet. En local, elle et PostgreSQL/R2 doivent rester disponibles.
- Les données existantes de `localStorage` ne sont pas automatiquement migrées. Ne copiez jamais les rôles locaux et ne réutilise pas les mots de passe de la démo ; les nouveaux comptes sont créés côté serveur avec le rôle étudiant.
- La vérification d'e-mail, la récupération de compte et les politiques de conservation/suppression RGPD restent à implémenter avant une ouverture publique.
- En production, utiliser HTTPS, une base PostgreSQL managée, un stockage privé S3 compatible, des identifiants dédiés, des sauvegardes et une origine frontend explicitement configurée.

Tests ciblés : `npm test`.
