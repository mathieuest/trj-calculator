export function readOdds(root, oddsSelector) {
  const odds = [];
  let invalidCount = 0;

  root.querySelectorAll(oddsSelector).forEach((element) => {
    const value = element.textContent.trim().replace(/\s+/g, "");
    if (isNaN(parseFloat(value.replace(",", ".")))) {
      invalidCount += 1;
    } else {
      odds.push(value);
    }
  });

  return { odds, invalidOdd: invalidCount > 0, invalidCount };
}
