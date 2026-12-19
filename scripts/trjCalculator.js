import { getOdds } from "./domUtils.js";
import { createOrUpdateTRJWidget } from "./widget.js";

export function calculateTRJ(odds) {
  const inverseSum = odds.reduce(
    (sum, odd) => sum + 1 / parseFloat(odd.replace(",", ".")),
    0
  );
  return ((1 / inverseSum) * 100).toFixed(2) + "%";
}

export function calculateAndDisplayTRJ(site) {
  getOdds(site)
    .then(({ odds, invalidOdd }) => {
      if (invalidOdd) {
        console.log("Cote invalide détectée. TRJ non calculable pour ce match.");
        return;
      }

      if (odds.length !== 2 && odds.length !== 3) {
        console.log(
          `Nombre de cotes détectées : ${odds.length}. Deux ou trois cotes sont nécessaires pour calculer un TRJ.`
        );
        return;
      }

      const trj = calculateTRJ(odds);
      console.log("TRJ calculé : " + trj);
      createOrUpdateTRJWidget(trj);
    })
    .catch((error) => {
      console.error("Erreur lors de l'obtention des cotes:", error);
    });
}
