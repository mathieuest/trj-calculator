import { getSite } from "./sites.js";
import { updateMatchTRJ } from "./trjCalculator.js";
import { updateMarketsTRJ, removeInjectedTRJ } from "./trjMarkets.js";
import { removeTRJWidget } from "./widget.js";

let currentUrl = window.location.href;
let refreshTimer;

function refresh() {
  if (window.location.href !== currentUrl) {
    currentUrl = window.location.href;
    removeTRJWidget();
    removeInjectedTRJ();
  }

  const site = getSite(window.location.hostname);
  if (!site) return;

  if (site.isMatchPage(currentUrl)) {
    updateMatchTRJ(site);
  } else {
    removeTRJWidget();
    updateMarketsTRJ(site);
  }
}

function scheduleRefresh() {
  if (refreshTimer) return;
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    refresh();
  }, 100);
}

function init() {
  refresh();

  new MutationObserver(scheduleRefresh).observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  window.addEventListener("popstate", scheduleRefresh);
  window.addEventListener("hashchange", scheduleRefresh);

  // Détecte aussi les navigations pushState/replaceState sans mutation DOM.
  setInterval(() => {
    if (window.location.href !== currentUrl) scheduleRefresh();
  }, 500);
}

if (!window.__trjCalculatorInitialized) {
  window.__trjCalculatorInitialized = true;

  // Un script injecté après l'événement load doit démarrer tout de suite.
  if (document.readyState === "complete") {
    init();
  } else {
    window.addEventListener("load", init, { once: true });
  }
}
