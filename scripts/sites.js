// Sélecteurs vérifiés sur le DOM réel de chaque plateforme.
// Unibet et ParionsSport utilisent le même front (balises psel-*).
const PSEL = {
  hosts: ["unibet.fr", "enligne.parionssport.fdj.fr"],
  isMatchPage: (url) => /\/\d+\//.test(url),
  matchMarketSelector: "psel-row-col",
  listMarketSelector: "psel-event-main",
  oddsSelector: ".psel-outcome__data",
  insertSelector: "psel-row-col",
};

export const SITES = [
  {
    hosts: ["betclic.fr"],
    isMatchPage: (url) => /-m\d{4,}/.test(url),
    matchMarketSelector: "sports-match-markets .marketBox",
    listMarketSelector: "sports-default-markets",
    oddsSelector: ".btn.is-odd .btn_label:not(.is-top)",
    insertSelector: null,
  },
  {
    hosts: ["winamax.fr"],
    isMatchPage: (url) => /\/match\//.test(url),
    matchMarketSelector: ".bet-group-template",
    listMarketSelector: ".bet-group-template",
    oddsSelector: ".odd-button-value",
    insertSelector: null,
  },
  PSEL,
];

export function getSite(hostname) {
  return SITES.find((site) =>
    site.hosts.some((host) => hostname.includes(host))
  );
}
