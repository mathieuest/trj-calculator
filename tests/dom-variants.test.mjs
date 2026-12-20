import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { getSite } from "../scripts/sites.js";
import { calculateTRJ, updateMatchTRJ } from "../scripts/trjCalculator.js";
import { updateMarketsTRJ } from "../scripts/trjMarkets.js";
import { readOdds } from "../scripts/domUtils.js";
import { FIXTURES } from "./fixtures.mjs";

const ODDS = ["1,85", "3,20", "4,10"];
const TWO_ODDS = ["2,00", "2,00"];

function setDocument(html) {
  const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`);
  globalThis.document = dom.window.document;
  return dom.window.document;
}

for (const fixture of FIXTURES) {
  const site = getSite(fixture.hostname);

  test(`${fixture.name}: liste accepte 2 ou 3 cotes et ignore 4+ cotes`, () => {
    for (const odds of [TWO_ODDS, ODDS]) {
      const document = setDocument(fixture.listMarketHtml(odds));
      updateMarketsTRJ(site);
      const market = document.querySelector(site.listMarketSelector);
      const injected = market.querySelectorAll(".trj-injected");
      assert.equal(injected.length, 1);
      assert.equal(injected[0].textContent, `TRJ: ${calculateTRJ(odds)}`);
    }

    const document = setDocument(
      fixture.listMarketHtml(["2,00", "3,00", "4,00", "5,00"])
    );
    updateMarketsTRJ(site);
    assert.equal(document.querySelectorAll(".trj-injected").length, 0);
  });

  test(`${fixture.name}: match accepte 2 ou 3 cotes et retire l'encart avec 4+ cotes`, () => {
    for (const odds of [TWO_ODDS, ODDS]) {
      const document = setDocument(fixture.matchMarketHtml(odds));
      updateMatchTRJ(site);
      const widgets = document.querySelectorAll("#trj-widget");
      assert.equal(widgets.length, 1);
      assert.equal(widgets[0].textContent, `TRJ Calculé : ${calculateTRJ(odds)}`);
    }

    const document = setDocument(
      fixture.matchMarketHtml(["2,00", "3,00", "4,00", "5,00"])
    );
    updateMatchTRJ(site);
    assert.equal(document.querySelectorAll("#trj-widget").length, 0);
  });

  test(`${fixture.name}: cote suspendue rend le marché non calculable`, () => {
    const html =
      fixture.listMarketHtml(["-", "3,20", "4,10"]) +
      fixture.listMarketHtml(ODDS);
    const document = setDocument(html);
    updateMarketsTRJ(site);

    const markets = document.querySelectorAll(site.listMarketSelector);
    assert.equal(markets.length, 2);
    assert.equal(
      markets[0].querySelector(".trj-injected").textContent,
      "TRJ: Non calculable"
    );
    assert.equal(
      markets[1].querySelector(".trj-injected").textContent,
      `TRJ: ${calculateTRJ(ODDS)}`
    );

    const matchDocument = setDocument(
      fixture.matchMarketHtml(["-", "3,20", "4,10"])
    );
    updateMatchTRJ(site);
    const widgets = matchDocument.querySelectorAll("#trj-widget");
    assert.equal(widgets.length, 1);
    assert.equal(widgets[0].textContent, "TRJ non calculable : cote suspendue");
  });

  test(`${fixture.name}: match avec 2 cotes dont une suspendue affiche l'état suspendu`, () => {
    const document = setDocument(fixture.matchMarketHtml(["-", "2,00"]));
    updateMatchTRJ(site);
    const widgets = document.querySelectorAll("#trj-widget");
    assert.equal(widgets.length, 1);
    assert.equal(widgets[0].textContent, "TRJ non calculable : cote suspendue");
  });

  test(`${fixture.name}: match avec 4 issues dont une suspendue retire l'encart`, () => {
    const document = setDocument(
      fixture.matchMarketHtml(["-", "3,00", "4,00", "5,00"])
    );
    updateMatchTRJ(site);
    assert.equal(document.querySelectorAll("#trj-widget").length, 0);
  });

  test(`${fixture.name}: virgule et point donnent le même TRJ`, () => {
    const dotOdds = ["1.85", "3.20", "4.10"];
    const expected = calculateTRJ(ODDS);
    assert.equal(calculateTRJ(dotOdds), expected);

    for (const odds of [ODDS, dotOdds]) {
      const document = setDocument(fixture.listMarketHtml(odds));
      const market = document.querySelector(site.listMarketSelector);
      const read = readOdds(market, site.oddsSelector);
      assert.equal(read.invalidOdd, false);
      updateMarketsTRJ(site);
      assert.equal(
        market.querySelector(".trj-injected").textContent,
        `TRJ: ${expected}`
      );
    }

    for (const odds of [ODDS, dotOdds]) {
      const document = setDocument(fixture.matchMarketHtml(odds));
      updateMatchTRJ(site);
      const widgets = document.querySelectorAll("#trj-widget");
      assert.equal(widgets.length, 1);
      assert.equal(widgets[0].textContent, `TRJ Calculé : ${expected}`);
    }
  });

  test(`${fixture.name}: marché sans cible d'insertion retombe sur le marché`, () => {
    let html = fixture.listMarketHtml(ODDS);
    if (site.insertSelector) {
      html = html
        .replaceAll(`<${site.insertSelector}>`, "")
        .replaceAll(`</${site.insertSelector}>`, "");
    }

    const document = setDocument(html);
    updateMarketsTRJ(site);
    const market = document.querySelector(site.listMarketSelector);
    if (site.insertSelector) {
      assert.equal(market.querySelector(site.insertSelector), null);
    }
    const injected = market.querySelector(".trj-injected");
    assert.ok(injected);
    assert.equal(injected.parentElement, market);
    assert.equal(injected.textContent, `TRJ: ${calculateTRJ(ODDS)}`);
  });

  test(`${fixture.name}: marché supprimé puis re-rendu sans doublon`, () => {
    const updatedOdds = ["2,00", "3,20", "4,10"];

    const listDocument = setDocument(
      fixture.listMarketHtml(ODDS).repeat(2)
    );
    updateMarketsTRJ(site);
    assert.equal(listDocument.querySelectorAll(".trj-injected").length, 2);

    listDocument.querySelector(site.listMarketSelector).remove();
    updateMarketsTRJ(site);
    assert.equal(listDocument.querySelectorAll(site.listMarketSelector).length, 1);
    assert.equal(listDocument.querySelectorAll(".trj-injected").length, 1);

    listDocument.body.innerHTML = fixture.listMarketHtml(updatedOdds);
    updateMarketsTRJ(site);
    assert.equal(listDocument.querySelectorAll(site.listMarketSelector).length, 1);
    assert.equal(listDocument.querySelectorAll(".trj-injected").length, 1);
    assert.equal(
      listDocument.querySelector(".trj-injected").textContent,
      `TRJ: ${calculateTRJ(updatedOdds)}`
    );

    const matchDocument = setDocument(fixture.matchMarketHtml(ODDS));
    updateMatchTRJ(site);
    assert.equal(matchDocument.querySelectorAll("#trj-widget").length, 1);

    matchDocument.querySelector(site.matchMarketSelector).remove();
    updateMatchTRJ(site);
    assert.equal(matchDocument.querySelectorAll("#trj-widget").length, 0);

    matchDocument.body.innerHTML = fixture.matchMarketHtml(updatedOdds);
    updateMatchTRJ(site);
    assert.equal(matchDocument.querySelectorAll("#trj-widget").length, 1);
    assert.equal(
      matchDocument.querySelector("#trj-widget").textContent,
      `TRJ Calculé : ${calculateTRJ(updatedOdds)}`
    );
  });
}

test("Winamax : le DOM réel d'une page match active expose .bet-group-template et calcule le TRJ", () => {
  const odds = ["1,02", "22", "50"];
  const outcome = (label, odd) => `
    <div class="sc-kMEpbU eofkvN sc-dLKNRh sKNpq">
      <div class="sc-iCunDJ fzeTMz bet-group-outcome-odd">
        <div class="sc-elomxs jPRUfW sc-kBcFBM bXqlju odd-button-wrapper">
          <div class="sc-tSoMJ clSlbV">
            <div class="sc-kLTbJr gTMiQy">${label}</div>
            <div class="sc-hYtBJs lhDVJR">
              <span class="sc-dcbbvR kXHjvY odd-button-value"><span class="sc-kodNMj dGbPco">${odd}</span></span>
            </div>
          </div>
        </div>
      </div>
    </div>`;

  const html = `
    <div class="sc-fhgOCp cIWELj sc-jCYNcM bJoFHr">
      <div class="sc-koVVCZ hUEWjN bet-group-template">
        ${outcome("FC Barcelone", odds[0])}
        ${outcome("Match nul", odds[1])}
        ${outcome("Real Sociedad", odds[2])}
      </div>
    </div>`;

  const site = getSite("www.winamax.fr");
  const document = setDocument(html);
  const market = document.querySelector(site.matchMarketSelector);

  assert.ok(market, "sélecteur match Winamax introuvable sur le DOM live");
  const read = readOdds(market, site.oddsSelector);
  assert.deepEqual(read.odds, odds);
  assert.equal(read.invalidOdd, false);

  updateMatchTRJ(site);
  let widgets = document.querySelectorAll("#trj-widget");
  assert.equal(widgets.length, 1);
  assert.equal(widgets[0].textContent, `TRJ Calculé : ${calculateTRJ(odds)}`);

  const firstOdd = market.querySelector(site.oddsSelector).querySelector("span");
  firstOdd.textContent = "-";
  updateMatchTRJ(site);
  widgets = document.querySelectorAll("#trj-widget");
  assert.equal(widgets.length, 1);
  assert.equal(widgets[0].textContent, "TRJ non calculable : cote suspendue");

  firstOdd.textContent = odds[0];
  updateMatchTRJ(site);
  widgets = document.querySelectorAll("#trj-widget");
  assert.equal(widgets.length, 1);
  assert.equal(widgets[0].textContent, `TRJ Calculé : ${calculateTRJ(odds)}`);
});
