/*
 * Cybersertex Deep Website Vulnerability Scanner - MV3 service worker.
 * Passively observes response headers, redirect chains, TLS details and
 * cookie metadata for every open tab, and runs automatic or on-demand scans.
 * Nothing is uploaded; all state stays in this browser profile.
 */
'use strict';

importScripts(
  '../lib/rules.js', '../lib/library-cves.js', '../lib/xss-analyzer.js',
  '../lib/sqli-analyzer.js', '../lib/version-disclosure.js', '../lib/engine.js'
);

const ns = self.CybersertexScan;
const MAX_TABS = 12;
const MAX_REQUESTS = 350;
const MAX_RESPONSES = 160;
const MAX_ERRORS = 20;
const AUTO_SCAN_THROTTLE_MS = 12000;
const ALL_URLS = { urls: ['<all_urls>'] };

const captures = new Map();     // tabId -> capture object (passive for all tabs)
const inFlight = new Set();     // tabIds currently being scanned
const selfReloads = new Map();  // tabId -> { url, expires } to ignore our own reload
const autoCache = new Map();    // tabId -> { url, time }
const latestByTab = new Map();  // tabId -> scan result

let activeCaptureTabId = null;
chrome.storage.local.get('activeCapture', function (res) {
  activeCaptureTabId = res && res.activeCapture != null ? res.activeCapture : null;
});

function setActiveCapture(tabId) {
  activeCaptureTabId = tabId;
  chrome.storage.local.set({ activeCapture: tabId });
}

function emptyCapture(tabId) {
  return {
    tabId,
    mainUrl: '',
    startedAt: new Date().toISOString(),
    requests: [], responses: [], redirects: [], errors: [],
    originsByRequest: {}
  };
}

function getCapture(tabId, create) {
  if (tabId == null || tabId < 0) return null;
  let cap = captures.get(tabId);
  if (!cap && create) {
    cap = emptyCapture(tabId);
    captures.set(tabId, cap);
    if (captures.size > MAX_TABS) captures.delete(captures.keys().next().value);
  }
  return cap || null;
}

function pushCapped(arr, item, max) {
  if (arr.length >= max) arr.shift();
  arr.push(item);
}

function captureFor(details) {
  const cap = getCapture(details.tabId, true);
  if (!cap) return null;
  // Start a fresh capture window on each new top-level navigation.
  if (details.type === 'main_frame' && details.url !== cap.mainUrl) {
    cap.mainUrl = details.url;
    cap.requests = [];
    cap.responses = [];
    cap.redirects = [];
    cap.errors = [];
    cap.originsByRequest = {};
    cap.startedAt = new Date().toISOString();
  }
  return cap;
}

chrome.webRequest.onBeforeRequest.addListener(function (details) {
  const cap = captureFor(details);
  if (!cap) return;
  pushCapped(cap.requests, {
    url: details.url, type: details.type, method: details.method,
    time: Date.now(), requestId: details.requestId
  }, MAX_REQUESTS);
  if (details.redirectUrl) {
    pushCapped(cap.redirects, {
      from: details.url, to: details.redirectUrl, type: details.type, statusCode: 0
    }, 30);
  }
}, ALL_URLS);

chrome.webRequest.onBeforeSendHeaders.addListener(function (details) {
  const cap = getCapture(details.tabId, false);
  if (!cap) return;
  const headers = details.requestHeaders || [];
  for (const h of headers) {
    if (String(h.name || '').toLowerCase() === 'origin') {
      cap.originsByRequest[details.requestId] = String(h.value || '');
      break;
    }
  }
  const ids = Object.keys(cap.originsByRequest);
  if (ids.length > 60) delete cap.originsByRequest[ids[0]];
}, ALL_URLS, ['requestHeaders']);

chrome.webRequest.onResponseStarted.addListener(function (details) {
  const cap = getCapture(details.tabId, false);
  if (!cap) return;
  const record = {
    url: details.url, type: details.type, statusCode: details.statusCode,
    headers: details.responseHeaders || [], requestId: details.requestId,
    time: Date.now(), securityInfo: null
  };
  pushCapped(cap.responses, record, MAX_RESPONSES);
  if (details.type === 'main_frame' && details.statusCode >= 300 && details.statusCode < 400) {
    const location = (details.responseHeaders || []).find(h => String(h.name || '').toLowerCase() === 'location');
    if (location) {
      const last = cap.redirects[cap.redirects.length - 1];
      if (last && last.to === details.url) last.statusCode = details.statusCode;
    }
  }
  try {
    const promise = chrome.webRequest.getSecurityInfo(details.requestId, { certificateChain: false });
    if (promise && typeof promise.then === 'function') {
      promise.then(info => { record.securityInfo = info; }).catch(() => {});
    }
  } catch (_) { /* getSecurityInfo unavailable for this request */ }
}, ALL_URLS, ['responseHeaders']);

chrome.webRequest.onErrorOccurred.addListener(function (details) {
  const cap = getCapture(details.tabId, false);
  if (!cap) return;
  pushCapped(cap.errors, {
    url: details.url, type: details.type, error: details.error || '', time: Date.now()
  }, MAX_ERRORS);
}, ALL_URLS);

/* ---------- storage & shared helpers ---------- */

const DEFAULT_SETTINGS = {
  authorizationConfirmed: false,
  allowlist: [],
  reloadBeforeScan: true,
  safeProbes: false,
  autoScan: true
};

async function readStorage(key, fallback) {
  const obj = await chrome.storage.local.get(key);
  return obj[key] === undefined ? fallback : obj[key];
}

async function hasHostPermission() {
  return chrome.permissions.contains({ origins: ['<all_urls>'] });
}

function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

function waitForTabComplete(tabId, timeoutMs) {
  return new Promise(resolve => {
    let done = false;
    const timer = setTimeout(() => finish(false), timeoutMs);
    function onUpdated(id, info) {
      if (id === tabId && info && info.status === 'complete') finish(true);
    }
    function finish(ok) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      resolve(ok);
    }
    chrome.tabs.onUpdated.addListener(onUpdated);
  });
}

function readPageGlobals() {
  const out = {};
  try { if (window.jQuery && window.jQuery.fn) out.jQuery = String(window.jQuery.fn.jquery || ''); } catch (_) {}
  try { if (window.$ && window.$.fn) out.jQuery = out.jQuery || String(window.$.fn.jquery || ''); } catch (_) {}
  try { if (window.angular && window.angular.version) out.AngularJS = String(window.angular.version.full || ''); } catch (_) {}
  try { if (window.moment) out.moment = String(window.moment.version || ''); } catch (_) {}
  try { if (window._ && window._.VERSION) out.lodash = String(window._.VERSION); } catch (_) {}
  try { if (window.Handlebars) out.Handlebars = String(window.Handlebars.VERSION || ''); } catch (_) {}
  try { if (window.bootstrap && window.bootstrap.Tooltip) out.Bootstrap = String(window.bootstrap.Tooltip.VERSION || ''); } catch (_) {}
  try { if (window.React && window.React.version) out.React = String(window.React.version); } catch (_) {}
  try { if (window.Vue && window.Vue.version) out['Vue.js'] = String(window.Vue.version); } catch (_) {}
  return out;
}

function normalizeUrl(url) {
  return String(url || '').split('#')[0].replace(/\/$/, '');
}

function captureHasMainFor(cap, url) {
  if (!cap || !Array.isArray(cap.responses)) return false;
  const want = normalizeUrl(url);
  return cap.responses.some(r => r.type === 'main_frame' && normalizeUrl(r.url) === want);
}

/* ---------- centralized scan pipeline (auto + manual) ---------- */

async function performScan(tabId, opts) {
  const options = opts || {};
  if (tabId == null || inFlight.has(tabId)) return { ok: false, busy: true, error: 'Scan already running' };
  let tab;
  try { tab = await chrome.tabs.get(tabId); } catch (_) { return { ok: false, error: 'Tab is no longer available' }; }
  if (!tab || !/^https?:\/\//i.test(tab.url || '')) {
    return { ok: false, error: 'Open an http:// or https:// website before scanning.' };
  }
  const settings = Object.assign({}, DEFAULT_SETTINGS, await readStorage('settings', DEFAULT_SETTINGS));
  if (!settings.authorizationConfirmed) {
    return { ok: false, error: 'Confirm authorized testing in Settings before scanning.', needsSettings: true };
  }
  if (!ns.Engine.isInScope(tab.url, settings.allowlist)) {
    return { ok: false, error: 'Target is outside your scope allowlist (Settings).' };
  }
  let granted = await hasHostPermission();
  if (!granted) {
    if (!options.fromPopup) return { ok: false, error: 'Host access not granted; automatic detection is paused.', needsPermission: true };
    granted = await chrome.permissions.request({ origins: ['<all_urls>'] });
    if (!granted) return { ok: false, error: 'Site access was denied. Grant <all_urls> permission to capture headers and TLS details.' };
  }

  inFlight.add(tabId);
  try {
    let currentUrl = tab.url;
    let cap = getCapture(tabId, true);
    cap.mainUrl = currentUrl;

    let doReload = Boolean(options.fromPopup && settings.reloadBeforeScan !== false);
    if (options.fromPopup && !doReload && !captureHasMainFor(cap, currentUrl)) {
      doReload = true; // manual scan always needs a header capture for the current page
    }
    if (doReload) {
      selfReloads.set(tabId, { url: normalizeUrl(currentUrl), expires: Date.now() + 20000 });
      const loaded = waitForTabComplete(tabId, 12000);
      await chrome.tabs.reload(tabId);
      const ok = await loaded;
      await delay(300);
      if (!ok) cap = getCapture(tabId, true);
    }
    const freshTab = await chrome.tabs.get(tabId).catch(() => tab);
    currentUrl = freshTab && freshTab.url || currentUrl;
    cap = getCapture(tabId, true);
    if (!doReload) await delay(250); // let TLS getSecurityInfo settle on passive captures

    let dom = {};
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['lib/library-cves.js', 'content/scanner.js']
      });
      const domRes = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => self.__cybersertexScanPromise
      });
      dom = (domRes && domRes[0] && domRes[0].result) || {};
    } catch (_) { /* restricted page; network checks still run */ }

    let globals = {};
    try {
      const gRes = await chrome.scripting.executeScript({
        target: { tabId }, world: 'MAIN', func: readPageGlobals
      });
      globals = (gRes && gRes[0] && gRes[0].result) || {};
    } catch (_) {}

    let probe = null;
    if (settings.safeProbes) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ['lib/sqli-analyzer.js', 'content/probe.js']
        });
        const pRes = await chrome.scripting.executeScript({
          target: { tabId },
          func: () => self.__cybersertexRunProbes({ enabled: true })
        });
        probe = (pRes && pRes[0] && pRes[0].result) || null;
      } catch (_) {}
    }

    let cookies = [];
    try { cookies = await chrome.cookies.getAll({ url: currentUrl }); } catch (_) {}
    const triage = await readStorage('triage', {});

    const built = ns.Engine.buildFindings({
      url: currentUrl,
      capture: cap,
      dom,
      cookies,
      globals,
      probe
    });
    const findings = ns.Engine.applyTriage(built.findings, triage);
    const metrics = ns.Engine.score(findings);
    const matrix = ns.Engine.buildMatrix(findings, await readStorage('matrix', {}), currentUrl, 'owasp');
    const scan = {
      scannedAt: new Date().toISOString(),
      url: currentUrl,
      origin: ns.Engine.originOf(currentUrl),
      score: metrics.score,
      grade: metrics.grade,
      counts: metrics.counts,
      findings,
      techStack: built.techStack || [],
      matrixTotals: matrix.totals,
      auto: !options.fromPopup
    };

    latestByTab.set(tabId, scan);
    if (latestByTab.size > MAX_TABS) latestByTab.delete(latestByTab.keys().next().value);
    autoCache.set(tabId, { url: normalizeUrl(currentUrl), time: Date.now() });
    await persistScan(scan, tabId);
    return { ok: true, scan };
  } finally {
    inFlight.delete(tabId);
  }
}

async function persistScan(scan, tabId) {
  const history = await readStorage('history', []);
  const next = [scan].concat(history.filter(x => x.url !== scan.url)).slice(0, 20);
  const latestScans = await readStorage('latestScans', {});
  latestScans[String(tabId)] = scan;
  const keys = Object.keys(latestScans);
  if (keys.length > MAX_TABS) delete latestScans[keys[0]];
  await chrome.storage.local.set({ history: next, latestScans });
  try {
    await chrome.action.setBadgeText({ text: String(scan.counts.critical + scan.counts.high), tabId });
    await chrome.action.setBadgeBackgroundColor({ color: '#dc2626', tabId });
  } catch (_) {}
}

/* ---------- automatic detection when a website opens ---------- */

async function maybeAutoScan(tabId, url, force) {
  if (tabId == null || !/^https?:\/\//i.test(url || '')) return;
  if (inFlight.has(tabId)) return;
  const self = selfReloads.get(tabId);
  if (self && self.expires > Date.now() && normalizeUrl(self.url) === normalizeUrl(url)) return;
  const settings = Object.assign({}, DEFAULT_SETTINGS, await readStorage('settings', DEFAULT_SETTINGS));
  if (settings.autoScan === false || !settings.authorizationConfirmed) return;
  if (!ns.Engine.isInScope(url, settings.allowlist)) return;
  if (!await hasHostPermission()) return;
  const cached = autoCache.get(tabId);
  if (!force && cached && cached.url === normalizeUrl(url) &&
      Date.now() - cached.time < AUTO_SCAN_THROTTLE_MS) return;
  await performScan(tabId, { fromPopup: false });
}

chrome.tabs.onUpdated.addListener(function (tabId, changeInfo, tab) {
  if (changeInfo.status !== 'complete') return;
  const url = (tab && tab.url) || changeInfo.url || '';
  // Only run on actual page loads, not hash-only changes.
  maybeAutoScan(tabId, url, false).catch(() => {});
});

chrome.tabs.onActivated.addListener(function (info) {
  chrome.tabs.get(info.tabId, function (tab) {
    if (!tab || !/^https?:\/\//i.test(tab.url || '')) return;
    if (latestByTab.has(info.tabId) || inFlight.has(info.tabId)) return;
    maybeAutoScan(info.tabId, tab.url, false).catch(() => {});
  });
});

chrome.tabs.onRemoved.addListener(function (tabId) {
  captures.delete(tabId);
  latestByTab.delete(tabId);
  autoCache.delete(tabId);
  selfReloads.delete(tabId);
});

/* ---------- message contract ---------- */

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  (async function () {
    const action = msg && msg.action;
    if (action === 'PING') {
      return { ok: true, permission: await hasHostPermission() };
    }
    if (action === 'HAS_PERMISSION') {
      return { ok: true, granted: await hasHostPermission() };
    }
    if (action === 'REQUEST_PERMISSION') {
      return { ok: true, granted: await chrome.permissions.request({ origins: ['<all_urls>'] }) };
    }
    if (action === 'REVOKE_PERMISSION') {
      return { ok: true, removed: await chrome.permissions.remove({ origins: ['<all_urls>'] }) };
    }
    if (action === 'RUN_SCAN') {
      const tabId = msg.tabId != null ? msg.tabId : (sender.tab && sender.tab.id);
      return performScan(tabId, { fromPopup: true });
    }
    if (action === 'GET_LATEST_SCAN') {
      const tabId = msg.tabId;
      let scan = tabId != null ? latestByTab.get(tabId) : null;
      if (!scan) {
        const map = await readStorage('latestScans', {});
        scan = tabId != null ? map[String(tabId)] || null : null;
      }
      return { ok: true, scan: scan || null };
    }
    if (action === 'START_CAPTURE') {
      const tabId = msg.tabId != null ? msg.tabId : (sender.tab && sender.tab.id);
      if (tabId == null) return { ok: false, error: 'No tab id' };
      getCapture(tabId, true);
      setActiveCapture(tabId);
      return { ok: true, tabId };
    }
    if (action === 'GET_CAPTURE') {
      return { ok: true, capture: captures.get(msg.tabId) || null };
    }
    if (action === 'STOP_CAPTURE') {
      captures.delete(msg.tabId);
      if (activeCaptureTabId === msg.tabId) {
        activeCaptureTabId = null;
        chrome.storage.local.remove('activeCapture');
      }
      return { ok: true };
    }
    if (action === 'GET_COOKIES') {
      try { return { ok: true, cookies: await chrome.cookies.getAll({ url: msg.url }) }; }
      catch (_) { return { ok: true, cookies: [] }; }
    }
    if (action === 'GET_TRIAGE') {
      return { ok: true, triage: await readStorage('triage', {}) };
    }
    if (action === 'SET_TRIAGE') {
      const triage = await readStorage('triage', {});
      triage[msg.id] = {
        status: ns.Engine.normalizeVerdict(msg.status === 'confirmed' ? 'true_positive' : msg.status),
        note: msg.note || '',
        triagedAt: new Date().toISOString()
      };
      await chrome.storage.local.set({ triage });
      return { ok: true, triage };
    }
    if (action === 'DELETE_TRIAGE') {
      const triage = await readStorage('triage', {});
      delete triage[msg.id];
      await chrome.storage.local.set({ triage });
      return { ok: true, triage };
    }
    if (action === 'GET_MATRIX') {
      return { ok: true, matrix: await readStorage('matrix', {}) };
    }
    if (action === 'SET_MATRIX') {
      const matrix = await readStorage('matrix', {});
      const key = String(msg.id || '');
      if (!key) return { ok: false, error: 'Missing matrix entry id' };
      if (msg.remove) delete matrix[key];
      else matrix[key] = {
        origin: msg.origin || '', scope: msg.scope || 'owasp',
        code: msg.code || '', categoryName: msg.categoryName || '',
        status: ns.Engine.normalizeVerdict(msg.status),
        title: msg.title || '', evidence: msg.evidence || '',
        note: msg.note || '', scannedAt: new Date().toISOString()
      };
      await chrome.storage.local.set({ matrix });
      return { ok: true, matrix };
    }
    if (action === 'GET_SETTINGS') {
      return { ok: true, settings: Object.assign({}, DEFAULT_SETTINGS, await readStorage('settings', DEFAULT_SETTINGS)) };
    }
    if (action === 'SET_SETTINGS') {
      const settings = Object.assign({}, DEFAULT_SETTINGS, msg.settings || {});
      await chrome.storage.local.set({ settings });
      return { ok: true, settings };
    }
    if (action === 'SAVE_SCAN') {
      const scan = {
        scannedAt: msg.scannedAt,
        url: msg.url,
        origin: msg.origin,
        score: msg.score,
        grade: msg.grade,
        counts: msg.counts,
        findings: msg.findings || [],
        techStack: msg.techStack || [],
        matrixTotals: msg.matrixTotals || null,
        auto: Boolean(msg.auto)
      };
      await persistScan(scan, msg.tabId);
      if (msg.tabId != null) latestByTab.set(msg.tabId, scan);
      return { ok: true, history: await readStorage('history', []) };
    }
    if (action === 'GET_HISTORY') {
      return { ok: true, history: await readStorage('history', []) };
    }
    if (action === 'DELETE_HISTORY_ITEM') {
      const history = (await readStorage('history', [])).filter(x => x.scannedAt !== msg.scannedAt);
      await chrome.storage.local.set({ history });
      return { ok: true, history };
    }
    if (action === 'CLEAR_HISTORY') {
      await chrome.storage.local.set({ history: [], latestScans: {} });
      latestByTab.clear();
      return { ok: true, history: [] };
    }
    return { ok: false, error: 'Unknown action: ' + action };
  })().then(sendResponse).catch(err => sendResponse({ ok: false, error: String(err && err.message || err) }));
  return true;
});

chrome.runtime.onInstalled.addListener(function () {
  chrome.storage.local.get('settings', function (res) {
    if (!res.settings) chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
    else chrome.storage.local.set({ settings: Object.assign({}, DEFAULT_SETTINGS, res.settings) });
  });
});
