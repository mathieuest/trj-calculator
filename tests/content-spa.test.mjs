import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { getSite } from "../scripts/sites.js";
import { FIXTURES } from "./fixtures.mjs";
import { calculateTRJ } from "../scripts/trjCalculator.js";

const ODDS = ["1,85", "3,20", "4,10"];
let importCounter = 0;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(assertion, timeout = 1500) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (assertion()) return;
    await sleep(20);
  }
  assert.fail("Condition non remplie avant expiration");
}

function setOddsText(element, value) {
  let leaf = element;
  while (leaf.firstElementChild) leaf = leaf.firstElementChild;
  const textNode = [...leaf.childNodes].find((node) => node.nodeType === 3);
  assert.ok(textNode, "nœud texte de cote introuvable");
  textNode.nodeValue = value;
}

async function openPage(html, url) {
  const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, {
    url,
  });
  const intervals = [];
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    MutationObserver: globalThis.MutationObserver,
    Node: globalThis.Node,
    setInterval: globalThis.setInterval,
  };

  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.MutationObserver = dom.window.MutationObserver;
  globalThis.Node = dom.window.Node;
  globalThis.setInterval = (callback) => {
    intervals.push(callback);
    return intervals.length;
  };

  await import(`../scripts/content.js?spa-test=${++importCounter}`);
  if (dom.window.document.readyState !== "complete") {
    dom.window.dispatchEvent(new dom.window.Event("load"));
  }

  return {
    document: dom.window.document,
    window: dom.window,
    tickInterval() {
      intervals.forEach((callback) => callback());
    },
    cleanup() {
      dom.window.close();
      globalThis.window = previous.window;
      globalThis.document = previous.document;
      globalThis.MutationObserver = previous.MutationObserver;
      globalThis.Node = previous.Node;
      globalThis.setInterval = previous.setInterval;
    },
  };
}

for (const fixture of FIXTURES) {
  const site = getSite(fixture.hostname);

  test(`content.js met à jour une cote sans doublon (${fixture.name})`, async (t) => {
    const page = await openPage(fixture.listMarketHtml(ODDS), fixture.listUrl);
    t.after(() => page.cleanup());
    const { document } = page;
    const market = document.querySelector(site.listMarketSelector);

    await waitFor(() => market.querySelectorAll(".trj-injected").length === 1);
    assert.equal(
      market.querySelector(".trj-injected").textContent,
      `TRJ: ${calculateTRJ(ODDS)}`
    );

    setOddsText(market.querySelector(site.oddsSelector), "2,00");

    const updatedOdds = ["2,00", "3,20", "4,10"];
    await waitFor(
      () =>
        market.querySelector(".trj-injected")?.textContent ===
        `TRJ: ${calculateTRJ(updatedOdds)}`
    );
    assert.equal(market.querySelectorAll(".trj-injected").length, 1);
  });

  test(`content.js ignore les mutations non utiles et traite les marchés ajoutés (${fixture.name})`, async (t) => {
    const page = await openPage(fixture.listMarketHtml(ODDS), fixture.listUrl);
    t.after(() => page.cleanup());
    const { document } = page;
    const market = document.querySelector(site.listMarketSelector);

    await waitFor(() => market.querySelectorAll(".trj-injected").length === 1);
    market.querySelector(".trj-injected").remove();

    const noise = document.createElement("div");
    noise.textContent = "bruit";
    document.body.appendChild(noise);
    await sleep(200);
    assert.equal(document.querySelectorAll(".trj-injected").length, 0);

    setOddsText(market.querySelector(site.oddsSelector), "2,00");
    await waitFor(() => document.querySelectorAll(".trj-injected").length === 1);

    const clone = market.cloneNode(true);
    clone.querySelectorAll(".trj-injected").forEach((element) => element.remove());
    document.body.appendChild(clone);
    await waitFor(() => document.querySelectorAll(".trj-injected").length === 2);
    assert.equal(clone.querySelectorAll(".trj-injected").length, 1);
  });

  test(`content.js gère suppression et re-rendu d'un marché (${fixture.name})`, async (t) => {
    const page = await openPage(
      fixture.listMarketHtml(ODDS).repeat(2),
      fixture.listUrl
    );
    t.after(() => page.cleanup());
    const { document } = page;

    await waitFor(() => document.querySelectorAll(".trj-injected").length === 2);
    const markets = document.querySelectorAll(site.listMarketSelector);
    markets[1].querySelector(".trj-injected").remove();
    markets[0].remove();
    await waitFor(
      () =>
        document.querySelectorAll(site.listMarketSelector).length === 1 &&
        document.querySelectorAll(".trj-injected").length === 1
    );

    const newOdds = ["2,00", "3,20", "4,10"];
    document.body.innerHTML = fixture.listMarketHtml(newOdds);
    await waitFor(
      () =>
        document.querySelectorAll(".trj-injected").length === 1 &&
        document.querySelector(".trj-injected").textContent ===
          `TRJ: ${calculateTRJ(newOdds)}`
    );
  });

  test(`content.js gère replaceState, popstate, hashchange et les cycles liste ↔ match (${fixture.name})`, async (t) => {
    const listOdds = ["1,85", "3,20", "4,10"];
    const page = await openPage(
      fixture.listMarketHtml(listOdds).repeat(2),
      fixture.listUrl
    );
    t.after(() => page.cleanup());
    const { document, window } = page;

    await waitFor(() => document.querySelectorAll(".trj-injected").length === 2);
    for (const element of document.querySelectorAll(".trj-injected")) {
      assert.equal(element.textContent, `TRJ: ${calculateTRJ(listOdds)}`);
    }

    // Liste -> match via pushState + popstate, sans mutation DOM préalable.
    window.history.pushState({}, "", fixture.matchUrl);
    window.dispatchEvent(new window.PopStateEvent("popstate"));
    await waitFor(() => document.querySelectorAll(".trj-injected").length === 0);

    const matchOdds = ["2,10", "3,10", "3,40"];
    document.body.innerHTML = fixture.matchMarketHtml(matchOdds);
    await waitFor(
      () =>
        document.querySelector("#trj-widget")?.textContent ===
        `TRJ Calculé : ${calculateTRJ(matchOdds)}`
    );
    assert.equal(document.querySelectorAll("#trj-widget").length, 1);
    assert.equal(document.querySelectorAll(".trj-injected").length, 0);

    // Match -> liste via replaceState, détecté par l'intervalle de contrôle d'URL.
    window.history.replaceState({}, "", fixture.listUrl);
    page.tickInterval();
    await waitFor(() => document.querySelectorAll("#trj-widget").length === 0);

    const listOdds2 = ["2,00", "3,20", "4,10"];
    document.body.innerHTML = fixture.listMarketHtml(listOdds2).repeat(2);
    await waitFor(
      () =>
        document.querySelectorAll(".trj-injected").length === 2 &&
        document.querySelectorAll("#trj-widget").length === 0
    );
    for (const element of document.querySelectorAll(".trj-injected")) {
      assert.equal(element.textContent, `TRJ: ${calculateTRJ(listOdds2)}`);
    }

    // Liste -> match via hashchange.
    window.history.pushState({}, "", `${fixture.matchUrl}#live`);
    window.dispatchEvent(new window.HashChangeEvent("hashchange"));
    await waitFor(() => document.querySelectorAll(".trj-injected").length === 0);

    const matchOdds2 = ["2,20", "3,00", "3,80"];
    document.body.innerHTML = fixture.matchMarketHtml(matchOdds2);
    await waitFor(
      () =>
        document.querySelector("#trj-widget")?.textContent ===
        `TRJ Calculé : ${calculateTRJ(matchOdds2)}`
    );
    assert.equal(document.querySelectorAll("#trj-widget").length, 1);
    assert.equal(document.querySelectorAll(".trj-injected").length, 0);

    // Match -> liste via popstate, puis vérification d'absence de doublon.
    window.history.pushState({}, "", `${fixture.listUrl}#retour`);
    window.dispatchEvent(new window.PopStateEvent("popstate"));
    await waitFor(() => document.querySelectorAll("#trj-widget").length === 0);

    document.body.innerHTML = fixture.listMarketHtml(listOdds).repeat(2);
    await waitFor(
      () =>
        document.querySelectorAll(".trj-injected").length === 2 &&
        document.querySelectorAll("#trj-widget").length === 0
    );
    for (const element of document.querySelectorAll(".trj-injected")) {
      assert.equal(element.textContent, `TRJ: ${calculateTRJ(listOdds)}`);
    }
  });

  test(`content.js affiche l'état suspendu puis recalcule sur une page match (${fixture.name})`, async (t) => {
    const page = await openPage(fixture.matchMarketHtml(ODDS), fixture.matchUrl);
    t.after(() => page.cleanup());
    const { document } = page;
    const widget = () => document.querySelector("#trj-widget");

    await waitFor(
      () => widget()?.textContent === `TRJ Calculé : ${calculateTRJ(ODDS)}`
    );
    assert.equal(document.querySelectorAll("#trj-widget").length, 1);

    const market = document.querySelector(site.matchMarketSelector);
    const firstOdd = market.querySelector(site.oddsSelector);
    setOddsText(firstOdd, "-");
    await waitFor(
      () => widget()?.textContent === "TRJ non calculable : cote suspendue"
    );
    assert.equal(document.querySelectorAll("#trj-widget").length, 1);

    setOddsText(firstOdd, "2,00");
    const resumedOdds = ["2,00", "3,20", "4,10"];
    await waitFor(
      () =>
        widget()?.textContent === `TRJ Calculé : ${calculateTRJ(resumedOdds)}`
    );
    assert.equal(document.querySelectorAll("#trj-widget").length, 1);
  });
}
