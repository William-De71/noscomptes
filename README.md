# Nos Comptes

Gestion des comptes, de l'épargne et du budget du foyer, hébergée en local avec
Docker. Accessible depuis le PC et le téléphone sur le **réseau local
uniquement**.

Inspiré d'une feuille de suivi de budget mensuelle : prévu / réel par catégorie,
frais fixes à cocher, report du solde d'un mois sur l'autre.

## Démarrer

```bash
cp .env.example .env      # puis choisir APP_PASSWORD
docker compose up -d --build
```

Ensuite, ouvre `http://<ip-du-pc>:3003` depuis le PC ou le téléphone
(ex. `http://192.168.1.20:3003`).

| Commande | Effet |
|---|---|
| `docker compose logs -f` | Voir les journaux |
| `docker compose up -d --build` | Mettre à jour après une modification du code |
| `docker compose down` | Arrêter |

## Installer sur le téléphone

Ouvre l'adresse de l'application dans le navigateur du téléphone, puis :

- **iPhone (Safari)** : bouton Partager › « Sur l'écran d'accueil ». L'application
  s'ouvre ensuite en plein écran, comme une application installée.
- **Android (Chrome)** : menu ⋮ › « Ajouter à l'écran d'accueil ».

Servie en HTTP sur le réseau local, l'application s'installe comme un raccourci
avec son icône. Le mode hors connexion (page d'explication quand le téléphone
n'est pas sur le Wi-Fi de la maison) ne s'active qu'en HTTPS ou sur `localhost` :
c'est une règle des navigateurs, d'où le HTTPS local ci-dessous. Aucune donnée
n'est jamais gardée sur le téléphone.

## HTTPS sur le réseau local

Sur un serveur à adresse fixe, indique cette adresse dans `.env`, puis relance :

```bash
TLS_HOSTS=192.168.1.50            # IP fixe du serveur (et son nom local, s'il en a un)
docker compose up -d
```

Au démarrage, l'application génère elle-même ses certificats dans `data/tls`,
sans service extérieur :

- une **autorité locale**, valable 10 ans, à installer **une fois** sur chaque
  appareil. Elle est limitée aux adresses de `TLS_HOSTS` : même copiée, elle ne
  permettrait pas d'usurper un autre site sur tes appareils ;
- un **certificat serveur** signé par cette autorité, renouvelé tout seul avant
  son expiration (rien à refaire sur les appareils).

Le même port sert alors l'application en HTTPS ; une adresse en `http://` y est
redirigée. Pour installer l'autorité sur un nouvel appareil, ouvre
`http://<ip-du-serveur>:3003/certificat` (accessible sans connexion) : la page
propose le fichier et les étapes pour Android, iPhone, Windows, Linux, Mac et
Firefox. Ensuite, ajoute de nouveau l'application à l'écran d'accueil depuis
l'adresse en `https://`.

Changer `TLS_HOSTS` crée une nouvelle autorité, à réinstaller sur les appareils.
`data/tls/ca.key` est la clé de l'autorité : elle est incluse dans le dossier
`data`, ne la partage pas.

## Données et sauvegarde

Toutes les données sont dans un seul fichier : `data/noscomptes.db` (SQLite).

- **Sauvegarde automatique** : une copie complète chaque jour dans
  `data/sauvegardes/`, les 30 dernières sont gardées (`BACKUP_KEEP` dans `.env`,
  `0` pour désactiver).
- **Réglages › Sauvegarde et export** : sauvegarder à la demande, télécharger ou
  supprimer une sauvegarde, exporter les transactions en CSV.
- **Copie externe** (facultative) : chaque sauvegarde est aussi copiée sur un
  NAS ou un autre disque, voir ci-dessous. Sans elle, les sauvegardes restent
  sur le même disque que la base.

**Restaurer une sauvegarde :**

```bash
docker compose down
mv data/noscomptes.db data/noscomptes.db.ancien && rm -f data/noscomptes.db-wal data/noscomptes.db-shm
cp data/sauvegardes/noscomptes-AAAA-MM-JJ_HHMMSS-auto.db data/noscomptes.db
docker compose up -d
```

### Copie sur un NAS ou un autre disque

1. Monte le partage sur le serveur (NFS, SMB ou disque USB), par exemple dans
   `/mnt/nas/noscomptes`, de façon permanente (`/etc/fstab` ou unité systemd).
2. Donne l'écriture à l'utilisateur du conteneur (uid **1000**) : droits du
   dossier, ou options du partage (`uid=1000,gid=1000` pour SMB, utilisateur
   correspondant côté NAS pour NFS).
3. Crée dans ce dossier un fichier vide nommé `.noscomptes-copie` :

   ```bash
   touch /mnt/nas/noscomptes/.noscomptes-copie
   ```

   Ce témoin prouve que le partage est bien monté : sans lui, aucune copie n'est
   faite, pour ne pas remplir en silence un dossier vide du serveur quand le NAS
   est absent.
4. Dans `compose.yaml`, décommente la ligne `- /mnt/nas/noscomptes:/copie` ; dans
   `.env`, ajoute `BACKUP_COPY_DIR=/copie`. Puis `docker compose up -d`.
5. Vérifie dans **Réglages › Sauvegarde et export** : « Copier maintenant »,
   puis « Dernière copie réussie ».

Fonctionnement :

- Après chaque sauvegarde, et toutes les heures, les sauvegardes absentes du
  dossier y sont copiées : un NAS éteint quelques jours est rattrapé
  automatiquement.
- Les `BACKUP_COPY_KEEP` (90) dernières sauvegardes automatiques sont gardées
  dans la copie ; les sauvegardes manuelles ne sont jamais supprimées.
- Un NAS qui ne répond plus n'a aucun effet sur l'application : la copie
  abandonne au bout d'un délai et l'échec s'affiche dans les Réglages
  (avertissement aussi si la dernière copie réussie date de plus de 3 jours).
- **SELinux** (Fedora, RHEL…) : pas de `:Z` sur un partage réseau ; autorise
  plutôt les conteneurs à y écrire, une fois pour toutes :
  `sudo setsebool -P virt_use_nfs 1` (NFS) ou `virt_use_samba 1` (SMB).

## Export CSV

Fichiers lisibles par Excel et LibreOffice (séparateur `;`, virgule décimale,
dates jj/mm/aaaa) :

- **Transactions** : bouton « CSV » de la liste (avec les filtres affichés), ou
  Réglages › Sauvegarde et export (par compte et par année). Un fichier exporté
  peut être réimporté par la page Import.
- **Bilan annuel** : bouton « CSV » de la page Bilan.

## Import des relevés

Page **Import** : envoyer un relevé exporté depuis l'espace en ligne de la banque.
Le format **OFX** (« Money » / « Quicken ») est le plus fiable : identifiant unique
par opération et solde du compte. QIF et CSV sont aussi lus (colonnes reconnues
automatiquement, corrigeables dans l'aperçu).

- Rien n'est enregistré avant confirmation de l'aperçu.
- Réimporter une période déjà importée n'ajoute que les nouvelles opérations.
- Une opération déjà saisie à la main est proposée au rapprochement.
- Le compte est reconnu par son numéro dès le deuxième import.
- Le dernier import d'un compte peut être annulé (opérations et solde de départ).
- Le fichier envoyé n'est gardé qu'en mémoire, deux heures au plus, le temps de l'aperçu.

### Historique Excel

Un classeur de suivi de budget mensuel (`.xlsx`, une feuille par mois avec une
« liste des transactions » et des tableaux prévu / réel) s'importe depuis la
même page, sur un compte au choix. **Importe d'abord les relevés de la banque**
de la période : l'assistant s'appuie dessus.

1. **Catégories** : chaque catégorie du classeur est reliée à une catégorie de
   l'application (proposée d'après son nom), à un virement vers un compte
   (versements sur un livret), ou créée. Les choix sont retenus pour les
   classeurs des autres années.
2. **Transactions** : une ligne qui correspond à une opération du compte (même
   montant, ou montant très proche, à 5 jours près) n'est pas recréée :
   l'opération de la banque reçoit sa catégorie, ou devient un virement si
   l'opération correspondante est trouvée sur le livret. Les lignes sans
   équivalent sur une période couverte par les relevés ne sont pas cochées :
   le solde du compte reste celui de la banque.
3. **Prévus** : les montants prévus deviennent les budgets de chaque mois, et
   les frais fixes et crédits avec un jour d'échéance peuvent devenir des
   échéances.

Une sauvegarde est faite juste avant, et l'import s'annule comme un relevé
(catégories appliquées, budgets, échéances et catégories créées compris).

## Épargne et bilan

- **Épargne** : livrets (plafond, taux, intérêts estimés) et épargne salariale.
  La valeur d'un PEE ou d'un PER se met à jour en saisissant une
  valorisation (celle du relevé) ; entre deux valorisations, la valeur estimée
  ajoute les versements faits depuis. Un graphique suit l'évolution mois par mois.
- **Bilan annuel** : revenus, dépenses, épargne et taux d'épargne de l'année,
  graphique mois par mois, principaux postes de dépense et tableau détaillé.
  Les chiffres reprennent exactement ceux de la page Budget.

## Objectifs et alertes

- **Objectifs d'épargne** : des enveloppes dans un compte. Un même livret
  porte plusieurs objectifs (vacances, voiture, précaution…) ; chacun a son
  montant visé, une date facultative et, si on veut, un versement mensuel
  automatique. L'argent ne bouge pas : affecter un montant le réserve pour
  l'objectif, dans la limite du solde encore libre du compte. La page indique
  la répartition du solde, le rythme nécessaire pour tenir la date et si
  l'objectif est en avance ou en retard. Un objectif terminé libère son
  enveloppe.
- **Alertes**, calculées à partir des données : découvert, solde sous le
  seuil choisi pour le compte, solde prévu après les échéances du mois,
  échéances en retard, budgets dépassés, objectifs en retard ou atteints,
  enveloppes plus remplies que le compte, livret au plafond, épargne
  salariale bientôt disponible. Un badge dans le menu compte celles à traiter ;
  une alerte masquée revient si la situation change.

## Sécurité

- **Filtre réseau** : seules les adresses privées (10.x, 172.16-31.x, 192.168.x,
  localhost) sont servies ; toute autre adresse reçoit une 403. Pour exclure un
  sous-réseau VPN, restreins `ALLOWED_NETWORKS` dans `.env` (voir `.env.example`).
- **Mot de passe** unique (`APP_PASSWORD`), session de 30 jours dans un cookie
  signé, 5 essais au plus par période de 5 minutes.
- Aucune ressource externe : polices et icônes sont servies par l'application.
- Conteneur non root, système de fichiers en lecture seule.
- **HTTPS local** facultatif (`TLS_HOSTS`), avec cookie de session `Secure`.
  Le protocole est fixé par le serveur, jamais par un en-tête du client.
- N'ouvre pas le port 3003 sur ta box (pas de redirection de port).

## Développement

```bash
npm install
npm run dev               # http://localhost:5173 (sans mot de passe si APP_PASSWORD est vide)
npm run check             # vérification TypeScript / Svelte
npx drizzle-kit generate  # après une modification de src/lib/server/db/schema.ts
```

Stack : SvelteKit 3 (Svelte 5), Tailwind CSS 4, SQLite (better-sqlite3 et
Drizzle ORM). Les migrations de `drizzle/` sont appliquées au démarrage.
Les montants sont stockés en centimes.

## Avancement

| Phase | Contenu | État |
|---|---|---|
| 1. Socle | SvelteKit, Docker, SQLite, menu responsive, connexion, filtre réseau | ✅ |
| 2. Configuration | Comptes (courant, joint, livret, épargne salariale…), catégories et budgets par défaut | ✅ |
| 3. Transactions | Liste filtrable, ajout rapide, virements entre comptes | ✅ |
| 4. Budget et échéances | Prévu / réel par mois, frais fixes et crédits à cocher, report du solde | ✅ |
| 5. Import | Relevés bancaires OFX / QIF / CSV, doublons, rapprochement, règles de catégorisation | ✅ |
| 6. Tableaux de bord | Épargne (valorisations PEE/PER), bilan annuel, graphiques | ✅ |
| 7. Finitions | Sauvegarde automatique, export CSV, PWA (icône sur l'écran d'accueil) | ✅ |
| 8. Copie externe | Copie des sauvegardes vers un NAS ou un autre disque | ✅ |
| 9. Historique Excel | Import du classeur de suivi : catégories, prévus, transactions | ✅ |
| 10. Objectifs et alertes | Objectifs d'épargne en enveloppes, alertes de budget | ✅ |
| 11. HTTPS local | Certificat généré en local, application installable complète | ✅ |
