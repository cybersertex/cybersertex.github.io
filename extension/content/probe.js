/*
 * Cybersertex Deep Website Vulnerability Scanner - opt-in SAFE probe module.
 * Only runs when the user explicitly enables "Active safe probes" on an
 * allowlisted, authorized target. Uses credential-free same-origin GETs with
 * an inert alphanumeric marker and (for numeric/SQL-shaped params only) a
 * single quote to observe database error signatures. No executable XSS
 * payloads, no UNION/stacked SQL, no POST, no data extraction.
 */
(function (root) {
  'use strict';
  const ns = (root.CybersertexScan = root.CybersertexScan || {});
  const SKIP_PARAM = /(?:pass|pwd|token|auth|session|sess|csrf|xsrf|key|otp|card|ssn|secret|apikey|api_key)/i;

  function randomMarker() {
    let s = '';
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    const arr = new Uint8Array(8);
    if (root.crypto && root.crypto.getRandomValues) root.crypto.getRandomValues(arr);
    else for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
    for (let i = 0; i < arr.length; i++) s += chars[arr[i] % chars.length];
    return 'cyb' + s + 'mk';
  }

  async function getText(url, timeoutMs) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs || 8000) : null;
    try {
      const opts = { method: 'GET', credentials: 'omit', cache: 'no-store', redirect: 'follow' };
      if (ctrl) opts.signal = ctrl.signal;
      const res = await fetch(url, opts);
      const text = await res.text();
      return { ok: res.ok, status: res.status, url: res.url, text: text.slice(0, 150000) };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function contextOfMarker(text, marker) {
    const idx = text.toLowerCase().indexOf(marker.toLowerCase());
    if (idx === -1) return null;
    const before = text.slice(Math.max(0, idx - 160), idx);
    const after = text.slice(idx, idx + 160);
    const risky = [
      { label: 'inline <script>', re: /<script\b[^>]*>[^<]*$/i },
      { label: 'HTML event-handler attribute', re: /\bon[a-z]+\s*=\s*["'][^"']*$/i },
      { label: 'javascript:/URL attribute', re: /\b(?:href|src|action|formaction|srcdoc)\s*=\s*["'](?:javascript:|data:)?[^"']*$/i },
      { label: 'raw tag boundary', re: /<[a-z][^>]*$/i },
      { label: 'style attribute', re: /\bstyle\s*=\s*["'][^"']*$/i }
    ];
    let hit = null;
    for (const r of risky) if (r.re.test(before)) { hit = r; break; }
    return {
      marker,
      context: hit ? hit.label : 'text / safe attribute',
      risky: Boolean(hit),
      snippet: (before.slice(-120) + '[' + marker + ']' + after.slice(0, 80)).replace(/\s+/g, ' ').trim()
    };
  }

  async function run(options) {
    const opts = options || {};
    const result = {
      checkedAt: new Date().toISOString(),
      checkedUrl: '',
      probes: [],
      sqlErrors: [],
      reflections: [],
      blocked: ''
    };
    if (!opts.enabled) { result.blocked = 'Active safe probes are disabled.'; return result; }
    if (!/^https?:/i.test(location.href)) { result.blocked = 'Only http/https pages can be probed.'; return result; }

    let base;
    try {
      base = new URL(location.href);
    } catch (_) { result.blocked = 'Invalid page URL.'; return result; }
    const candidates = [];
    base.searchParams.forEach((value, name) => {
      if (SKIP_PARAM.test(name) || value.length > 120) return;
      const numeric = /^\d+$/.test(value);
      const sqlish = ns.SqliAnalyzer && ns.SqliAnalyzer.paramInventory(base.href)
        .some(p => p.name === name && p.sqlNamed);
      candidates.push({ name, value, numeric, sqlish });
    });
    if (!candidates.length) { result.blocked = 'No non-sensitive URL parameters to probe.'; return result; }
    result.checkedUrl = base.href;

    // Probe 1: inert alphanumeric marker on the first candidate parameter.
    const marker = randomMarker();
    const markerParam = candidates[0];
    const markerUrl = new URL(base.href);
    markerUrl.searchParams.set(markerParam.name, marker);
    try {
      const baseline = await getText(base.href, 7000);
      const probe = await getText(markerUrl.href, 7000);
      result.probes.push({ param: markerParam.name, kind: 'inert-marker', status: probe.status, url: markerUrl.href });
      const ctx = contextOfMarker(probe.text, marker);
      const baseCtx = contextOfMarker(baseline.text, marker);
      if (ctx && ctx.risky && !baseCtx) {
        result.reflections.push({ param: markerParam.name, context: ctx.context, snippet: ctx.snippet, url: markerUrl.href });
      }
      const baseErrors = ns.SqliAnalyzer ? ns.SqliAnalyzer.scanTextForSqlErrors(baseline.text, base.href) : [];
      const probeErrors = ns.SqliAnalyzer ? ns.SqliAnalyzer.scanTextForSqlErrors(probe.text, markerUrl.href) : [];
      const baseSigs = new Set(baseErrors.map(e => e.engine + '|' + e.signature));
      probeErrors.forEach(e => { if (!baseSigs.has(e.engine + '|' + e.signature)) result.sqlErrors.push(e); });
    } catch (e) {
      result.probes.push({ param: markerParam.name, kind: 'inert-marker', error: String(e && e.message || e) });
    }

    // Probe 2: lone single quote on one numeric / SQL-shaped parameter only.
    const quoteParam = candidates.find(c => c.numeric || c.sqlish);
    if (quoteParam && result.sqlErrors.length < 3) {
      const quoteUrl = new URL(base.href);
      quoteUrl.searchParams.set(quoteParam.name, quoteParam.value + "'");
      try {
        const baselineQ = await getText(base.href, 7000);
        const probeQ = await getText(quoteUrl.href, 7000);
        result.probes.push({ param: quoteParam.name, kind: 'single-quote', status: probeQ.status, url: quoteUrl.href });
        const baseErrors = ns.SqliAnalyzer ? ns.SqliAnalyzer.scanTextForSqlErrors(baselineQ.text, base.href) : [];
        const probeErrors = ns.SqliAnalyzer ? ns.SqliAnalyzer.scanTextForSqlErrors(probeQ.text, quoteUrl.href) : [];
        const baseSigs = new Set(baseErrors.map(e => e.engine + '|' + e.signature));
        probeErrors.forEach(e => { if (!baseSigs.has(e.engine + '|' + e.signature)) result.sqlErrors.push(e); });
      } catch (e) {
        result.probes.push({ param: quoteParam.name, kind: 'single-quote', error: String(e && e.message || e) });
      }
    }
    return result;
  }

  root.__cybersertexRunProbes = run;
})(typeof self !== 'undefined' ? self : this);
