# Justifications des permissions — TRJ Radar

Textes prêts à reporter dans le Chrome Web Store Developer Dashboard. Les versions française et anglaise disent la même chose.

## But unique de l'extension

**Français**

> Afficher le Taux de Retour aux Joueurs (TRJ) des marchés paris sportifs sur Betclic, Winamax et Unibet, directement dans la page consultée.

**English**

> Display the return-to-player rate (TRJ) for sports betting markets on Betclic, Winamax, and Unibet directly on the page being viewed.

## Permission `activeTab`

**Français**

> `activeTab` permet à l'extension d'accéder à l'onglet actif uniquement après un clic volontaire sur l'icône de l'extension, afin d'y injecter le script local de calcul du TRJ. Aucun autre onglet n'est accessible.

**English**

> `activeTab` lets the extension access the active tab only after the user clicks the extension icon, so it can inject the local TRJ calculation script there. No other tab is accessed.

## Permission `scripting`

**Français**

> `scripting` est utilisé par le service worker pour injecter le fichier local `dist/main.js` dans l'onglet actif via `chrome.scripting.executeScript`, après un clic sur l'icône. Le script lit les cotes de la page et affiche le TRJ localement. Aucun code distant n'est exécuté.

**English**

> `scripting` is used by the service worker to inject the local `dist/main.js` file into the active tab through `chrome.scripting.executeScript` after the user clicks the extension icon. The script reads odds on the page and displays the TRJ locally. No remote code is executed.

## Accès aux sites (content scripts)

**Français**

> Les scripts de contenu sont limités aux trois domaines pris en charge : `https://*.betclic.fr/*`, `https://*.unibet.fr/*` et `https://*.winamax.fr/*`. Cet accès sert uniquement à lire les cotes et les marchés affichés et à insérer le TRJ calculé dans la page. L'extension ne demande aucun accès global (`<all_urls>`) et ne lit aucune autre page.

**English**

> Content scripts are restricted to the three supported domains: `https://*.betclic.fr/*`, `https://*.unibet.fr/*`, and `https://*.winamax.fr/*`. This access is used only to read displayed odds and markets and to insert the calculated TRJ into the page. The extension does not request broad access (`<all_urls>`) and reads no other pages.

## Code distant

**Français**

> Non. L'extension ne charge aucun code distant. Tout le code est inclus dans le paquet (`dist/main.js`), et aucune ressource externe n'est chargée.

**English**

> No. The extension does not load any remote code. All code is included in the package (`dist/main.js`), and no external resources are loaded.

## Collecte et utilisation des données

**Français**

> TRJ Radar ne collecte aucune donnée utilisateur : aucune donnée personnelle, donnée de santé, donnée financière, information d'authentification, contenu de communication, donnée de localisation, historique de navigation, activité utilisateur ou contenu de site n'est collecté, stocké, transmis, vendu ou partagé. L'extension ne fait aucun suivi analytique et n'affiche aucune publicité. Les cotes lues restent dans la page et ne sont jamais envoyées.

**English**

> TRJ Radar collects no user data: no personally identifiable information, health data, financial data, authentication information, communications content, location data, web history, user activity, or website content is collected, stored, transmitted, sold, or shared. The extension has no analytics tracking and displays no ads. The odds read remain in the page and are never transmitted.

## Déclarations à cocher dans l'onglet « Privacy practices »

- Données collectées : **aucune** (ne cocher aucune catégorie).
- Vente de données : **non**.
- Utilisation ou transfert de données à des fins non liées au but unique : **non**.
- Utilisation de données pour évaluer la solvabilité ou à des fins de prêt : **non**.
- Code distant : **non**.
- URL de la politique de confidentialité : à renseigner après hébergement public de `store/privacy-policy.md`.
