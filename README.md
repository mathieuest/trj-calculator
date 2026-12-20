# TRJ Radar

<p align="center">
  <img src="branding/trj-radar-128.png" alt="Logo TRJ Radar" width="96">
</p>

**Le TRJ sous vos yeux.**

TRJ Radar est une extension Chrome qui affiche le Taux de Retour aux Joueurs (TRJ) des marchés paris sportifs sur Betclic, Winamax et Unibet, directement dans la page consultée.

L'extension est indépendante et non affiliée à Betclic, Winamax ou Unibet.

## Aperçu

### Betclic — page match

![Encart TRJ Calculé sur une page match Betclic](store/screenshots/01-match-betclic.png)

### Winamax — liste des marchés

![TRJ affiché sous un marché de la liste Winamax](store/screenshots/02-liste-winamax.png)

### Unibet — page match

![Encart TRJ Calculé sur une page match Unibet](store/screenshots/03-match-unibet.png)

## Fonctionnalités

- Calcule le TRJ des marchés à 2 ou 3 issues à partir des cotes affichées.
- Sur une page match : encart en bas de page avec le TRJ du marché principal.
- Dans les listes de marchés : TRJ affiché sous chaque marché concerné.
- Mise à jour automatique quand les cotes changent, sans recharger la page.
- Code couleur : rouge sous 80 %, orange sous 90 %, vert jusqu'à 100 %, bleu au-dessus de 100 %.
- Cote suspendue (« - ») : l'encart indique « TRJ non calculable : cote suspendue » ; la liste indique « TRJ: Non calculable ».
- Calcul 100 % local : aucune donnée n'est collectée, stockée ou transmise.

## Sites pris en charge

- [Betclic](https://www.betclic.fr/)
- [Winamax](https://www.winamax.fr/)
- [Unibet](https://www.unibet.fr/)

Les scripts de contenu s'exécutent uniquement sur ces trois domaines.

## Installation dans Chrome

L'extension n'est pas encore publiée sur le Chrome Web Store.

1. Installer les dépendances : `npm install`
2. Générer le paquet : `npm run build`
3. Ouvrir `chrome://extensions/` dans Chrome.
4. Activer le **mode développeur**.
5. Cliquer sur **Charger l'extension non empaquetée** et choisir le dossier du dépôt (celui qui contient `manifest.json`).

Un clic sur l'icône de l'extension permet aussi d'injecter le script dans l'onglet actif.

## Confidentialité

TRJ Radar ne collecte aucune donnée personnelle et ne communique avec aucun serveur. Les cotes lues restent dans la page.

Politique de confidentialité : https://mathieuest.github.io/trj-radar/

## Développement

Pré-requis : Node.js 22 ou plus récent et `zip`.

| Commande | Rôle |
| --- | --- |
| `npm test` | Lance les tests (unitaire, DOM, contenu, build du bundle). |
| `npm run build` | Construit `dist/main.js` et crée `extension.zip`. |
| `npm run check:live` | Vérifie les sélecteurs sur les sites en direct. |
| `npm run smoke:extension` | Teste l'extension réelle dans Chrome for Testing. |

La CI GitHub Actions lance `npm test` et `npm run build` sur chaque pull request vers `master`.

### Structure du dépôt

- `manifest.json`, `background.js` : manifeste MV3 et service worker.
- `scripts/` : sélecteurs des sites, lecture des cotes, calcul du TRJ, injection dans la page.
- `tests/` : tests automatisés et fixtures des trois sites.
- `store/` : éléments de la fiche Chrome Web Store (politique de confidentialité publiée sur GitHub Pages, justifications des permissions, description, captures).
- `icons/` : icônes de l'extension.
- `.github/workflows/` : CI des pull requests et publication de la politique de confidentialité.

## Limites

- L'extension dépend de la structure des pages de Betclic, Winamax et Unibet. Un changement de DOM peut nécessiter une mise à jour des sélecteurs.
- Sur un match terminé ou sans marché, aucun encart n'est affiché.
- L'extension affiche une information sur les cotes présentées et ne permet pas de placer de paris.

## Licence

ISC (voir `package.json`).
