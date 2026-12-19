import { readOdds } from "./domUtils.js";
import { createOrUpdateTRJWidget, removeTRJWidget } from "./widget.js";

export function calculateTRJ(odds) {
  const inverseSum = odds.reduce(
    (sum, odd) => sum + 1 / parseFloat(odd.replace(",", ".")),
    0
  );
  return ((1 / inverseSum) * 100).toFixed(2) + "%";
}

export function updateMatchTRJ(site) {
  const marketBlock = document.querySelector(site.matchMarketSelector);
  if (!marketBlock) {
    removeTRJWidget();
    return;
  }

  const { odds, invalidOdd } = readOdds(marketBlock, site.oddsSelector);
  if (invalidOdd || (odds.length !== 2 && odds.length !== 3)) {
    removeTRJWidget();
    return;
  }

  createOrUpdateTRJWidget(calculateTRJ(odds));
}
