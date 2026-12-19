import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { getSite } from "../scripts/sites.js";
import { readOdds } from "../scripts/domUtils.js";
import { FIXTURES } from "./fixtures.mjs";

const ODDS = ["1,85", "3,20", "4,10"];

test("un site est configuré pour chaque bookmaker ciblé", () => {
  for (const fixture of FIXTURES) {
    const site = getSite(fixture.hostname);
    assert.ok(site, `${fixture.name} absent de la configuration`);
    assert.equal(site.isMatchPage(fixture.matchUrl), true);
    assert.equal(site.isMatchPage(fixture.listUrl), false);
  }
  assert.equal(getSite("enligne.parionssport.fdj.fr"), undefined);
});

for (const fixture of FIXTURES) {
  test(`${fixture.name}: les sélecteurs trouvent les marchés et les cotes`, () => {
    const site = getSite(fixture.hostname);

    const listDom = new JSDOM(`<body>${fixture.listMarketHtml(ODDS)}</body>`);
    const listDocument = listDom.window.document;
    const listMarkets = listDocument.querySelectorAll(site.listMarketSelector);
    assert.equal(listMarkets.length, 1, "marché de liste introuvable");
    const listOdds = readOdds(listMarkets[0], site.oddsSelector);
    assert.deepEqual(listOdds.odds, ODDS);
    assert.equal(listOdds.invalidOdd, false);
    if (site.insertSelector) {
      assert.ok(
        listMarkets[0].querySelector(site.insertSelector),
        "cible d'insertion introuvable"
      );
    }

    const matchDom = new JSDOM(`<body>${fixture.matchMarketHtml(ODDS)}</body>`);
    const matchDocument = matchDom.window.document;
    const matchMarket = matchDocument.querySelector(site.matchMarketSelector);
    assert.ok(matchMarket, "marché de page match introuvable");
    const matchOdds = readOdds(matchMarket, site.oddsSelector);
    assert.deepEqual(matchOdds.odds, ODDS);
    assert.equal(matchOdds.invalidOdd, false);
  });

  test(`${fixture.name}: une cote suspendue est détectée`, () => {
    const site = getSite(fixture.hostname);
    const dom = new JSDOM(
      `<body>${fixture.listMarketHtml(["-", "3,20", "4,10"])}</body>`
    );
    const market = dom.window.document.querySelector(site.listMarketSelector);
    const result = readOdds(market, site.oddsSelector);
    assert.equal(result.invalidOdd, true);
    assert.deepEqual(result.odds, ["3,20", "4,10"]);
  });
}
