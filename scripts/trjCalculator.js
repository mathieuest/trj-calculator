import { readOdds } from "./domUtils.js";
import {
  createOrUpdateTRJWidget,
  removeTRJWidget,
  TRJ_SUSPENDED,
} from "./widget.js";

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

  const { odds, invalidOdd, invalidCount } = readOdds(
    marketBlock,
    site.oddsSelector
  );
  const outcomeCount = odds.length + invalidCount;
  if (outcomeCount !== 2 && outcomeCount !== 3) {
    removeTRJWidget();
    return;
  }

  if (invalidOdd) {
    createOrUpdateTRJWidget(TRJ_SUSPENDED.value, {
      label: TRJ_SUSPENDED.label,
      color: TRJ_SUSPENDED.color,
    });
    return;
  }

  createOrUpdateTRJWidget(calculateTRJ(odds));
}
