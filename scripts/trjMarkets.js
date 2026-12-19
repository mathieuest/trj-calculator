import { calculateTRJ } from "./trjCalculator.js";
import { getTRJColor } from "./widget.js";
import { readOdds } from "./domUtils.js";

const TRJ_CLASS = "trj-injected";

export function removeInjectedTRJ() {
  document
    .querySelectorAll("." + TRJ_CLASS)
    .forEach((element) => element.remove());
}

function updateMarketTRJ(marketElement, site) {
  const { odds, invalidOdd } = readOdds(marketElement, site.oddsSelector);
  let trjElement = marketElement.querySelector("." + TRJ_CLASS);

  let text;
  let color;

  if (invalidOdd) {
    text = "TRJ: Non calculable";
    color = "#FF0000";
  } else if (odds.length === 2 || odds.length === 3) {
    const trj = calculateTRJ(odds);
    text = `TRJ: ${trj}`;
    color = getTRJColor(trj);
  } else {
    if (trjElement) trjElement.remove();
    return;
  }

  if (!trjElement) {
    trjElement = document.createElement("div");
    trjElement.className = TRJ_CLASS;
    trjElement.style.fontWeight = "bold";
    trjElement.style.marginTop = "10px";
    trjElement.style.textAlign = "center";

    const target =
      (site.insertSelector &&
        marketElement.querySelector(site.insertSelector)) ||
      marketElement;
    target.appendChild(trjElement);
  }

  if (trjElement.dataset.trj === text) return;
  trjElement.dataset.trj = text;
  trjElement.textContent = text;
  trjElement.style.color = color;
}

export function updateMarketsTRJ(site) {
  document.querySelectorAll(site.listMarketSelector).forEach((marketElement) => {
    try {
      updateMarketTRJ(marketElement, site);
    } catch (error) {
      console.error("Erreur lors du traitement d'un marché:", error);
    }
  });
}
