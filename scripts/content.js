import { getSite } from "./sites.js";
import { calculateAndDisplayTRJ } from "./trjCalculator.js";
import { observeMarkets } from "./trjMarkets.js";
import { monitorURLChange } from "./urlMonitor.js";

function handlePageLogic() {
  const site = getSite(window.location.hostname);
  if (!site) return;

  if (site.isMatchPage(window.location.href)) {
    calculateAndDisplayTRJ(site);
  } else {
    observeMarkets(site);
  }
}

function init() {
  handlePageLogic();
  monitorURLChange(handlePageLogic);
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
