// Test de fumée manuel hors CI : construit le bundle, charge l'extension
// dans Chrome for Testing et vérifie l'injection des TRJ et l'encart match
// sur des pages fixtures servies aux URLs réelles des bookmakers.
//
// Usage : npm run smoke:extension
// Chemin du navigateur personnalisable avec CHROME_BIN.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { FIXTURES } from "../tests/fixtures.mjs";
import { calculateTRJ } from "../scripts/trjCalculator.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LIST_ODDS = ["1,85", "3,20", "4,10"];
const MATCH_ODDS = ["2,10", "3,10", "3,40"];
const require = createRequire(import.meta.url);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const q = (value) => JSON.stringify(value);

function findChrome() {
  const configured = process.env.CHROME_BIN;
  if (configured) return configured;

  const candidates = [
    "/Applications/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];

  const cache = join(homedir(), "Library", "Caches", "ms-playwright");
  if (existsSync(cache)) {
    const versions = readdirSync(cache)
      .filter((name) => name.startsWith("chromium-"))
      .sort()
      .reverse();
    for (const version of versions) {
      for (const relative of [
        "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
        "chrome-mac/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
        "chrome-mac-arm64/Chromium.app/Contents/MacOS/Chromium",
        "chrome-mac/Chromium.app/Contents/MacOS/Chromium",
      ]) {
        candidates.push(join(cache, version, relative));
      }
    }
  }

  return candidates.find((candidate) => existsSync(candidate)) || null;
}

async function buildBundle() {
  const bundlePath = join(ROOT, "dist", "main.js");
  rmSync(bundlePath, { force: true });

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

  if (!existsSync(bundlePath)) {
    throw new Error("dist/main.js absent après le build webpack.");
  }
}

async function launchBrowser() {
  const chromePath = findChrome();
  if (!chromePath) {
    throw new Error(
      "Chrome for Testing introuvable. Définir CHROME_BIN avec le chemin de Google Chrome for Testing."
    );
  }

  const port = 9400 + Math.floor(Math.random() * 500);
  const profile = mkdtempSync(join(tmpdir(), "trj-smoke-"));
  const child = spawn(
    chromePath,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--no-first-run",
      "--disable-default-apps",
      "--disable-features=DisableLoadExtensionCommandLineSwitch",
      `--disable-extensions-except=${ROOT}`,
      `--load-extension=${ROOT}`,
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  let ws;
  try {
    let target;
    for (let i = 0; i < 80; i++) {
      try {
        const targets = await (
          await fetch(`http://127.0.0.1:${port}/json/list`)
        ).json();
        target = targets.find(
          (item) => item.type === "page" && item.url === "about:blank"
        );
        if (target) break;
      } catch {}
      await sleep(250);
    }

    if (!target) {
      throw new Error("Chrome for Testing ne répond pas.");
    }

    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve);
      ws.addEventListener("error", reject);
    });

    let id = 0;
    const pending = new Map();
    const eventHandlers = new Map();
    let currentPageHtml = null;

    const send = (method, params = {}) =>
      new Promise((resolve) => {
        const nextId = ++id;
        pending.set(nextId, resolve);
        ws.send(JSON.stringify({ id: nextId, method, params }));
      });

    const on = (method, handler) => {
      const handlers = eventHandlers.get(method) || [];
      handlers.push(handler);
      eventHandlers.set(method, handlers);
    };

    ws.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.method) {
        for (const handler of eventHandlers.get(message.method) || []) {
          handler(message.params);
        }
      }
      if (message.id && pending.has(message.id)) {
        pending.get(message.id)(message);
        pending.delete(message.id);
      }
    });

    await send("Page.enable");
    await send("Runtime.enable");
    await send("Fetch.enable", {
      patterns: [{ urlPattern: "*", requestStage: "Request" }],
    });

    on("Fetch.requestPaused", ({ requestId, resourceType }) => {
      if (resourceType === "Document" && currentPageHtml !== null) {
        send("Fetch.fulfillRequest", {
          requestId,
          responseCode: 200,
          responseHeaders: [
            { name: "Content-Type", value: "text/html; charset=utf-8" },
          ],
          body: Buffer.from(currentPageHtml, "utf8").toString("base64"),
        }).catch(() => {});
      } else {
        send("Fetch.continueRequest", { requestId }).catch(() => {});
      }
    });

    const navigate = async (url, html) => {
      currentPageHtml = html;
      await send("Page.navigate", { url });
    };

    return {
      send,
      navigate,
      chromePath,
      async close() {
        ws.close();
        child.kill();
        await sleep(300);
        rmSync(profile, { recursive: true, force: true });
      },
    };
  } catch (error) {
    ws?.close();
    child.kill();
    await sleep(300);
    rmSync(profile, { recursive: true, force: true });
    throw error;
  }
}

async function evaluate(send, expression) {
  const response = await send("Runtime.evaluate", {
    expression,
    returnByValue: true,
  });
  if (response.result?.exceptionDetails) {
    throw new Error(
      response.result.exceptionDetails.exception?.description ||
        response.result.exceptionDetails.text
    );
  }
  return response.result?.result?.value;
}

async function waitForPage(send, expression, predicate, description, timeout = 8000) {
  const start = Date.now();
  let last = null;
  while (Date.now() - start < timeout) {
    try {
      last = await evaluate(send, expression);
      if (predicate(last)) return last;
    } catch {}
    await sleep(100);
  }
  throw new Error(`${description} (dernier état : ${JSON.stringify(last)})`);
}

function pageHtml(title, body) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head><body>${body}</body></html>`;
}

let browser;
try {
  await buildBundle();
  browser = await launchBrowser();
  console.log(`Chrome for Testing : ${browser.chromePath}`);

  for (const fixture of FIXTURES) {
    const listHtml = pageHtml(
      `${fixture.name} liste`,
      fixture.listMarketHtml(LIST_ODDS)
    );
    const listExpected = `TRJ: ${calculateTRJ(LIST_ODDS)}`;
    await browser.navigate(fixture.listUrl, listHtml);

    const listState = await waitForPage(
      browser.send,
      `(() => {
        const injected = [...document.querySelectorAll(".trj-injected")];
        return {
          href: location.href,
          injectedCount: injected.length,
          text: injected[0]?.textContent || null,
          widgetCount: document.querySelectorAll("#trj-widget").length,
        };
      })()`,
      (state) =>
        state.href === fixture.listUrl &&
        state.injectedCount === 1 &&
        state.text === listExpected &&
        state.widgetCount === 0,
      `${fixture.name} liste : TRJ non injecté`
    );

    const matchHtml = pageHtml(
      `${fixture.name} match`,
      fixture.matchMarketHtml(MATCH_ODDS)
    );
    const matchExpected = `TRJ Calculé : ${calculateTRJ(MATCH_ODDS)}`;
    await browser.navigate(fixture.matchUrl, matchHtml);

    const matchState = await waitForPage(
      browser.send,
      `(() => {
        const widgets = [...document.querySelectorAll("#trj-widget")];
        return {
          href: location.href,
          widgetCount: widgets.length,
          text: widgets[0]?.textContent || null,
          injectedCount: document.querySelectorAll(".trj-injected").length,
        };
      })()`,
      (state) =>
        state.href === fixture.matchUrl &&
        state.widgetCount === 1 &&
        state.text === matchExpected &&
        state.injectedCount === 0,
      `${fixture.name} match : encart TRJ non créé`
    );

    console.log(
      `✓ ${fixture.name} — liste : ${listState.text} ; match : ${matchState.text}`
    );
  }

  console.log("Test de fumée de l'extension OK.");
} catch (error) {
  console.error(`✗ ${error.message}`);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
}
