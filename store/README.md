# Éléments Chrome Web Store — TRJ Radar

Ce dossier prépare la fiche Chrome Web Store sans rien publier.

## Contenu

- `screenshots/01-match-betclic.png` : page match Betclic, encart TRJ du marché principal (1280×800).
- `screenshots/02-liste-winamax.png` : liste Paris sportifs Winamax avec TRJ injecté (1280×800).
- `screenshots/03-match-unibet.png` : page match Unibet, encart TRJ du marché principal (1280×800).
- `privacy-policy.md` : politique de confidentialité, publiée via GitHub Pages à l'adresse https://mathieuest.github.io/trj-calculator/.
- `permission-justifications.md` : but unique, justifications des permissions et déclarations de données.
- `listing.md` : fiche du magasin (nom, résumé, description détaillée, catégorie, captures, assistance).

## À propos des captures

Les captures ont été réalisées le 19 décembre 2026 dans Chrome for Testing avec l'extension réelle chargée.

- Les pages sont les vraies pages de Betclic, Winamax et Unibet.
- Le navigateur utilisait un profil temporaire anonyme, supprimé après la capture : aucun compte connecté, aucun historique conservé.
- Les bandeaux cookies et fenêtres promotionnelles ont été refusés ou masqués avant la capture.
- Aucune donnée personnelle n'apparaît : les pages affichent seulement les boutons de connexion/inscription et un panier vide.
- Les cotes et les TRJ affichés sont réels au moment de la capture et peuvent évoluer ensuite.
- Les marques et interfaces appartiennent à leurs propriétaires respectifs ; TRJ Radar reste une extension indépendante.

## Avant soumission

1. Renseigner l'URL de la politique de confidentialité dans la fiche : https://mathieuest.github.io/trj-calculator/ (publiée par le workflow `.github/workflows/pages.yml`).
2. Générer `extension.zip` avec `npm run build` puis le téléverser.
3. Reporter le nom, le résumé, la description détaillée et la catégorie de `listing.md` dans l'onglet « Store listing ».
4. Ajouter les captures dans l'ordre 01, 02, 03.
5. Reporter les textes de `permission-justifications.md` dans les champs correspondants.
6. Ne cocher aucune catégorie de données collectées.
