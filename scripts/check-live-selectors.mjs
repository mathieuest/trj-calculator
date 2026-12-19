// Vérification manuelle hors CI : ouvre les sites réels dans Chrome headless
// et contrôle que les sélecteurs de scripts/sites.js trouvent des marchés
// calculables avec la logique de l'extension (readOdds + calculateTRJ).
//
// Usage :
//   npm run check:live
//   npm run check:live -- --match-url betclic.fr=https://www.betclic.fr/...
// Codes de sortie : 0 = OK, 1 = sélecteur cassé ou marché non calculable,
// 2 = page bloquée ou inaccessible.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SITES } from "./sites.js";
import { readOdds } from "./domUtils.js";
import { calculateTRJ } from "./trjCalculator.js";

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

const BLOCK_PATTERN =
  /(captcha|access denied|forbidden|just a moment|attention required|verify (?:that )?you are (?:a )?human|are you a robot|request blocked|too many requests|accès refusé|accès interdit|vérifiez que vous êtes humain|datadome)/i;

const PAGE_HELPERS = `
  const readOdds = ${readOdds.toString()};
  const calculateTRJ = ${calculateTRJ.toString()};
`;

const HELP = `Usage : npm run check:live [-- --match-url <site>=<url> ...]

Options :
  --match-url <site>=<url>  Teste cette URL match pour le site
                            (betclic.fr, winamax.fr, unibet.fr ou nom du site).
  -h, --help                Affiche cette aide.

Codes de sortie : 0 = OK, 1 = sélecteur cassé ou marché non calculable,
2 = page bloquée ou inaccessible.`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const q = (value) => JSON.stringify(value);

function parseArgs(argv) {
  const options = { matchUrls: new Map(), help: false };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }

    const value =
      arg === "--match-url"
        ? argv[++i]
        : arg.startsWith("--match-url=")
          ? arg.slice("--match-url=".length)
          : null;

    if (value === null) {
      throw new Error(`Option inconnue : ${arg}`);
    }
    if (!value) {
      throw new Error("Format attendu : --match-url <site>=<url>");
    }

    const separator = value.indexOf("=");
    if (separator <= 0) {
      throw new Error("Format attendu : --match-url <site>=<url>");
    }

    const key = value.slice(0, separator).trim().toLowerCase();
    const matchUrl = value.slice(separator + 1).trim();
    const target = TARGETS.find(
      (item) =>
        item.host === key ||
        item.name.toLowerCase() === key ||
        item.host.split(".")[0] === key
    );

    if (!target) {
      throw new Error(`Site inconnu pour --match-url : ${key}`);
    }

    let parsed;
    try {
      parsed = new URL(matchUrl);
    } catch {
      throw new Error(`URL invalide pour ${target.name} : ${matchUrl}`);
    }
    if (!parsed.hostname.includes(target.host)) {
      throw new Error(
        `L'URL ne correspond pas à ${target.host} : ${matchUrl}`
      );
    }

    options.matchUrls.set(target.host, matchUrl);
  }

  return options;
}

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
  let documentResponse = null;
  let mainFrameId = null;

  ws.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (
      message.method === "Network.responseReceived" &&
      message.params.type === "Document" &&
      (!mainFrameId || message.params.frameId === mainFrameId)
    ) {
      documentResponse = {
        status: message.params.response.status,
        url: message.params.response.url,
      };
    }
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
  await send("Network.enable");
  await send("Runtime.enable");
  const frameTree = await send("Page.getFrameTree");
  mainFrameId = frameTree.result?.frameTree?.frame?.id || null;

  return {
    send,
    resetDocumentResponse() {
      documentResponse = null;
    },
    getDocumentResponse() {
      return documentResponse;
    },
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

function isBlocked(state) {
  return Boolean(
    state.errorText ||
      (typeof state.status === "number" && state.status >= 400) ||
      BLOCK_PATTERN.test(`${state.title || ""} ${state.text || ""}`)
  );
}

function describeBlocked(state) {
  if (state.errorText) return `erreur réseau ${state.errorText}`;
  if (typeof state.status === "number" && state.status >= 400) {
    return `HTTP ${state.status}, titre: "${state.title || "?"}"`;
  }
  return `page de blocage, titre: "${state.title || "?"}"`;
}

async function readPageState(send, selector) {
  return evaluate(
    send,
    `(() => ({
      href: location.href,
      title: document.title,
      text: (document.body?.innerText || document.body?.textContent || "")
        .replace(/\\s+/g, " ")
        .trim()
        .slice(0, 300),
      count: document.querySelectorAll(${q(selector)}).length,
    }))()`
  );
}

async function waitForSelector(browser, url, selector, timeout = 20000) {
  browser.resetDocumentResponse();
  const navigateResult = await browser.send("Page.navigate", { url });
  const errorText = navigateResult.result?.errorText || null;

  if (errorText) {
    return {
      ok: false,
      selector,
      href: url,
      title: "navigation impossible",
      text: "",
      status: browser.getDocumentResponse()?.status ?? null,
      errorText,
    };
  }

  const start = Date.now();
  while (Date.now() - start < timeout) {
    await sleep(500);
    try {
      const state = await readPageState(browser.send, selector);
      const status = browser.getDocumentResponse()?.status ?? null;
      if (state?.count > 0) return { ok: true, ...state, status };
      if (state && isBlocked({ ...state, status })) {
        return { ok: false, selector, ...state, status };
      }
    } catch {}
  }

  try {
    const state = await readPageState(browser.send, selector);
    return {
      ok: false,
      selector,
      ...(state || { href: url, title: "page inaccessible", text: "" }),
      status: browser.getDocumentResponse()?.status ?? null,
    };
  } catch {
    return {
      ok: false,
      selector,
      href: url,
      title: "page inaccessible",
      text: "",
      status: browser.getDocumentResponse()?.status ?? null,
    };
  }
}

function buildInspectExpression({ marketSelector, site, requireInsert }) {
  return `(() => {
    ${PAGE_HELPERS}
    const markets = [...document.querySelectorAll(${q(marketSelector)})];
    const infos = markets.map((market) => {
      const { odds, invalidOdd } = readOdds(market, ${q(site.oddsSelector)});
      const insert = ${
        requireInsert && site.insertSelector
          ? `Boolean(market.querySelector(${q(site.insertSelector)}))`
          : "true"
      };
      const calculable = !invalidOdd && (odds.length === 2 || odds.length === 3);
      const usable = calculable && insert;
      return {
        odds,
        invalidOdd,
        insert,
        calculable,
        usable,
        trj: usable ? calculateTRJ(odds) : null,
      };
    });
    const eligible = infos.filter((info) => info.usable);
    return {
      href: location.href,
      title: document.title,
      marketCount: markets.length,
      calculableCount: infos.filter((info) => info.calculable).length,
      eligibleCount: eligible.length,
      suspendedCount: infos.filter((info) => info.invalidOdd).length,
      insertMissingCount: infos.filter((info) => info.calculable && !info.insert).length,
      sample: eligible[0] || null,
      firstOddsLength: infos[0]?.odds.length ?? 0,
      links: [...document.querySelectorAll("a[href]")].map((a) => a.href),
    };
  })()`;
}

async function inspectMarkets(browser, expression, timeout = 3000) {
  const start = Date.now();
  let details;
  do {
    details = await evaluate(browser.send, expression);
    if (details.eligibleCount > 0) return details;
    await sleep(500);
  } while (Date.now() - start < timeout);
  return details;
}

function formatSample(sample) {
  return `TRJ ${sample.trj} (${sample.odds.join(" / ")})`;
}

async function checkList(browser, site, target) {
  const navigation = await waitForSelector(
    browser,
    target.url,
    site.listMarketSelector
  );
  if (!navigation.ok) {
    if (isBlocked(navigation)) {
      return {
        ok: false,
        kind: "blocked",
        message: `liste : page bloquée ou inaccessible (${describeBlocked(navigation)}) ; "${site.listMarketSelector}" non vérifié (${navigation.href})`,
      };
    }
    return {
      ok: false,
      kind: "selector",
      message: `liste : sélecteur "${site.listMarketSelector}" introuvable (${navigation.href}, HTTP ${navigation.status ?? "?"}, titre: "${navigation.title}")`,
    };
  }

  const details = await inspectMarkets(
    browser,
    buildInspectExpression({
      marketSelector: site.listMarketSelector,
      site,
      requireInsert: true,
    })
  );

  if (details.eligibleCount === 0) {
    let reason;
    if (details.marketCount === 0) {
      reason = `sélecteur "${site.listMarketSelector}" ne trouve plus de marché`;
    } else if (details.calculableCount === 0 && details.suspendedCount > 0) {
      reason = `aucun marché calculable (${details.suspendedCount} avec cote suspendue ou invalide)`;
    } else if (details.calculableCount === 0) {
      reason = `sélecteur de cotes "${site.oddsSelector}" ne trouve pas 2–3 cotes valides (ex. ${details.firstOddsLength} cote(s))`;
    } else {
      reason = `cible d'insertion "${site.insertSelector}" introuvable sur ${details.insertMissingCount} marché(s) calculable(s)`;
    }
    return {
      ok: false,
      kind: "selector",
      message: `liste : ${reason} (${details.href})`,
    };
  }

  const ignored =
    details.suspendedCount > 0
      ? ` ; ${details.suspendedCount} marché(s) avec cote suspendue ignoré(s)`
      : "";
  return {
    ok: true,
    message: `liste : ${details.marketCount} marchés, ${details.eligibleCount} calculables ; ${formatSample(details.sample)}${ignored}`,
    links: details.links,
  };
}

async function checkMatch(browser, site, links, explicitUrl) {
  if (!explicitUrl && site.matchMarketSelector === site.listMarketSelector) {
    return {
      ok: true,
      warning: true,
      message: `match : non testé séparément (même sélecteur que la liste ; utiliser --match-url ${site.hosts[0]}=<url>)`,
    };
  }

  const matchUrl =
    explicitUrl ||
    [...new Set(links)].find((href) => {
      try {
        const url = new URL(href);
        return url.hostname.includes(site.hosts[0]) && site.isMatchPage(href);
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
    browser,
    matchUrl,
    site.matchMarketSelector,
    12000
  );
  if (!navigation.ok) {
    if (isBlocked(navigation)) {
      return {
        ok: false,
        kind: "blocked",
        message: `match : page bloquée ou inaccessible (${describeBlocked(navigation)}) ; "${site.matchMarketSelector}" non vérifié (${navigation.href})`,
      };
    }
    return {
      ok: false,
      kind: "selector",
      message: `match : sélecteur "${site.matchMarketSelector}" introuvable sur ${navigation.href} (HTTP ${navigation.status ?? "?"}, titre: "${navigation.title}")`,
    };
  }

  const details = await inspectMarkets(
    browser,
    buildInspectExpression({
      marketSelector: site.matchMarketSelector,
      site,
      requireInsert: false,
    })
  );

  if (details.eligibleCount === 0) {
    let reason;
    if (details.marketCount === 0) {
      reason = `sélecteur "${site.matchMarketSelector}" ne trouve plus de marché`;
    } else if (details.calculableCount === 0 && details.suspendedCount > 0) {
      reason = `aucun marché calculable (${details.suspendedCount} avec cote suspendue ou invalide)`;
    } else {
      reason = `sélecteur de cotes "${site.oddsSelector}" ne trouve pas 2–3 cotes valides (ex. ${details.firstOddsLength} cote(s))`;
    }
    return {
      ok: false,
      kind: "selector",
      message: `match : ${reason} (${matchUrl})`,
    };
  }

  return {
    ok: true,
    message: `match : ${details.marketCount} marchés, ${details.eligibleCount} calculables ; ${formatSample(details.sample)}`,
  };
}

let options;
try {
  options = parseArgs(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  console.error(HELP);
  process.exit(2);
}

if (options.help) {
  console.log(HELP);
  process.exit(0);
}

const browser = await launchBrowser();
let selectorFailures = 0;
let blockedFailures = 0;

try {
  for (const target of TARGETS) {
    const site = SITES.find((item) => item.hosts.includes(target.host));
    if (!site) {
      console.log(`✗ ${target.name} : site absent de scripts/sites.js`);
      selectorFailures++;
      continue;
    }

    const list = await checkList(browser, site, target);
    const explicitMatchUrl = options.matchUrls.get(target.host) || null;
    let match;

    if (list.ok || explicitMatchUrl) {
      match = await checkMatch(browser, site, list.links || [], explicitMatchUrl);
    } else {
      match = {
        ok: false,
        kind: list.kind,
        message: "match : non testé (liste en échec)",
      };
    }

    const ok = list.ok && match.ok;
    const prefix = ok
      ? match.warning
        ? "⚠"
        : "✓"
      : list.kind === "blocked" || match.kind === "blocked"
        ? "⛔"
        : "✗";

    console.log(`${prefix} ${target.name} — ${list.message} ; ${match.message}`);

    if (!ok) {
      const kind =
        list.kind === "selector" || match.kind === "selector"
          ? "selector"
          : "blocked";
      if (kind === "selector") selectorFailures++;
      else blockedFailures++;
    }
  }
} finally {
  await browser.close();
}

if (selectorFailures > 0 || blockedFailures > 0) {
  const details = [];
  if (selectorFailures > 0) {
    details.push(`${selectorFailures} rupture(s) de sélecteur ou marché non calculable`);
  }
  if (blockedFailures > 0) {
    details.push(`${blockedFailures} page(s) bloquée(s) ou inaccessible(s)`);
  }
  console.error(
    `${details.join(", ")} : mettre à jour scripts/sites.js et tests/fixtures.mjs, ou réessayer si le site bloque le navigateur.`
  );
}

process.exitCode =
  selectorFailures > 0 ? 1 : blockedFailures > 0 ? 2 : 0;
