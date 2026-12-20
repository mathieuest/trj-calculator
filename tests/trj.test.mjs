import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { getSite } from "../scripts/sites.js";
import { calculateTRJ, updateMatchTRJ } from "../scripts/trjCalculator.js";
import { updateMarketsTRJ, removeInjectedTRJ } from "../scripts/trjMarkets.js";
import { FIXTURES } from "./fixtures.mjs";

const INITIAL_ODDS = ["1,85", "3,20", "4,10"];
const UPDATED_ODDS = ["2,00", "3,20", "4,10"];

function setDocument(html) {
  const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`);
  globalThis.document = dom.window.document;
  return dom.window.document;
}

test("calculateTRJ calcule le taux de retour", () => {
  assert.equal(calculateTRJ(["2,00", "2,00"]), "100.00%");
  assert.equal(calculateTRJ(["4,00", "4,00"]), "200.00%");
});

for (const fixture of FIXTURES) {
  test(`${fixture.name}: mise à jour des TRJ de marché sans doublon`, () => {
    const site = getSite(fixture.hostname);
    setDocument(fixture.listMarketHtml(INITIAL_ODDS));

    updateMarketsTRJ(site);
    updateMarketsTRJ(site);

    const market = document.querySelector(site.listMarketSelector);
    let results = market.querySelectorAll(".trj-injected");
    assert.equal(results.length, 1);
    assert.equal(
      results[0].textContent,
      `TRJ: ${calculateTRJ(INITIAL_ODDS)}`
    );

    const oddsElements = market.querySelectorAll(site.oddsSelector);
    oddsElements[0].textContent = "2,00";
    updateMarketsTRJ(site);

    results = market.querySelectorAll(".trj-injected");
    assert.equal(results.length, 1);
    assert.equal(results[0].textContent, `TRJ: ${calculateTRJ(UPDATED_ODDS)}`);

    oddsElements[1].textContent = "-";
    updateMarketsTRJ(site);
    results = market.querySelectorAll(".trj-injected");
    assert.equal(results.length, 1);
    assert.equal(results[0].textContent, "TRJ: Non calculable");

    oddsElements[1].textContent = "3,20";
    oddsElements[1].remove();
    oddsElements[2].remove();
    updateMarketsTRJ(site);
    assert.equal(market.querySelectorAll(".trj-injected").length, 0);
  });

  test(`${fixture.name}: l'encart match se met à jour sans doublon`, () => {
    const site = getSite(fixture.hostname);
    setDocument(fixture.matchMarketHtml(INITIAL_ODDS));

    updateMatchTRJ(site);
    updateMatchTRJ(site);

    let widgets = document.querySelectorAll("#trj-widget");
    assert.equal(widgets.length, 1);
    assert.equal(
      widgets[0].textContent,
      `TRJ Calculé : ${calculateTRJ(INITIAL_ODDS)}`
    );

    const oddsElements = document
      .querySelector(site.matchMarketSelector)
      .querySelectorAll(site.oddsSelector);
    oddsElements[0].textContent = "2,00";
    updateMatchTRJ(site);

    widgets = document.querySelectorAll("#trj-widget");
    assert.equal(widgets.length, 1);
    assert.equal(
      widgets[0].textContent,
      `TRJ Calculé : ${calculateTRJ(UPDATED_ODDS)}`
    );

    oddsElements[0].textContent = "-";
    updateMatchTRJ(site);
    widgets = document.querySelectorAll("#trj-widget");
    assert.equal(widgets.length, 1);
    assert.equal(widgets[0].textContent, "TRJ non calculable : cote suspendue");

    oddsElements[0].textContent = "2,00";
    updateMatchTRJ(site);
    widgets = document.querySelectorAll("#trj-widget");
    assert.equal(widgets.length, 1);
    assert.equal(
      widgets[0].textContent,
      `TRJ Calculé : ${calculateTRJ(UPDATED_ODDS)}`
    );
  });
}

test("removeInjectedTRJ retire tous les TRJ injectés", () => {
  const fixture = FIXTURES[0];
  const site = getSite(fixture.hostname);
  setDocument(fixture.listMarketHtml(INITIAL_ODDS).repeat(2));

  updateMarketsTRJ(site);
  assert.equal(document.querySelectorAll(".trj-injected").length, 2);

  removeInjectedTRJ();
  assert.equal(document.querySelectorAll(".trj-injected").length, 0);
});
