import { before, test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { JSDOM } from "jsdom";
import { SITES, getSite } from "../scripts/sites.js";
import { calculateTRJ } from "../scripts/trjCalculator.js";
import { FIXTURES } from "./fixtures.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const BUNDLE_PATH = join(ROOT, "dist", "main.js");
const ODDS = ["1,85", "3,20", "4,10"];
const require = createRequire(import.meta.url);

let bundleSource = "";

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

before(async () => {
  rmSync(BUNDLE_PATH, { force: true });
  const webpack = require("webpack");
  const config = require(join(ROOT, "webpack.config.js"));

  await new Promise((resolve, reject) => {
    const compiler = webpack(config);
    compiler.run((error, stats) => {
      if (error) return reject(error);
      if (stats.hasErrors()) {
        return reject(new Error(stats.toString({ all: false, errors: true })));
      }
      compiler.close((closeError) =>
        closeError ? reject(closeError) : resolve()
      );
    });
  });

  assert.ok(existsSync(BUNDLE_PATH), "dist/main.js absent après le build");
  assert.ok(statSync(BUNDLE_PATH).size > 0, "dist/main.js est vide");
  bundleSource = readFileSync(BUNDLE_PATH, "utf8");
});

test("le manifeste est cohérent avec les fichiers et permissions attendus", () => {
  const manifest = JSON.parse(
    readFileSync(join(ROOT, "manifest.json"), "utf8")
  );

  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.background?.service_worker, "background.js");
  assert.ok(manifest.permissions?.includes("activeTab"));
  assert.ok(manifest.permissions?.includes("scripting"));

  const contentScript = manifest.content_scripts?.find((entry) =>
    entry.js?.includes("dist/main.js")
  );
  assert.ok(contentScript, "content script dist/main.js absent du manifeste");
  for (const site of SITES) {
    for (const host of site.hosts) {
      assert.ok(
        contentScript.matches.includes(`https://*.${host}/*`),
        `motif d'hôte absent pour ${host}`
      );
    }
  }

  const referencedFiles = [
    manifest.background?.service_worker,
    ...manifest.content_scripts.flatMap((entry) => entry.js || []),
    ...Object.values(manifest.icons || {}),
    ...Object.values(manifest.action?.default_icon || {}),
  ].filter(Boolean);

  for (const file of referencedFiles) {
    assert.ok(
      existsSync(join(ROOT, file)),
      `fichier référencé introuvable : ${file}`
    );
  }
});

test("le clic sur l'icône injecte dist/main.js via background.js", () => {
  const source = readFileSync(join(ROOT, "background.js"), "utf8");
  const listeners = [];
  const injected = [];
  const chrome = {
    action: {
      onClicked: {
        addListener(callback) {
          listeners.push(callback);
        },
      },
    },
    scripting: {
      executeScript(details) {
        injected.push(details);
      },
    },
  };

  vm.runInNewContext(source, { chrome });

  assert.equal(listeners.length, 1);
  listeners[0]({ id: 42 });
  assert.equal(injected.length, 1);
  assert.equal(injected[0].target.tabId, 42);
  assert.deepEqual([...injected[0].files], ["dist/main.js"]);

  const injectedFile = join(ROOT, injected[0].files[0]);
  assert.ok(existsSync(injectedFile));
  assert.ok(statSync(injectedFile).size > 0);
});

function runBundleInPage(html, url) {
  const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, {
    url,
    runScripts: "outside-only",
  });
  dom.window.eval(bundleSource);
  if (dom.window.document.readyState !== "complete") {
    dom.window.dispatchEvent(new dom.window.Event("load"));
  }
  return dom;
}

for (const fixture of FIXTURES) {
  const site = getSite(fixture.hostname);

  test(`dist/main.js s'exécute sur une page ${fixture.name} (liste et match)`, async () => {
    const listDom = runBundleInPage(
      fixture.listMarketHtml(ODDS),
      fixture.listUrl
    );
    try {
      const { document } = listDom.window;
      assert.equal(listDom.window.__trjCalculatorInitialized, true);

      await waitFor(
        () => document.querySelectorAll(".trj-injected").length === 1
      );
      assert.equal(
        document.querySelector(".trj-injected").textContent,
        `TRJ: ${calculateTRJ(ODDS)}`
      );

      listDom.window.eval(bundleSource);
      assert.equal(document.querySelectorAll(".trj-injected").length, 1);

      const market = document.querySelector(site.listMarketSelector);
      setOddsText(market.querySelector(site.oddsSelector), "2,00");
      const updatedOdds = ["2,00", "3,20", "4,10"];
      await waitFor(
        () =>
          market.querySelector(".trj-injected")?.textContent ===
          `TRJ: ${calculateTRJ(updatedOdds)}`
      );
      assert.equal(market.querySelectorAll(".trj-injected").length, 1);
    } finally {
      listDom.window.close();
    }

    const matchDom = runBundleInPage(
      fixture.matchMarketHtml(ODDS),
      fixture.matchUrl
    );
    try {
      const { document } = matchDom.window;
      assert.equal(matchDom.window.__trjCalculatorInitialized, true);
      await waitFor(
        () => document.querySelectorAll("#trj-widget").length === 1
      );
      assert.equal(
        document.querySelector("#trj-widget").textContent,
        `TRJ Calculé : ${calculateTRJ(ODDS)}`
      );
      assert.equal(document.querySelectorAll(".trj-injected").length, 0);
    } finally {
      matchDom.window.close();
    }
  });
}
