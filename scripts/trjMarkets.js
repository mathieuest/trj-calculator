import { calculateTRJ } from "./trjCalculator.js";
import { getTRJColor } from "./widget.js";
import { readOdds } from "./domUtils.js";

const observedSites = new Set();

function appendTRJ(marketElement, site, text, color) {
  const trjElement = document.createElement("div");
  trjElement.textContent = text;
  trjElement.style.fontWeight = "bold";
  trjElement.style.marginTop = "10px";
  trjElement.style.textAlign = "center";
  trjElement.style.color = color;

  const target =
    (site.insertSelector &&
      marketElement.querySelector(site.insertSelector)) ||
    marketElement;
  target.appendChild(trjElement);
}

// Retourne true quand le marché est traité (ou inutile), false si le rendu est incomplet.
function addTRJToMarket(marketElement, site) {
  const { odds, invalidOdd } = readOdds(marketElement, site.oddsSelector);

  if (invalidOdd) {
    console.log("Cote invalide détectée. TRJ non calculable pour ce match.");
    appendTRJ(marketElement, site, "TRJ: Non calculable", "#FF0000");
    return true;
  }

  if (odds.length > 3) return true;
  if (odds.length < 2) return false;

  const trj = calculateTRJ(odds);
  appendTRJ(marketElement, site, `TRJ: ${trj}`, getTRJColor(trj));
  return true;
}

function processMarkets(site) {
  document.querySelectorAll(site.listMarketSelector).forEach((marketElement) => {
    if (marketElement.hasAttribute("data-trj-processed")) return;

    try {
      if (addTRJToMarket(marketElement, site)) {
        marketElement.setAttribute("data-trj-processed", "true");
      }
    } catch (error) {
      console.error("Erreur lors du traitement d'un marché:", error);
    }
  });
}

export function observeMarkets(site) {
  processMarkets(site);

  if (observedSites.has(site)) return;
  observedSites.add(site);

  new MutationObserver(() => processMarkets(site)).observe(document.body, {
    childList: true,
    subtree: true,
  });
}
