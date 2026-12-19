export function readOdds(root, oddsSelector) {
  const odds = [];
  let invalidOdd = false;

  root.querySelectorAll(oddsSelector).forEach((element) => {
    const value = element.textContent.trim().replace(/\s+/g, "");
    if (isNaN(parseFloat(value.replace(",", ".")))) {
      invalidOdd = true;
    } else {
      odds.push(value);
    }
  });

  return { odds, invalidOdd };
}

export function getOdds(site, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const interval = 100;
    let elapsedTime = 0;

    const check = () => {
      const marketBlock = document.querySelector(site.matchMarketSelector);
      if (marketBlock) {
        const result = readOdds(marketBlock, site.oddsSelector);
        if (
          result.invalidOdd ||
          result.odds.length === 2 ||
          result.odds.length === 3
        ) {
          resolve(result);
          return;
        }
      }

      if (elapsedTime >= timeout) {
        reject(new Error("Cotes introuvables: " + site.matchMarketSelector));
        return;
      }

      elapsedTime += interval;
      setTimeout(check, interval);
    };

    check();
  });
}
