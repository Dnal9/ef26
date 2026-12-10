# Winter Cup · 3ᵉ édition — Site du tournoi

Site de suivi du tournoi eFootball **Winter Cup** : 30 équipes, 5 groupes de 6,
puis une **Coupe d'Or** et une **Coupe d'Argent**. Données en temps réel via Firebase.

## Format

- **Phase de groupes** : 5 groupes de 6 (A–E), 5 journées, 75 matchs.
  Chaque équipe affronte une fois les 5 autres de son groupe.
- **🥇 Coupe d'Or (16)** : les 3 premiers de chaque groupe + le meilleur 4ᵉ.
  Classés de 1 à 16 (1ᵉʳˢ, puis 2ᵉˢ, 3ᵉˢ, meilleur 4ᵉ) → 8ᵉˢ 1v16, 8v9, 4v13, 5v12, 2v15, 7v10, 3v14, 6v11.
- **🥈 Coupe d'Argent (8)** : les 4 autres 4ᵉˢ + les 4 meilleurs 5ᵉˢ → quarts 1v8, 4v5, 2v7, 3v6.
- Départage : points → différence de buts → buts marqués.

## Pages

| Page | Rôle |
|---|---|
| `index.html` | Accueil — prochain match, dernier résultat, leaders des groupes |
| `classement.html` | Les 5 groupes, zones Or/Argent, course aux places des 4ᵉˢ et 5ᵉˢ, probabilités |
| `matchs.html` | Les 5 journées — filtres par groupe et par statut |
| `eliminatoires.html` | Coupe d'Or et Coupe d'Argent (connecteurs SVG, chemin doré) |
| `statistiques.html` | Records + graphiques |
| `equipes.html` | Une fiche par équipe |
| `reglement.html` | Format, qualification, dates limites (compte à rebours), règles, récompenses |
| `face-a-face.html` | Bilan entre deux joueurs (Winter Cup + archive Final Chapter) — lien direct `?a=ID&b=ID` |
| `palmares.html` | Champions de chaque édition + classement de tous les temps |
| `pronos.html` | Pronostics pour le fun : vainqueurs des Coupes d'Or (+10) et d'Argent (+5) avec fiche (groupe, calendrier, Final Chapter, chances de titre simulées), scores des matchs (3 pts exact, 1 pt bon résultat), classement des pronostiqueurs. Données dans le nœud Firebase `pronos` |
| `admin.html` | Espace organisateur (mot de passe dans `js/pages/admin.js`, variable `ADMIN_PW`) |
| `final-chapter/` | **Archive** de l'édition précédente (lecture seule) |

## Données (Firebase)

- La Winter Cup est stockée dans le nœud **`wintercup`**.
- Le Final Chapter reste intact dans le nœud **`tournament`** (lu par `final-chapter/`).
- Au premier chargement, si `wintercup` est vide, le site y écrit les 30 équipes et
  leurs chapeaux (`js/store.js`, `WC_TEAMS`) — **sans groupes** : le tirage se fait dans l'admin.

## Admin

- **Tirage** — tirage au sort **unique** : une équipe de chaque chapeau par groupe (hasard
  `crypto`). Il génère les groupes et le calendrier, puis les **verrouille**.
  Seule la **réinitialisation complète** (Outils, confirmation « RESET ») permet de recommencer ;
  elle garde les 30 équipes (noms, PE, chapeaux).
- **Scores** — saisis les deux scores d'un match pour le valider.
- **Équipes** — noms et PE ; chapeaux modifiables seulement avant le tirage.
- **Coupes** — clique le vainqueur de chaque match, ✕ pour annuler.
- **Export** — PNG / PDF des classements, groupes, calendrier, stats et coupes.

## Réglages (`js/config.js`)

Dates du tournoi, **récompenses**, **dates limites par défaut** (modifiables ensuite dans
Admin → Outils → Dates limites), éditions du palmarès et barème du classement cumulé.

## Partage et application

- Boutons **Partager** (groupe, journée, coupes) : image générée dans le navigateur, envoyée
  via le menu de partage du téléphone (WhatsApp…) ou téléchargée sur ordinateur.
- **Application installable** (PWA) : `manifest.webmanifest`, `sw.js` (réseau d'abord, cache hors
  connexion), icônes dans `assets/icons/`. Bouton « Installer » quand le navigateur le propose ;
  sur iPhone : Safari → Partager → « Sur l'écran d'accueil ».

## Structure

```
css/  tokens.css · base.css · components.css · pages/*.css · theme.css (refonte, chargée en dernier)
js/   config.js (réglages) · store.js (données) · logic.js (calculs purs) · archive.js (Final Chapter, lecture seule)
      components.js · icons.js (SVG) · utils.js · export.js (images) · pages/*.js
assets/  logo-wintercup.svg, favicon.svg
final-chapter/  copie figée de l'ancien site (archive)
```
