const betclicOdds = (odds) =>
  odds
    .map(
      (odd) => `<button class="btn is-odd">
        <bc-button-label class="btn_label is-top"><span>Équipe</span></bc-button-label>
        <bcdk-bet-button-odds-animated class="btn_label">${odd}</bcdk-bet-button-odds-animated>
      </button>`
    )
    .join("");

const winamaxOdds = (odds) =>
  odds
    .map(
      (odd) => `<div class="odd-button-wrapper">
        <span class="odd-button-value"><span>${odd}</span></span>
      </div>`
    )
    .join("");

const unibetOdds = (odds) =>
  odds
    .map(
      (odd) => `<td class="psel-market__outcome">
        <psel-outcome>
          <button class="psel-outcome"><span class="psel-outcome__data">${odd}</span></button>
        </psel-outcome>
      </td>`
    )
    .join("");

export const FIXTURES = [
  {
    name: "Betclic",
    hostname: "www.betclic.fr",
    matchUrl:
      "https://www.betclic.fr/football-sfootball/espagne-laliga-c7/barcelone-real-sociedad-m1300879682596874",
    listUrl: "https://www.betclic.fr/football-sfootball",
    listMarketHtml: (odds) =>
      `<sports-default-markets class="market">${betclicOdds(odds)}</sports-default-markets>`,
    matchMarketHtml: (odds) =>
      `<sports-match-markets>
        <sports-markets-single-market>
          <div class="marketBox">${betclicOdds(odds)}</div>
        </sports-markets-single-market>
      </sports-match-markets>`,
  },
  {
    name: "Winamax",
    hostname: "www.winamax.fr",
    matchUrl: "https://www.winamax.fr/paris-sportifs/match/72221510",
    listUrl: "https://www.winamax.fr/paris-sportifs",
    listMarketHtml: (odds) =>
      `<div class="sc-koVVCZ hUEWjN bet-group-template">${winamaxOdds(odds)}</div>`,
    matchMarketHtml: (odds) =>
      `<div class="sc-fhgOCp cIWELj">
        <div class="sc-koVVCZ hUEWjN bet-group-template">${winamaxOdds(odds)}</div>
      </div>`,
  },
  {
    name: "Unibet",
    hostname: "www.unibet.fr",
    matchUrl:
      "https://www.unibet.fr/paris-football/chypre/d1-chypre/3402482/ano-famagouste-vs-apoll-limassol",
    listUrl: "https://www.unibet.fr/paris-football",
    listMarketHtml: (odds) =>
      `<psel-event-main>
        <psel-row-col>
          <table class="psel-market psel-market--row-col"><tbody><tr>${unibetOdds(odds)}</tr></tbody></table>
        </psel-row-col>
      </psel-event-main>`,
    matchMarketHtml: (odds) =>
      `<psel-sport-detail-market>
        <div class="psel-market-component__container">
          <psel-row-col>
            <table class="psel-market psel-market--row-col"><tbody><tr>${unibetOdds(odds)}</tr></tbody></table>
          </psel-row-col>
        </div>
      </psel-sport-detail-market>`,
  },
];
