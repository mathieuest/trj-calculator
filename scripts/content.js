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

function nodeTouchesAny(node, selectors) {
  if (!node || node.nodeType !== Node.ELEMENT_NODE) return false;
  return selectors.some(
    (selector) =>
      node.matches(selector) || Boolean(node.querySelector(selector))
  );
}

function isRelevantMutation(mutation, site) {
  if (window.location.href !== currentUrl) return true;

  const target =
    mutation.target.nodeType === Node.ELEMENT_NODE
      ? mutation.target
      : mutation.target.parentElement;

  if (target?.closest("#trj-widget, .trj-injected")) return false;

  const selectors = [
    site.oddsSelector,
    site.matchMarketSelector,
    site.listMarketSelector,
  ];

  if (mutation.type === "characterData") {
    return Boolean(target?.closest(site.oddsSelector));
  }

  if (target?.closest(site.oddsSelector)) return true;

  const changedNodes = [...mutation.addedNodes, ...mutation.removedNodes];
  return changedNodes.some(
    (node) =>
      nodeTouchesAny(node, selectors) &&
      !(node.nodeType === Node.ELEMENT_NODE &&
        node.matches(".trj-injected, #trj-widget"))
  );
}

function init() {
  refresh();

  new MutationObserver((mutations) => {
    const site = getSite(window.location.hostname);
    if (!site) return;
    if (mutations.some((mutation) => isRelevantMutation(mutation, site))) {
      scheduleRefresh();
    }
  }).observe(document.body, {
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
