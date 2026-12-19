import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { FIXTURES } from "./fixtures.mjs";
import { calculateTRJ } from "../scripts/trjCalculator.js";

const UNIBET = FIXTURES.find((fixture) => fixture.name === "Unibet");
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

test("content.js met à jour une cote sans doublon", async (t) => {
  const page = await openPage(UNIBET.listMarketHtml(ODDS), UNIBET.listUrl);
  t.after(() => page.cleanup());
  const { document } = page;
  const market = document.querySelector("psel-event-main");

  await waitFor(() => market.querySelectorAll(".trj-injected").length === 1);
  assert.equal(
    market.querySelector(".trj-injected").textContent,
    `TRJ: ${calculateTRJ(ODDS)}`
  );

  const oddsElement = market.querySelector(".psel-outcome__data");
  oddsElement.firstChild.nodeValue = "2,00";

  const updatedOdds = ["2,00", "3,20", "4,10"];
  await waitFor(
    () =>
      market.querySelector(".trj-injected")?.textContent ===
      `TRJ: ${calculateTRJ(updatedOdds)}`
  );
  assert.equal(market.querySelectorAll(".trj-injected").length, 1);
});

test("content.js ignore les mutations non utiles et traite les marchés ajoutés", async (t) => {
  const page = await openPage(UNIBET.listMarketHtml(ODDS), UNIBET.listUrl);
  t.after(() => page.cleanup());
  const { document } = page;
  const market = document.querySelector("psel-event-main");

  await waitFor(() => market.querySelectorAll(".trj-injected").length === 1);
  market.querySelector(".trj-injected").remove();

  const noise = document.createElement("div");
  noise.textContent = "bruit";
  document.body.appendChild(noise);
  await sleep(200);
  assert.equal(document.querySelectorAll(".trj-injected").length, 0);

  const oddsElement = market.querySelector(".psel-outcome__data");
  oddsElement.firstChild.nodeValue = "2,00";
  await waitFor(() => document.querySelectorAll(".trj-injected").length === 1);

  const clone = market.cloneNode(true);
  clone.querySelectorAll(".trj-injected").forEach((element) => element.remove());
  document.body.appendChild(clone);
  await waitFor(() => document.querySelectorAll(".trj-injected").length === 2);
  assert.equal(clone.querySelectorAll(".trj-injected").length, 1);
});

test("content.js nettoie et rafraîchit sur navigation SPA", async (t) => {
  const page = await openPage(UNIBET.listMarketHtml(ODDS), UNIBET.listUrl);
  t.after(() => page.cleanup());
  const { document, window } = page;

  await waitFor(() => document.querySelectorAll(".trj-injected").length === 1);

  window.history.pushState({}, "", UNIBET.matchUrl);
  page.tickInterval();
  await waitFor(
    () =>
      document.querySelectorAll(".trj-injected").length === 0 &&
      document.querySelectorAll("#trj-widget").length === 1
  );
  assert.equal(
    document.querySelector("#trj-widget").textContent,
    `TRJ Calculé : ${calculateTRJ(ODDS)}`
  );

  const matchOdds = ["2,10", "3,10", "3,40"];
  document.body.innerHTML = UNIBET.matchMarketHtml(matchOdds);
  await waitFor(
    () =>
      document.querySelector("#trj-widget")?.textContent ===
      `TRJ Calculé : ${calculateTRJ(matchOdds)}`
  );
  assert.equal(document.querySelectorAll("#trj-widget").length, 1);
  assert.equal(document.querySelectorAll(".trj-injected").length, 0);

  const listOdds = ["2,00", "3,20", "4,10"];
  window.history.pushState({}, "", UNIBET.listUrl);
  document.body.innerHTML = UNIBET.listMarketHtml(listOdds);
  await waitFor(
    () =>
      document.querySelectorAll(".trj-injected").length === 1 &&
      document.querySelectorAll("#trj-widget").length === 0
  );
  const market = document.querySelector("psel-event-main");
  assert.equal(market.querySelectorAll(".trj-injected").length, 1);
  assert.equal(
    market.querySelector(".trj-injected").textContent,
    `TRJ: ${calculateTRJ(listOdds)}`
  );

  window.history.pushState({}, "", UNIBET.matchUrl);
  page.tickInterval();
  await waitFor(
    () =>
      document.querySelectorAll(".trj-injected").length === 0 &&
      document.querySelectorAll("#trj-widget").length === 1
  );
  window.history.pushState({}, "", UNIBET.listUrl);
  page.tickInterval();
  await waitFor(
    () =>
      document.querySelectorAll(".trj-injected").length === 1 &&
      document.querySelectorAll("#trj-widget").length === 0
  );
  assert.equal(document.querySelectorAll(".trj-injected").length, 1);
});
