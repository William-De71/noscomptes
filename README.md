# Nos Comptes

**Comptes, épargne et budget du foyer, hébergés chez soi.** Une application web
simple pour suivre comptes courants, compte joint, livrets et épargne salariale,
tenir un budget prévu / réel et préparer ses projets d'épargne. Elle tourne dans
un conteneur Docker et s'utilise depuis le PC et le téléphone, **sur le réseau
local uniquement** : aucune donnée ne sort de la maison.

![Nos Comptes sur PC et sur téléphone](docs/images/apercu.webp)

## Ce qu'elle fait

- **Tous les comptes** : courant, joint, livrets (taux, plafond), épargne
  salariale PEE / PER (valorisations, date de disponibilité), espèces.
- **Budget mensuel** prévu / réel par catégorie, report du solde d'un mois sur
  l'autre, frais fixes et crédits à cocher, échéancier.
- **Import des relevés** OFX, QIF ou CSV de la banque, avec détection des
  doublons, rapprochement et règles de catégorisation ; import d'un historique
  tenu sur un classeur Excel.
- **Objectifs d'épargne** en enveloppes (un livret, plusieurs projets) et
  **alertes** : découvert, seuil, budgets dépassés, échéances en retard.
- **Bilan annuel**, graphiques, export CSV.
- **Sauvegardes** automatiques, copie possible sur un NAS.
- **Mises à jour** signalées dans le menu, installables d'un bouton (facultatif).
- **Installable** sur le téléphone, thème clair et sombre, **HTTPS local** avec
  un certificat généré par l'application.

## Captures

Données fictives (voir « Essayer avec des données de démonstration »).

| Budget du mois | Objectifs d'épargne |
|---|---|
| ![Budget prévu et réel du mois](docs/images/budget.webp) | ![Objectifs en enveloppes sur les livrets](docs/images/objectifs.webp) |
| **Épargne** | **Bilan annuel (thème sombre)** |
| ![Livrets et évolution de l'épargne](docs/images/epargne.webp) | ![Bilan annuel](docs/images/bilan.webp) |
| **Transactions** | **Échéances** |
| ![Liste des transactions](docs/images/transactions.webp) | ![Échéancier du mois](docs/images/echeances.webp) |

Sur le téléphone :

<p>
  <img src="docs/images/accueil-mobile.webp" alt="Accueil sur téléphone" width="190">
  <img src="docs/images/budget-mobile.webp" alt="Budget sur téléphone, thème sombre" width="190">
  <img src="docs/images/objectifs-mobile.webp" alt="Objectifs sur téléphone" width="190">
  <img src="docs/images/alertes-mobile.webp" alt="Alertes sur téléphone, thème sombre" width="190">
</p>

## Installation

Il faut une machine allumée en permanence, à **adresse IP fixe** : mini-serveur,
conteneur LXC ou VM Proxmox, NAS, Raspberry Pi (image amd64 et arm64). Les
commandes ci-dessous sont à lancer en `root` (sinon, avec `sudo`).

### 1. Installer Docker

Sur Debian ou Ubuntu, si Docker n'est pas déjà présent :

```bash
apt update && apt install -y curl ca-certificates
curl -fsSL https://get.docker.com | sh
docker run --rm hello-world       # vérifie que Docker fonctionne
docker compose version
```

**Conteneur LXC Proxmox** : active `nesting` et `keyctl`, depuis l'hôte Proxmox :

```bash
pct set <ID> --features nesting=1,keyctl=1
pct reboot <ID>
```

### 2. Récupérer les fichiers

Seuls `compose.yaml` et `.env` sont nécessaires, l'image est déjà construite :

```bash
mkdir -p /opt/noscomptes/data && cd /opt/noscomptes
U=https://raw.githubusercontent.com/William-De71/noscomptes/main
curl -fsSL $U/compose.yaml -o compose.yaml
curl -fsSL $U/.env.example -o .env
chown 1000:1000 data              # utilisateur du conteneur
chmod 600 .env                    # il contient le mot de passe
```

### 3. Configurer

Dans `.env` (`nano .env`), renseigne :

```bash
NOSCOMPTES_IMAGE=ghcr.io/william-de71/noscomptes:main
APP_PASSWORD=ton-mot-de-passe
TLS_HOSTS=192.168.1.50            # IP fixe du serveur ; vide = HTTP simple
```

`main` suit la branche principale ; une fois une version publiée, `latest` ou un
numéro (`1`, `1.0.0`) conviennent aussi. Le port se change avec
`NOSCOMPTES_PORT` (3003 par défaut).

### 4. Lancer

```bash
docker compose pull
docker compose up -d
docker compose ps                 # « healthy » après quelques secondes
```

Si `pull` répond `denied` ou `unauthorized`, l'image est encore privée sur
GitHub (voir « Intégration continue et versions »).

### 5. Installer le certificat et se connecter

Avec `TLS_HOSTS`, [installe le certificat](#installer-le-certificat) une fois sur
chaque appareil, puis ouvre `https://<ip-du-serveur>:3003`. Sans `TLS_HOSTS`,
ouvre simplement `http://<ip-du-serveur>:3003`.

### Commandes utiles

| Commande | Effet |
|---|---|
| `docker compose pull && docker compose up -d` | Mettre à jour |
| `docker compose logs -f` | Voir les journaux |
| `docker compose up -d` | Appliquer un changement de `.env` |
| `docker compose down` | Arrêter (les données restent dans `data/`) |

### Construire l'image depuis les sources

```bash
git clone https://github.com/William-De71/noscomptes.git && cd noscomptes
cp .env.example .env              # choisir APP_PASSWORD, sans NOSCOMPTES_IMAGE
docker compose up -d --build      # à relancer après une modification du code
```

### Mettre à jour

Le serveur demande à GitHub, toutes les 6 heures, le numéro de la dernière version
(aucune donnée n'est envoyée). Une nouvelle version est signalée dans le menu, et
**Réglages › Mises à jour** permet de vérifier tout de suite. Sur le serveur :
`docker compose pull && docker compose up -d`.

Pour avoir le bouton **Mettre à jour maintenant**, active
[Watchtower](https://github.com/nicholas-fedor/watchtower) dans `.env`, puis relance
`docker compose up -d` :

```bash
NOSCOMPTES_IMAGE=ghcr.io/<propriétaire>/noscomptes:latest
COMPOSE_PROFILES=updater
WATCHTOWER_TOKEN=<jeton>      # openssl rand -hex 32
```

La base est sauvegardée avant chaque mise à jour. Watchtower a accès à Docker, donc
à tout le serveur : il n'est joignable que par Nos Comptes, n'agit qu'à sa demande et
seulement sur lui. Le bouton demande une étiquette qui suit les versions (`latest`,
`1`), pas `1.0.0`, et une image publique.

### Essayer avec des données de démonstration

Un foyer fictif, sur une base à part (les vraies données ne sont pas touchées) :

```bash
npm install && npm run build
DATABASE_PATH=data/demo.db PORT=3010 node server.js   # crée la base, puis Ctrl+C
node scripts/demo-data.mjs data/demo.db
DATABASE_PATH=data/demo.db PORT=3010 node server.js   # http://localhost:3010
```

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
redirigée, sauf la page `/certificat`.

### Installer le certificat

À faire une fois par appareil. Les mêmes étapes sont affichées dans l'application.

**1. Télécharger** `noscomptes-ca.cer` depuis `http://<ip-du-serveur>:3003/certificat`
(accessible sans connexion). Si le navigateur passe de lui-même en `https://`,
accepte l'avertissement cette fois-ci (Avancé › Continuer vers le site) : la page
propose le même fichier. Ou en ligne de commande :

```bash
curl -fo noscomptes-ca.cer http://<ip-du-serveur>:3003/certificat/noscomptes-ca.cer
```

**2. L'installer** selon l'appareil :

| Appareil | Étapes |
|---|---|
| **Android** | Paramètres, chercher « certificat CA » › Installer quand même › choisir le fichier |
| **iPhone, iPad** | Télécharger avec **Safari** › Réglages › Profil téléchargé › Installer, puis Réglages › Général › Informations › Réglages des certificats › **activer la confiance totale** |
| **Windows** | Double-clic › Installer le certificat › Utilisateur actuel › magasin « Autorités de certification racines de confiance » |
| **Fedora** | `sudo trust anchor --store noscomptes-ca.cer` |
| **Debian, Ubuntu** | Importer le fichier dans le navigateur (lignes Firefox et Chrome) |
| **Mac** | Double-clic › Trousseau « Session », puis Se fier › « Toujours approuver » |
| **Firefox**, si l'avertissement persiste | Paramètres › Vie privée et sécurité › Afficher les certificats › Autorités › Importer, cocher « identifier des sites web » |
| **Chrome, Chromium sous Linux**, si l'avertissement persiste | `chrome://certificate-manager` › importer dans les certificats de confiance |

**3. Vérifier** : ferme complètement le navigateur, puis ouvre
`https://<ip-du-serveur>:3003`. L'avertissement doit avoir disparu. Utilise
exactement une adresse de `TLS_HOSTS`, le certificat ne vaut que pour elles.

**4. Sur le téléphone**, ajoute ensuite (ou de nouveau) l'application à l'écran
d'accueil depuis l'adresse en `https://`.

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
  Seule la recherche d'une nouvelle version interroge GitHub, sans envoyer de donnée.
- Conteneur non root, système de fichiers en lecture seule.
- **HTTPS local** facultatif (`TLS_HOSTS`), avec cookie de session `Secure`.
  Le protocole est fixé par le serveur, jamais par un en-tête du client.
- N'ouvre pas le port 3003 sur ta box (pas de redirection de port).

## Développement

```bash
npm install
npm run dev               # http://localhost:5173 (sans mot de passe si APP_PASSWORD est vide)
npm run check && npm test # types et comparaison des versions
npx drizzle-kit generate  # après une modification de src/lib/server/db/schema.ts
```

Stack : SvelteKit 3 (Svelte 5), Tailwind CSS 4, SQLite (better-sqlite3 et
Drizzle ORM). Les migrations de `drizzle/` sont appliquées au démarrage.
Les montants sont stockés en centimes.

```bash
npm run build && bash scripts/smoke-test.sh   # essai de démarrage HTTP, HTTPS et démo
```

### Intégration continue et versions

Les workflows GitHub Actions (`.github/workflows/`) :

| Workflow | Quand | Ce qu'il fait |
|---|---|---|
| `ci.yml` | push sur `main`, pull request | vérification des types, construction, essai de démarrage, construction et démarrage de l'image Docker (lecture seule, HTTPS) |
| `docker.yml` | push sur `main`, tag `v*` | publie l'image `ghcr.io/<propriétaire>/noscomptes` (amd64 et arm64) : `main` pour la branche, `1.2.3`, `1.2`, `1` et `latest` pour une version |
| `release.yml` | tag `v*` | crée la release GitHub avec les notes de changements |

Dependabot propose les mises à jour des dépendances, des actions et de l'image
de base.

**Publier une version** : mets à jour `version` dans `package.json`, commite,
puis crée et pousse le tag correspondant (`git tag v1.0.0 && git push origin v1.0.0`).
La release vérifie que le tag et `package.json` concordent. Au premier envoi,
l'image est privée sur GitHub : rends-la publique dans les réglages du paquet
(Packages › noscomptes › Package settings) si tu veux la récupérer sans
identifiant.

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
| 12. Mises à jour | Nouvelle version signalée, bouton de mise à jour (Watchtower) | ✅ |

## Licence

[MIT](LICENSE) © 2026 WiSaMaDe : utilisation, modification et redistribution
libres, y compris commerciales, en conservant la mention de copyright et la
licence. Le logiciel est fourni tel quel, sans garantie.
