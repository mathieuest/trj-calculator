// Vérification manuelle hors CI : ouvre les sites réels dans Chrome headless
// et contrôle que les sélecteurs de scripts/sites.js trouvent marchés et cotes.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SITES } from "./sites.js";

const TARGETS = [
  { name: "Betclic", host: "betclic.fr", url: "https://www.betclic.fr/football-sfootball" },
  { name: "Winamax", host: "winamax.fr", url: "https://www.winamax.fr/paris-sportifs" },
  { name: "Unibet", host: "unibet.fr", url: "https://www.unibet.fr/paris-football" },
];

const CHROME_CANDIDATES = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const q = (value) => JSON.stringify(value);

function findChrome() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  const found = CHROME_CANDIDATES.find((candidate) => existsSync(candidate));
  if (!found) {
    throw new Error("Chrome introuvable. Définir CHROME_BIN avec le chemin du navigateur.");
  }
  return found;
}

async function launchBrowser() {
  const port = 9300 + Math.floor(Math.random() * 500);
  const profile = mkdtempSync(join(tmpdir(), "trj-live-"));
  const child = spawn(
    findChrome(),
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      "--user-agent=Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  let target;
  for (let i = 0; i < 60; i++) {
    try {
      const targets = await (
        await fetch(`http://127.0.0.1:${port}/json`)
      ).json();
      target = targets.find((item) => item.type === "page" && item.url === "about:blank");
      if (target) break;
    } catch {}
    await sleep(250);
  }

  if (!target) {
    child.kill();
    rmSync(profile, { recursive: true, force: true });
    throw new Error("Chrome ne répond pas.");
  }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve);
    ws.addEventListener("error", reject);
  });

  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const nextId = ++id;
      pending.set(nextId, resolve);
      ws.send(JSON.stringify({ id: nextId, method, params }));
    });

  await send("Page.enable");
  await send("Runtime.enable");

  return {
    send,
    async close() {
      ws.close();
      child.kill();
      await sleep(300);
      rmSync(profile, { recursive: true, force: true });
    },
  };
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

async function waitForSelector(send, url, selector, timeout = 20000) {
  await send("Page.navigate", { url });
  const start = Date.now();

  while (Date.now() - start < timeout) {
    await sleep(500);
    try {
      const state = await evaluate(
        send,
        `(() => ({ href: location.href, title: document.title, count: document.querySelectorAll(${q(selector)}).length }))()`
      );
      if (state?.count > 0) return { ok: true, ...state };
    } catch {}
  }

  try {
    const state = await evaluate(
      send,
      `(() => ({ href: location.href, title: document.title }))()`
    );
    return { ok: false, selector, ...state };
  } catch {
    return { ok: false, selector, href: url, title: "page inaccessible" };
  }
}

async function checkList(send, site, target) {
  const navigation = await waitForSelector(send, target.url, site.listMarketSelector);
  if (!navigation.ok) {
    return {
      ok: false,
      message: `liste : "${site.listMarketSelector}" introuvable (${navigation.href}, titre: "${navigation.title}")`,
    };
  }

  const details = await evaluate(
    send,
    `(() => {
      const markets = [...document.querySelectorAll(${q(site.listMarketSelector)})];
      const infos = markets.map((market) => {
        const odds = [...market.querySelectorAll(${q(site.oddsSelector)})].map((el) =>
          el.textContent.trim().replace(/\\s+/g, "")
        );
        return {
          oddsCount: odds.length,
          odds: odds.slice(0, 3),
          insert: ${site.insertSelector ? `Boolean(market.querySelector(${q(site.insertSelector)}))` : "true"},
        };
      });
      const eligible = infos.filter(
        (info) => (info.oddsCount === 2 || info.oddsCount === 3) && info.insert
      );
      return {
        href: location.href,
        title: document.title,
        marketCount: markets.length,
        eligibleCount: eligible.length,
        sample: eligible[0] || infos[0] || null,
        links: [...document.querySelectorAll("a[href]")].map((a) => a.href),
      };
    })()`
  );

  if (details.eligibleCount === 0) {
    return {
      ok: false,
      message: `liste : ${details.marketCount} marché(s), aucun avec 2–3 cotes et cible d'insertion (${details.href})`,
    };
  }

  return {
    ok: true,
    message: `liste : ${details.marketCount} marchés, ${details.eligibleCount} exploitables (${details.sample.odds.join(" / ")})`,
    links: details.links,
  };
}

async function checkMatch(send, site, links) {
  if (site.matchMarketSelector === site.listMarketSelector) {
    return {
      ok: true,
      warning: true,
      message: `match : non testé séparément (même sélecteur que la liste)`,
    };
  }

  const matchUrl = [...new Set(links)].find((href) => {
    try {
      const url = new URL(href);
      return (
        url.hostname.includes(site.hosts[0]) && site.isMatchPage(href)
      );
    } catch {
      return false;
    }
  });

  if (!matchUrl) {
    return {
      ok: true,
      warning: true,
      message: `match : lien introuvable sur la liste, "${site.matchMarketSelector}" non vérifié`,
    };
  }

  const navigation = await waitForSelector(
    send,
    matchUrl,
    site.matchMarketSelector,
    12000
  );
  if (!navigation.ok) {
    return {
      ok: false,
      message: `match : "${site.matchMarketSelector}" introuvable sur ${matchUrl} (titre: "${navigation.title}")`,
    };
  }

  const details = await evaluate(
    send,
    `(() => {
      const markets = [...document.querySelectorAll(${q(site.matchMarketSelector)})];
      const infos = markets.map((market) => {
        const odds = [...market.querySelectorAll(${q(site.oddsSelector)})].map((el) =>
          el.textContent.trim().replace(/\\s+/g, "")
        );
        return { oddsCount: odds.length, odds: odds.slice(0, 3) };
      });
      const eligible = infos.filter(
        (info) => info.oddsCount === 2 || info.oddsCount === 3
      );
      return {
        href: location.href,
        marketCount: markets.length,
        eligibleCount: eligible.length,
        sample: eligible[0] || null,
      };
    })()`
  );

  if (details.eligibleCount === 0) {
    return {
      ok: false,
      message: `match : "${site.oddsSelector}" ne trouve pas 2–3 cotes sur ${matchUrl}`,
    };
  }

  return {
    ok: true,
    message: `match : ${details.marketCount} marchés (${details.sample.odds.join(" / ")})`,
  };
}

const browser = await launchBrowser();
let failures = 0;

try {
  for (const target of TARGETS) {
    const site = SITES.find((item) => item.hosts.includes(target.host));
    if (!site) {
      console.log(`✗ ${target.name} : site absent de scripts/sites.js`);
      failures++;
      continue;
    }

    const list = await checkList(browser.send, site, target);
    const match = list.ok
      ? await checkMatch(browser.send, site, list.links)
      : { ok: false, message: "match : non testé" };

    const ok = list.ok && match.ok;
    const prefix = ok ? (match.warning ? "⚠" : "✓") : "✗";
    console.log(`${prefix} ${target.name} — ${list.message} ; ${match.message}`);
    if (!ok) failures++;
  }
} finally {
  await browser.close();
}

if (failures > 0) {
  console.error(`${failures} site(s) en échec : mettre à jour scripts/sites.js et tests/fixtures.mjs.`);
}
process.exitCode = failures > 0 ? 1 : 0;
