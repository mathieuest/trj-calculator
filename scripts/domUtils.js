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
