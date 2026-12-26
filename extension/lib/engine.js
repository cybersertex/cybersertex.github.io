/*
 * Cybersertex Deep Website Vulnerability Scanner - rule engine.
 * Pure functions: combines network capture + DOM inspection + cookie metadata
 * into findings with evidence, verification steps and a risk score.
 */
(function (root) {
  'use strict';
  const ns = (root.CybersertexScan = root.CybersertexScan || {});
  const RULES = ns.RULES || {};

  const SENSITIVE_COOKIE = /(?:session|sess|sid|auth|token|jwt|login|user|account|csrf|billing|pass)/i;
  const REDIRECT_PARAM = /^(?:url|u|next|redirect(?:_uri|_url)?|return(?:_to|url)?|to|continue|goto|dest|target|back|callback)$/i;
  const LOOPBACK = /^(?:localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/i;

  function originOf(url) {
    try { return new URL(url).origin; } catch (_) { return ''; }
  }

  function hostOf(url) {
    try { return new URL(url).hostname; } catch (_) { return ''; }
  }

  function isLoopback(url) {
    return LOOPBACK.test(hostOf(url));
  }

  function header(headers, name) {
    if (!Array.isArray(headers)) return '';
    const lower = name.toLowerCase();
    for (let i = 0; i < headers.length; i++) {
      if (headers[i] && String(headers[i].name || '').toLowerCase() === lower) {
        return String(headers[i].value || '');
      }
    }
    return '';
  }

  function headerValues(headers, name) {
    if (!Array.isArray(headers)) return [];
    const lower = name.toLowerCase();
    return headers.filter(h => h && String(h.name || '').toLowerCase() === lower).map(h => String(h.value || ''));
  }

  function parseSetCookie(value) {
    const parts = String(value || '').split(';');
    const pair = parts[0].split('=');
    const name = (pair[0] || '').trim();
    const attrs = {};
    for (let i = 1; i < parts.length; i++) {
      const p = parts[i].trim();
      const eq = p.indexOf('=');
      const k = (eq === -1 ? p : p.slice(0, eq)).toLowerCase();
      attrs[k] = eq === -1 ? true : p.slice(eq + 1).trim();
    }
    return {
      name,
      valueLength: (pair[1] || '').length,
      secure: Boolean(attrs.secure),
      httpOnly: Boolean(attrs.httponly),
      sameSite: attrs.samesite ? String(attrs.samesite) : '',
      path: attrs.path ? String(attrs.path) : '/',
      domain: attrs.domain ? String(attrs.domain) : ''
    };
  }

  function normalizeCookies(capture, apiCookies) {
    const out = [];
    const seen = new Set();
    function push(c, source) {
      if (!c || !c.name) return;
      const key = c.name + '|' + (c.domain || '') + '|' + (c.path || '/');
      if (seen.has(key)) return;
      seen.add(key);
      out.push(Object.assign({}, c, { source }));
    }
    const responses = (capture && capture.responses) || [];
    for (const r of responses) {
      for (const raw of headerValues(r.headers, 'set-cookie')) {
        const c = parseSetCookie(raw);
        c.fromUrl = r.url;
        c.fromHttp = /^http:/i.test(r.url || '');
        push(c, 'Set-Cookie');
      }
    }
    for (const c of (apiCookies || [])) {
      push({
        name: c.name,
        secure: Boolean(c.secure),
        httpOnly: Boolean(c.httpOnly),
        sameSite: c.sameSite === 'no_restriction' ? 'None' : (c.sameSite === 'lax' ? 'Lax' : (c.sameSite === 'strict' ? 'Strict' : '')),
        path: c.path || '/',
        domain: c.domain || '',
        fromUrl: '',
        fromHttp: false
      }, 'cookies API');
    }
    return out;
  }

  function buildFindings(input) {
    const url = input.url || '';
    const origin = originOf(url);
    const isHttps = /^https:/i.test(url);
    const capture = input.capture || {};
    const dom = input.dom || {};
    const responses = capture.responses || [];
    const requests = capture.requests || [];
    const redirects = capture.redirects || [];
    const errors = capture.errors || [];
    const originsByRequest = capture.originsByRequest || {};
    const cookies = normalizeCookies(capture, input.cookies);
    const findings = [];
    const seenRules = new Set();

    function add(ruleId, evidence, extras) {
      const rule = RULES[ruleId];
      if (!rule || seenRules.has(ruleId)) return null;
      seenRules.add(ruleId);
      const finding = {
        id: origin + '::' + ruleId,
        ruleId,
        title: rule.title,
        category: rule.category,
        severity: (extras && extras.severity) || rule.severity,
        confidence: (extras && extras.confidence) || rule.confidence,
        status: 'review',
        note: '',
        triagedAt: '',
        evidence: Array.isArray(evidence) ? evidence : [String(evidence)],
        why: rule.why,
        positive: rule.positive,
        falsePositive: rule.falsePositive,
        howToCheck: rule.howToCheck,
        fix: rule.fix,
        cwe: rule.cwe,
        owasp: rule.owasp,
        owaspCode: ns.owaspCodeOf ? ns.owaspCodeOf(rule) : '',
        refs: rule.refs || []
      };
      if (extras && extras.advisories) finding.advisories = extras.advisories;
      findings.push(finding);
      return finding;
    }

    // --- Main response selection (last 2xx main_frame, else last main_frame) ---
    let main = null;
    for (const r of responses) {
      if (r.type !== 'main_frame') continue;
      if (!main || (r.statusCode >= 200 && r.statusCode < 300)) main = r;
    }
    const h = (name) => header(main && main.headers, name);
    const hv = (name) => headerValues(main && main.headers, name);

    // --- Transport & TLS ---
    if (/^http:/i.test(url) && !isLoopback(url)) {
      add('no-https', ['Active page URL: ' + url]);
    }
    const proto = main && main.securityInfo && main.securityInfo.protocol ? String(main.securityInfo.protocol) : '';
    if (isHttps && proto && !/^(?:TLS 1\.[23]|QUIC)/i.test(proto)) {
      add('tls-weak-protocol', ['Negotiated protocol for main document: ' + proto]);
    }
    const certErrors = errors.filter(e => /ERR_CERT_|certificate/i.test(e.error || ''));
    const cert = main && main.securityInfo && main.securityInfo.certificate;
    const certStatus = main && main.securityInfo && Number(main.securityInfo.certErrorStatus || 0);
    let certEvidence = certErrors.map(e => e.error + ' (' + hostOf(e.url) + ')');
    if (certStatus) certEvidence.push('Browser certificate error status: ' + certStatus);
    if (cert && cert.validTo && new Date(cert.validTo).getTime() < Date.now()) {
      certEvidence.push('Certificate expired on ' + cert.validTo);
    }
    if (cert && cert.validFrom && new Date(cert.validFrom).getTime() > Date.now() + 60000) {
      certEvidence.push('Certificate not valid until ' + cert.validFrom);
    }
    if (certEvidence.length) add('tls-cert-invalid', certEvidence);

    if (isHttps) {
      const hsts = h('strict-transport-security');
      if (!hsts) {
        add('hsts-missing', ['No Strict-Transport-Security header on HTTPS main document (' + hostOf(url) + ').']);
      } else {
        const m = hsts.match(/max-age\s*=\s*(\d+)/i);
        if (m && Number(m[1]) < 31536000) {
          add('hsts-weak', ['Strict-Transport-Security: ' + hsts]);
        }
      }
    }

    const domMixed = (dom.mixedContentElements || []);
    const activeMixed = domMixed.filter(x => x.active).map(x => x.tag + ' ' + x.url);
    const networkMixed = isHttps ? requests
      .filter(r => /^http:/i.test(r.url || '') && /^(?:script|stylesheet|iframe|xmlhttprequest|fetch|websocket|other|image)$/i.test(r.type || '')
        && /^(?:script|stylesheet|iframe|xmlhttprequest|fetch|websocket|other)$/i.test(r.type || ''))
      .map(r => (r.type || 'request') + ' ' + r.url) : [];
    const activeAll = activeMixed.concat(networkMixed);
    if (activeAll.length) {
      add('mixed-content-active', activeAll.slice(0, 8).map(s => 'HTTP active resource: ' + s), { confidence: 'high' });
    }
    const passiveMixed = domMixed.filter(x => !x.active).map(x => x.tag + ' ' + x.url);
    if (passiveMixed.length) add('mixed-content-passive', passiveMixed.slice(0, 8).map(s => 'HTTP passive resource: ' + s));

    const httpRedirects = redirects.filter(r => /^https:/i.test(r.from || '') && /^http:/i.test(r.to || ''));
    if (httpRedirects.length) {
      add('redirect-to-http', httpRedirects.slice(0, 5).map(r => r.from + ' -> ' + r.to));
    }

    // --- Cookies & sessions ---
    const sensitiveCookies = cookies.filter(c => SENSITIVE_COOKIE.test(c.name));
    const insecureCookies = cookies.filter(c => !c.secure && (SENSITIVE_COOKIE.test(c.name) || c.fromHttp || dom.dom && dom.dom.hasLoginForm));
    if (insecureCookies.length) {
      add('insecure-cookie', insecureCookies.slice(0, 8).map(c =>
        c.name + ' (Secure absent' + (c.fromHttp ? ', set over HTTP' : '') + (c.source ? ', ' + c.source : '') + ')'),
        { confidence: insecureCookies.some(c => SENSITIVE_COOKIE.test(c.name) || c.fromHttp) ? 'high' : 'medium' });
    }
    const noHttpOnly = sensitiveCookies.filter(c => !c.httpOnly);
    if (noHttpOnly.length) {
      add('cookie-no-httponly', noHttpOnly.slice(0, 8).map(c => c.name + ' (HttpOnly absent)'), { confidence: 'medium' });
    }
    const noSameSite = cookies.filter(c => !c.sameSite || (c.sameSite.toLowerCase() === 'none' && !c.secure));
    if (noSameSite.length) {
      add('cookie-no-samesite', noSameSite.slice(0, 8).map(c => c.name + ' (SameSite ' + (c.sameSite || 'absent') + ')'), { confidence: 'medium' });
    }
    const prefixBad = cookies.filter(c => /^__Host-/i.test(c.name)
      ? (!c.secure || c.path !== '/' || c.domain)
      : (/^__Secure-/i.test(c.name) && !c.secure));
    if (prefixBad.length) {
      add('cookie-prefix-misuse', prefixBad.slice(0, 8).map(c => c.name + ' (prefix requirements not met)'));
    }
    const jsSensitive = (dom.jsCookieNames || []).filter(name => SENSITIVE_COOKIE.test(name) &&
      !sensitiveCookies.some(c => c.name === name && c.httpOnly));
    if (jsSensitive.length) {
      add('cookie-js-readable', ['document.cookie exposes names: ' + jsSensitive.slice(0, 8).join(', ') ], { confidence: 'low' });
    }

    // --- Security headers ---
    const cspVals = hv('content-security-policy');
    const csp = cspVals[0] || '';
    const metaCsp = (dom.meta || []).filter(m => /content-security-policy/i.test(m.httpEquiv || '')).map(m => m.content).join('; ');
    const effectiveCsp = csp || metaCsp;
    const reportOnly = Boolean(h('content-security-policy-report-only'));
    if (!effectiveCsp) {
      add('csp-missing', [
        'No enforcing Content-Security-Policy header or meta tag on main document.' + (reportOnly ? ' (Report-Only header detected: monitoring only.)' : '')
      ]);
    } else {
      const directive = (name) => {
        const m = effectiveCsp.match(new RegExp('(?:^|;)\\s*' + name + '\\s+([^;]*)', 'i'));
        return m ? m[1].trim() : null;
      };
      const scriptSrc = directive('script-src') || directive('default-src') || '';
      const hasNonceOrHash = /'nonce-|'sha(?:256|384|512)-/i.test(effectiveCsp);
      if (/'unsafe-inline'/i.test(scriptSrc) && !hasNonceOrHash) {
        add('csp-unsafe-inline', ['Effective script-src/default-src: ' + scriptSrc]);
      }
      if (/'unsafe-eval'/i.test(scriptSrc)) {
        add('csp-unsafe-eval', ['Effective script-src/default-src: ' + scriptSrc]);
      }
      if (/(?:^|\s)\*(?:\s|$)|(?:^|\s)https:(?:\s|$)/i.test(scriptSrc) && !/'strict-dynamic'/i.test(scriptSrc)) {
        add('csp-wildcard', ['Effective script-src/default-src: ' + scriptSrc], { confidence: 'medium' });
      }
      // frame-ancestors is only honored in an HTTP header CSP, never in a <meta> CSP.
      const checkedDirs = csp ? ['object-src', 'base-uri', 'frame-ancestors'] : ['object-src', 'base-uri'];
      const missingDirs = checkedDirs.filter(d => directive(d) === null);
      if (missingDirs.length && !reportOnly) {
        add('csp-missing-directives', ['CSP present but missing directives: ' + missingDirs.join(', ') + (csp ? '' : ' (frame-ancestors requires a header CSP)')]);
      }
    }

    if (!h('x-content-type-options')) {
      add('nosniff-missing', ['X-Content-Type-Options header absent on main document.']);
    }
    const frameAncestors = csp.match(/(?:^|;)\s*frame-ancestors\s+([^;]*)/i);
    if (!h('x-frame-options') && !frameAncestors) {
      add('xfo-clickjacking', ['Neither X-Frame-Options nor CSP frame-ancestors on main document.']);
    }

    const metaReferrer = (dom.meta || []).filter(m => /^referrer$/i.test(m.name || '')).map(m => m.content);
    const refPolicy = (h('referrer-policy') || metaReferrer[0] || '').trim();
    if (!refPolicy) {
      add('referrer-policy-missing', ['No Referrer-Policy header or meta tag.']);
    } else if (/unsafe-url|no-referrer-when-downgrade/i.test(refPolicy)) {
      add('referrer-policy-unsafe', ['Referrer-Policy: ' + refPolicy]);
    }
    if (!h('permissions-policy') && !h('feature-policy')) {
      add('permissions-policy-missing', ['Permissions-Policy header absent on main document.']);
    }
    if (!h('cross-origin-opener-policy') && !h('cross-origin-embedder-policy')) {
      add('coop-coep-missing', ['Neither Cross-Origin-Opener-Policy nor Cross-Origin-Embedder-Policy is set.']);
    }
    const bannerHeaders = ['server', 'x-powered-by', 'x-aspnet-version', 'x-aspnetmvc-version'];
    const banners = bannerHeaders.filter(n => h(n) && /\d/.test(h(n))).map(n => n + ': ' + h(n));
    if (banners.length) {
      add('server-version-disclosure', banners, { confidence: 'medium' });
    }
    const cacheControl = (h('cache-control') || '').toLowerCase();
    if ((dom.dom && (dom.dom.hasLoginForm || dom.dom.hasPayment)) &&
        !/no-store/.test(cacheControl) && !/no-cache/.test(h('pragma') || '')) {
      add('cache-sensitive-page', [
        'Page contains ' + (dom.dom.hasLoginForm ? 'a password form' : 'payment fields') +
        '; Cache-Control: ' + (h('cache-control') || '(absent)')
      ], { confidence: 'low' });
    }

    // --- CORS & redirects ---
    for (const r of responses) {
      const acao = header(r.headers, 'access-control-allow-origin');
      const acac = header(r.headers, 'access-control-allow-credentials');
      if (!acao) continue;
      if (acao === '*' && /^true$/i.test(acac)) {
        add('cors-wildcard-credentials', [r.url + ' -> ACAO: *, ACAC: true'], { confidence: 'high' });
      } else if (/^true$/i.test(acac) && acao !== origin && /^https?:\/\/[^/]+$/i.test(acao)) {
        const reqOrigin = originsByRequest[r.requestId] || '';
        if (reqOrigin && reqOrigin === acao && originOf(reqOrigin) !== origin) {
          add('cors-origin-reflection', [
            r.url + ' reflected Origin: ' + reqOrigin + ' with Access-Control-Allow-Credentials: true'
          ], { confidence: 'low' });
        }
      }
    }
    const externalRedirects = redirects.filter(r => {
      if (!r.to || !/^https?:/i.test(r.to)) return false;
      try {
        const from = new URL(r.from);
        const to = new URL(r.to);
        if (from.origin === to.origin) return false;
        return true;
      } catch (_) { return false; }
    });
    const paramNames = (function () {
      try { return Array.from(new URL(url).searchParams.keys()); } catch (_) { return []; }
    })();
    const redirectParamHit = paramNames.filter(n => REDIRECT_PARAM.test(n));
    if (externalRedirects.length && (redirectParamHit.length || dom.hasRedirectParam)) {
      add('open-redirect-indicator', externalRedirects.slice(0, 5).map(r =>
        'Redirect ' + r.from + ' -> ' + r.to + (redirectParamHit.length ? ' (redirect-like param: ' + redirectParamHit.join(', ') + ')' : '')),
        { confidence: 'low' });
    }

    // --- DOM & client code ---
    if ((dom.inlineHandlers || []).length) {
      add('inline-event-handlers', dom.inlineHandlers.slice(0, 6).map(x =>
        '<' + x.tag + ' ' + x.attr + '="' + x.value + '"'), { confidence: 'medium' });
    }
    if ((dom.javascriptUrls || []).length) {
      add('javascript-url', dom.javascriptUrls.slice(0, 6).map(x =>
        '<' + x.tag + ' ' + x.attr + '="' + x.value + '"'), { confidence: 'medium' });
    }
    if ((dom.sinkHits || []).length) {
      add('dom-sinks', dom.sinkHits.slice(0, 8).map(x =>
        x.sink + ' x' + x.count + ' in ' + x.source), { confidence: 'low' });
    }
    if ((dom.reflectedParams || []).length) {
      const nonTrivial = dom.reflectedParams.filter(x => x.value.length >= 6);
      if (nonTrivial.length) {
        add('reflected-parameter', nonTrivial.slice(0, 6).map(x =>
          'Param "' + x.name + '" value "' + x.value + '" seen in ' + x.location), { confidence: 'low' });
      }
    }
    if ((dom.hashReflections || []).length) {
      add('hash-reflection', dom.hashReflections.slice(0, 5).map(x =>
        'location.hash "' + x.value + '" seen in ' + x.location), { confidence: 'low' });
    }
    const postForms = (dom.forms || []).filter(f => f.method === 'POST');
    const csrfLess = postForms.filter(f => !f.hasCsrf);
    if (csrfLess.length && (!cookies.some(c => /^(?:lax|strict)$/i.test(c.sameSite)))) {
      add('missing-csrf-token', csrfLess.slice(0, 5).map(f =>
        'POST form action=' + f.action + ', fields=' + f.inputs.length + ', no CSRF token field'), { confidence: 'low' });
    }
    const loginForms = (dom.forms || []).filter(f => f.hasPassword);
    if (loginForms.some(f => /^http:/i.test(url) || f.insecureAction)) {
      add('login-over-http', loginForms.filter(f => /^http:/i.test(url) || f.insecureAction)
        .map(f => 'Password form action=' + f.action + ' on ' + url));
    } else if (loginForms.some(f => f.externalAction)) {
      add('login-third-party', loginForms.filter(f => f.externalAction).map(f =>
        'Password form on ' + origin + ' submits to ' + f.action), { confidence: 'low' });
    }
    const blankExternal = (dom.blankTargets || []).filter(x => x.external);
    if (blankExternal.length) {
      add('blank-target-noopener', blankExternal.slice(0, 6).map(x => 'Link ' + x.href + ' rel="' + x.rel + '"'));
    }

    // --- Disclosure & supply chain ---
    if ((dom.secretHits || []).length) {
      add('secret-in-source', dom.secretHits.slice(0, 8).map(x =>
        x.kind + ' in ' + x.source + ' (' + x.sample + ')'), { confidence: 'low' });
    }
    if ((dom.commentHits || []).length) {
      add('comment-info-disclosure', dom.commentHits.slice(0, 6).map(x =>
        'HTML comment: ' + x.sample), { confidence: 'low' });
    }

    const detections = [];
    const LC = ns.LibraryCheck;
    if (LC && input.globals) {
      LC.globalsFromWindow(input.globals).forEach(d => detections.push(d));
    }
    if (LC) {
      (dom.scriptUrls || []).forEach(u => LC.fromScriptSrc(u).forEach(d => detections.push(d)));
      (dom.sameOriginScripts || []).forEach(s => LC.fromSourceText(s.text).forEach(d => detections.push(d)));
      const advisories = LC.matchAdvisories(detections);
      if (advisories.length) {
        add('outdated-library', advisories.slice(0, 8).map(a =>
          a.library + ' ' + a.version + ' (' + a.source + ') affected by ' + a.cves.join(', ') +
          '; fixed in ' + a.fixedIn + '; ' + a.impact), { confidence: 'medium', advisories });
      }
    }

    const thirdPartyOrigins = (dom.thirdParties || []).map(x => x.origin);
    if (thirdPartyOrigins.length >= 6) {
      add('third-party-scripts', ['Third-party origins (' + thirdPartyOrigins.length + '): ' +
        thirdPartyOrigins.slice(0, 10).join(', ')]);
    }
    const unsandboxed = (dom.iframes || []).filter(f => f.crossOrigin && f.sandbox === null);
    if (unsandboxed.length) {
      add('iframe-no-sandbox', unsandboxed.slice(0, 5).map(f => 'iframe ' + f.src + ' (no sandbox attribute)'),
        { confidence: 'medium' });
    }
    if (dom.serviceWorker && dom.serviceWorker.controller) {
      const swUrl = dom.serviceWorker.controller;
      if (!isHttps || originOf(swUrl) !== origin) {
        add('service-worker-active', ['Service worker controlling page: ' + swUrl]);
      }
    }

    // --- Deep XSS analysis: static source -> sink taint & reflection contexts ---
    const XA = ns.XssAnalyzer;
    if (XA) {
      const xss = XA.analyzeScripts(dom.scriptSources || []);
      const taint = (xss.taint || []).filter(t => !t.sanitized);
      if (taint.length) {
        add('xss-dom-taint', taint.slice(0, 6).map(t =>
          t.source + ' -> ' + t.sink + ' [' + t.confidence + '] in ' + t.file + ': ' + t.snippet),
          { confidence: taint.some(t => t.sinkKind === 'HTML' || t.sinkKind === 'EXEC') ? 'medium' : 'low' });
      }
      if ((xss.weakSanitizers || []).length) {
        add('xss-weak-sanitizer', xss.weakSanitizers.map(s =>
          'Weak sanitizer in ' + s.source + ': ' + s.snippet));
      }
      const contexts = XA.classifyContexts(dom.reflectedContexts || []);
      const riskyContexts = contexts.filter(c => c.risky && !c.encoded);
      if (riskyContexts.length) {
        add('xss-reflected-context', riskyContexts.slice(0, 6).map(c =>
          'Param "' + c.name + '" reflected in ' + c.context +
          (c.tag ? ' <' + c.tag + '>' : '') + (c.attr ? ' attr=' + c.attr : '') +
          ' (value "' + String(c.value).slice(0, 60) + '")'));
      }
    }

    // --- Deep SQL injection indicators: errors, parameter shapes, query building ---
    const SA = ns.SqliAnalyzer;
    if (SA) {
      const allTexts = [];
      if (dom.pageText) allTexts.push({ source: 'rendered page text', text: dom.pageText });
      (dom.bodyTexts || []).forEach(t => allTexts.push({ source: 'credential-free GET ' + t.source, text: t.text || '' }));
      (input.probe && input.probe.bodyTexts || []).forEach(t => allTexts.push(t));
      // DOM scripts / HTML comments can also echo verbose DB errors in debug pages.
      if (Array.isArray(dom.commentHits)) {
        for (const c of dom.commentHits.slice(0, 8)) {
          if (c.sample && /sql|select|syntax|ora-|mysql|pdo/i.test(c.sample)) {
            allTexts.push({ source: 'HTML comment', text: c.sample });
          }
        }
      }
      const sqlErrors = [];
      for (const t of allTexts) {
        for (const e of SA.scanTextForSqlErrors(t.text, t.source)) {
          if (!sqlErrors.some(x => x.engine === e.engine && x.signature === e.signature)) sqlErrors.push(e);
        }
      }
      if (sqlErrors.length) {
        add('sqli-error-signature', sqlErrors.slice(0, 6).map(e =>
          e.engine + ' error in ' + e.source + ': "' + e.signature + '" — ' + e.snippet));
      }

      const reqInfo = SA.analyzeRequests(capture);
      const paramUrl = SA.paramInventory(url);
      const allParams = paramUrl.concat(reqInfo.riskyParams.map(name => ({ name, sqlNamed: true, sqlToken: false })));
      const sqlShaped = allParams.filter(p => p.sqlNamed || p.sqlToken);
      if (sqlShaped.length) {
        add('sqli-sql-shaped-parameter', sqlShaped.slice(0, 8).map(p =>
          'Parameter "' + p.name + '" (' + (p.sqlToken ? 'contains SQL syntax' : 'database-identifier-like name') +
          ') in ' + url.split('?')[0]), { confidence: 'low' });
      }
      if (reqInfo.graphql.length) {
        add('graphql-introspection-surface', reqInfo.graphql.map(u => 'GraphQL endpoint requested: ' + u));
      }
      if (SA.analyzeQueryConstruction(dom.scriptSources || []).length) {
        const qh = SA.analyzeQueryConstruction(dom.scriptSources || []);
        add('sqli-client-query-build', qh.slice(0, 6).map(hit =>
          hit.pattern + ' in ' + hit.file + ': ' + hit.snippet));
      }
    }

    // --- Opt-in safe probe results ---
    const probe = input.probe;
    if (probe && (probe.sqlErrors || []).length) {
      add('sqli-safe-probe-error', probe.sqlErrors.slice(0, 5).map(e =>
        'Authorized single-quote probe on ' + e.source + ' produced ' + e.engine +
        ' error "' + e.signature + '": ' + e.snippet), { confidence: 'high' });
    }
    if (probe && (probe.reflections || []).length) {
      add('xss-safe-probe-reflection', probe.reflections.slice(0, 5).map(r =>
        'Inert marker ' + r.marker + ' reflected unencoded in ' + r.context + ' via param "' + r.param +
        '" (' + r.url + '): ' + r.snippet), { confidence: 'medium' });
    }

    // --- Version / technology disclosure inventory (element icons in UI) ---
    const tech = ns.VersionCheck ? ns.VersionCheck.analyze({
      url, capture, dom, globals: input.globals, main
    }) : { items: [], inventory: [], versioned: [], hasVersionDisclosure: false };
    if (tech.hasVersionDisclosure) {
      const nonHeader = tech.versioned.filter(x => x.sources.some(s => !/^HTTP header/i.test(s)));
      const hasBannerRule = findings.some(f => f.ruleId === 'server-version-disclosure');
      if (nonHeader.length || !hasBannerRule) {
        const list = nonHeader.length ? nonHeader : tech.versioned;
        add('version-disclosure', list.slice(0, 10).map(x =>
          x.name + (x.version ? ' ' + x.version : '') + ' disclosed via ' + x.sources.join(', ')),
          { confidence: 'high' });
      }
    }

    // --- OWASP Top 10:2021 extended detections ---
    const params = (function () {
      try { return Array.from(new URL(url).searchParams.entries()); } catch (_) { return []; }
    })();
    const queryParamNames = params.map(p => p[0]);
    const pageSample = (dom.htmlSample || '') + ' ' + (dom.pageText || '');

    // A01 Broken Access Control
    const adminRefs = (dom.linkRefs && dom.linkRefs.admin) || [];
    if (adminRefs.length) {
      add('admin-surface-exposure', adminRefs.slice(0, 6).map(u => 'Admin/debug path referenced: ' + u));
    }
    const sensitiveRefs = (dom.linkRefs && dom.linkRefs.sensitive) || [];
    if (sensitiveRefs.length || /\b(?:phpinfo\(\)|INDEX OF \/)/i.test(pageSample.slice(0, 5000))) {
      add('sensitive-file-indicator', sensitiveRefs.slice(0, 6).map(u => 'Sensitive path referenced: ' + u),
        { confidence: 'medium' });
    }
    const idorParams = queryParamNames.filter(n => /^(?:id|user(?:_?id)?|account(?:_?id)?|order(?:_?id)?|invoice(?:_?id)?|doc(?:_?id)?|profile(?:_?id)?|item(?:_?id)?|uid|cid)$/i.test(n));
    const idorPaths = (capture.requests || []).map(r => {
      try { return new URL(r.url).pathname; } catch (_) { return ''; }
    }).filter(p => /\/(?:users?|accounts?|orders?|invoices?|profiles?|documents?|items?|customers?)\/\d{1,10}(?:\/|$)/i.test(p));
    if (idorParams.length || idorPaths.length) {
      const ev = [];
      params.filter(p => idorParams.indexOf(p[0]) !== -1 && /^\d{1,10}$/.test(p[1]))
        .slice(0, 4).forEach(p => ev.push('Numeric object param ' + p[0] + '=' + p[1] + ' in ' + url.split('?')[0]));
      Array.from(new Set(idorPaths)).slice(0, 4).forEach(p => ev.push('Numeric object path: ' + p));
      if (ev.length) add('idor-object-reference', ev);
    }

    // A02 Cryptographic Failures
    const scriptText = (dom.scriptSources || []).map(s => s.text || '').join('\n').slice(0, 400000);
    const weakCrypto = [];
    if (/Math\.random\s*\(\s*\)/.test(scriptText) && /(?:token|nonce|secret|session|csrf|otp|key|auth)/i.test(scriptText)) {
      const m = scriptText.match(/.{0,90}Math\.random\s*\(\s*\).{0,90}/);
      weakCrypto.push('Math.random() near security token/nonce code: ' + String(m && m[0] || '').replace(/\s+/g, ' ').slice(0, 180));
    }
    ['MD5', 'SHA-1', 'SHA1', 'DES', 'RC4'].forEach(alg => {
      const re = new RegExp('\\b' + alg + '\\b', 'i');
      if (re.test(scriptText) && /crypto|hash|digest|hmac|signature|password|token/i.test(scriptText)) {
        const m = scriptText.match(new RegExp('.{0,70}' + alg + '.{0,70}', 'i'));
        weakCrypto.push(alg + ' in security-related code: ' + String(m && m[0] || '').replace(/\s+/g, ' ').slice(0, 160));
      }
    });
    if (weakCrypto.length) add('weak-client-crypto', weakCrypto.slice(0, 5));

    const sensitiveUrlHits = [];
    for (const [name, value] of params) {
      if (!value || value.length < 3) continue;
      if (/email|e-mail|mail/i.test(name) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        sensitiveUrlHits.push('Email address in URL parameter "' + name + '"');
      } else if (/(?:phone|mobile|tel|ssn|dob|birth|card|cc|pass(?:word)?|secret|api[_-]?key|access[_-]?token)/i.test(name) && !REDACT_TEST(value)) {
        sensitiveUrlHits.push('Sensitive parameter "' + name + '" in URL (' + clipStr(value, 3) + '…)');
      }
    }
    if (sensitiveUrlHits.length) add('sensitive-data-in-url', sensitiveUrlHits.slice(0, 6), { confidence: 'medium' });

    // A03 Injection
    const cmdParams = queryParamNames.filter(n => /^(?:cmd|command|exec|shell|run|file|path|filename|host|ip|ping|traceroute|download|export|proc|service)$/i.test(n));
    if (cmdParams.length) {
      add('command-injection-param', cmdParams.slice(0, 6).map(n =>
        'Command/file/path-like parameter "' + n + '" in ' + url.split('?')[0]), { confidence: 'low' });
    }
    const tplHits = [];
    [
      { name: 'Handlebars.compile with source', re: /Handlebars\.compile\s*\([^)]*(?:location|query|param|input|data|req\.)/i },
      { name: 'Angular $compile', re: /\$compile\s*\(/ },
      { name: 'React dangerouslySetInnerHTML', re: /dangerouslySetInnerHTML\s*:/ },
      { name: 'Vue v-html template', re: /v-html\s*=/ },
      { name: 'Mustache.render with source', re: /Mustache\.render\s*\([^)]*(?:location|query|param|input|data|req\.)/i }
    ].forEach(p => {
      const m = scriptText.match(p.re);
      if (m) tplHits.push(p.name + ': ' + clipStr(m[0], 160));
    });
    if (tplHits.length) add('template-injection-sink', tplHits.slice(0, 5));

    // A04 Insecure Design
    const passwordInputs = [];
    (dom.forms || []).forEach(f => f.inputs.forEach(i => { if (i.type === 'password') passwordInputs.push({ form: f, input: i }); }));
    const weakValidation = passwordInputs.filter(x =>
      x.form.method === 'POST' && !x.form.hasCsrf && (!x.input.minlength || Number(x.input.minlength) < 8));
    if (weakValidation.length) {
      add('client-only-validation', weakValidation.slice(0, 4).map(x =>
        'POST form action=' + x.form.action + ' has password field without CSRF token or strong minlength constraint'),
        { confidence: 'low' });
    }
    const weakPwd = passwordInputs.filter(x => x.input.autocomplete === 'off' ||
      (x.input.minlength && Number(x.input.minlength) < 8) || !x.input.minlength);
    if (weakPwd.length) {
      add('weak-password-policy', weakPwd.slice(0, 4).map(x =>
        'Password input autocomplete="' + x.input.autocomplete + '", minlength="' + x.input.minlength + '" in form action=' + x.form.action));
    }
    if (/\b(?:debug\s*[:=]\s*true|staging|sandbox|testMode|devMode|environment\s*[:=]\s*["'](?:dev|staging|test))/i.test(pageSample.slice(0, 60000))) {
      const m = pageSample.match(/\b(?:debug\s*[:=]\s*true|staging|sandbox|testMode|devMode|environment\s*[:=]\s*["'](?:dev|staging|test)[^"']*["'])/i);
      add('debug-test-mode', ['Debug/staging indicator in page: ' + clipStr(m && m[0] || '', 160)]);
    }

    // A05 Security Misconfiguration
    const DEBUG_ERRORS = [
      { label: 'Flask/Werkzeug debugger', re: /Werkzeug|Flask Debugger|Pin in debug mode/i },
      { label: 'Laravel/Symfony error page', re: /Whoops!|Laravel.*Exception|Symfony.*Exception/i },
      { label: 'Django debug page', re: /DEBUG\s*=\s*True|Django.*Traceback|Request Method:\s*(?:GET|POST)/i },
      { label: 'ASP.NET exception page', re: /Yellow Screen of Death|ASP\.NET.*Exception.*Stack Trace/i },
      { label: 'PHP fatal error / warning', re: /Fatal error:\s*Uncaught|Warning:\s*(?:require|include|mysql_)/i },
      { label: 'Node/Express stack trace', re: /Express.*Stack Trace|at\s+Object\.<anonymous>\s*\(/i }
    ];
    const debugHits = [];
    const textSources = (dom.bodyTexts || []).concat([{ source: 'rendered page text', text: dom.pageText || '' }]);
    for (const t of textSources) {
      for (const d of DEBUG_ERRORS) {
        const m = String(t.text || '').match(d.re);
        if (m && debugHits.length < 5) debugHits.push(d.label + ' in ' + t.source + ': ' + clipStr(m[0], 160));
      }
    }
    if (debugHits.length) add('debug-stacktrace-exposure', debugHits, { confidence: 'high' });
    if (/(?:<title>|\b)Index of \/|Directory Listing Denied|Parent Directory/i.test(pageSample.slice(0, 20000)) &&
        /<a\s+href=["']\?|Parent Directory/i.test(pageSample.slice(0, 20000))) {
      add('directory-listing-exposure', ['Server-style "Index of /" listing detected in page HTML'], { confidence: 'medium' });
    }

    // A07 Identification & Authentication Failures
    const tokenUrl = params.filter(p => /(?:sessionid|phpsessid|jsessionid|access_token|auth_token|bearer|sid|token|csrf)/i.test(p[0]) &&
      String(p[1] || '').length >= 12);
    const hashToken = /^#(?:access_token|id_token|token|session)=([A-Za-z0-9._-]{12,})/i.exec(url);
    if (tokenUrl.length || hashToken) {
      add('session-token-in-url', tokenUrl.slice(0, 4).map(p =>
        'Token-like parameter "' + p[0] + '" in URL (' + clipStr(p[1], 3) + '…)').concat(
        hashToken ? ['Token-like fragment #' + hashToken[1] + ' in URL'] : []), { confidence: 'medium' });
    }
    const storageHits = [];
    const storeRe = /(?:localStorage|sessionStorage)\.setItem\s*\(\s*["'`]([^"'`]{1,60})["'`]/gi;
    let sm;
    while ((sm = storeRe.exec(scriptText)) !== null && storageHits.length < 6) {
      if (/(?:token|jwt|auth|session|secret|refresh|bearer|credential|user)/i.test(sm[1])) {
        storageHits.push('Web Storage write: ' + sm[0].slice(0, 140));
      }
    }
    if (storageHits.length) add('weak-token-storage', storageHits);

    // A08 Software & Data Integrity Failures
    const noSri = (dom.scriptTags || []).filter(t => !t.sameOrigin && !/^data:/i.test(t.src) &&
      !t.integrity && !/^https?:\/\/(?:localhost|127\.0\.0\.1)/i.test(t.src));
    if (noSri.length) {
      add('sri-missing', noSri.slice(0, 8).map(t =>
        'External script without integrity: ' + t.src + (t.crossOrigin ? ' (crossorigin=' + t.crossOrigin + ')' : '')),
        { confidence: 'high' });
    }
    const serializedRefs = (dom.linkRefs && dom.linkRefs.serialized) || [];
    if (serializedRefs.length) {
      add('deserialization-indicator', serializedRefs.slice(0, 5).map(u => 'Serialized state reference: ' + u));
    }

    // A09 Security Logging & Monitoring Failures
    const logHits = [];
    const logRe = /console\.(?:log|debug|info|warn|error)\s*\([^;]{0,160}(?:password|passwd|token|secret|auth|credential|ssn|card)/gi;
    let lm;
    while ((lm = logRe.exec(scriptText)) !== null && logHits.length < 5) {
      logHits.push(clipStr(lm[0], 160));
    }
    if (logHits.length) add('sensitive-data-logging', logHits);

    // A10 Server-Side Request Forgery
    const ssrfRefs = (dom.linkRefs && dom.linkRefs.ssrf) || [];
    const ssrfParam = queryParamNames.filter(n => /^(?:url|fetch|target|webhook|image_url|img_url|proxy|feed|uri|source|callback|dest)$/i.test(n));
    const metadataHit = scriptText.match(/169\.254\.169\.254|metadata\.google\.internal|100\.100\.100\.200/i) ||
      pageSample.match(/169\.254\.169\.254|metadata\.google\.internal|100\.100\.100\.200/i);
    if (ssrfRefs.length || ssrfParam.length) {
      add('ssrf-url-parameter', ssrfRefs.slice(0, 4).concat(ssrfParam.slice(0, 5).map(n =>
        'URL/fetch parameter "' + n + '" in ' + url.split('?')[0])), { confidence: 'low' });
    }
    if (metadataHit) {
      add('cloud-metadata-reference', ['Cloud metadata address "' + metadataHit[0] + '" referenced in client/parameters']);
    }

    return { findings, cookies, main, techStack: tech.inventory };
  }

  function clipStr(s, n) {
    const v = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    return v.length > n ? v.slice(0, n) + '…' : v;
  }

  function REDACT_TEST(v) {
    return /^(?:xxx+|example|placeholder|test|changeme|123456|demo)/i.test(String(v || ''));
  }

  function groupByOwasp(findings) {
    const map = {};
    (ns.OWASP_TOP10 || []).forEach(x => { map[x.code] = Object.assign({ code: x.code, name: x.name, icon: x.icon, color: x.color, findings: [] }); });
    for (const f of (findings || [])) {
      const code = ns.owaspCodeOf ? ns.owaspCodeOf(f) : 'A05';
      if (!map[code]) map[code] = { code, name: f.owasp || code, icon: 'shield', color: '#0284c7', findings: [] };
      map[code].findings.push(f);
    }
    return map;
  }

  function normalizeVerdict(status) {
    if (status === 'confirmed') return 'true_positive';
    if (status === 'true_positive' || status === 'false_positive' ||
        status === 'true_negative' || status === 'false_negative') return status;
    return 'review';
  }

  function applyTriage(findings, triageMap) {
    const map = triageMap || {};
    return findings.map(f => {
      const t = map[f.id];
      if (!t) return Object.assign({}, f, { status: 'review', note: '', triagedAt: '' });
      return Object.assign({}, f, {
        status: normalizeVerdict(t.status), note: t.note || '', triagedAt: t.triagedAt || ''
      });
    });
  }

  function score(findings) {
    const weights = ns.SEVERITY_WEIGHT || {};
    const conf = ns.CONFIDENCE_WEIGHT || {};
    const counts = {
      critical: 0, high: 0, medium: 0, low: 0, info: 0, total: findings.length,
      true_positive: 0, false_positive: 0, true_negative: 0, false_negative: 0,
      confirmed: 0, review: 0
    };
    let raw = 0;
    for (const f of findings) {
      const verdict = normalizeVerdict(f.status);
      if (counts[f.severity] !== undefined) counts[f.severity]++;
      if (counts[verdict] !== undefined) counts[verdict]++;
      if (verdict === 'true_positive') counts.confirmed++;
      if (verdict === 'review') counts.review++;
      if (verdict === 'false_positive' || verdict === 'true_negative') continue;
      const w = weights[f.severity] || 0;
      const cw = (verdict === 'true_positive' || verdict === 'false_negative') ? 1 : (conf[f.confidence] || 1);
      raw += w * cw;
    }
    const value = Math.min(100, Math.round(raw));
    const grade = value <= 15 ? 'A' : value <= 35 ? 'B' : value <= 55 ? 'C' : value <= 75 ? 'D' : 'F';
    return { score: value, grade, counts };
  }

  // Category-wise confusion matrix (TP / FP / TN / FN).
  // `matrixEntries` holds manual category-level TN/FN records keyed by
  // "<origin>::<scope>::<code>". Emitted findings contribute TP/FP only.
  function buildMatrix(findings, matrixEntries, url, scope) {
    const mode = scope === 'category' ? 'category' : 'owasp';
    const rows = [];
    if (mode === 'owasp') {
      (ns.OWASP_TOP10 || []).forEach(o => rows.push({
        code: o.code, name: o.name, icon: o.icon, color: o.color,
        counts: { true_positive: 0, false_positive: 0, true_negative: 0, false_negative: 0 },
        entries: []
      }));
    } else {
      (ns.CATEGORIES || []).forEach((c, i) => rows.push({
        code: 'C' + (i + 1), name: c, icon: ['shield', 'lock', 'sliders', 'globe', 'code', 'box'][i] || 'shield',
        color: '#0284c7',
        counts: { true_positive: 0, false_positive: 0, true_negative: 0, false_negative: 0 },
        entries: []
      }));
    }
    const byCode = {};
    rows.forEach(r => { byCode[r.name] = r; if (mode === 'owasp') byCode[r.code] = r; });
    const origin = originOf(url || '');

    function addEntry(row, entry) {
      if (!row) return;
      row.entries.push(entry);
      if (row.counts[entry.verdict] !== undefined) row.counts[entry.verdict]++;
    }

    for (const f of (findings || [])) {
      const verdict = normalizeVerdict(f.status);
      if (verdict !== 'true_positive' && verdict !== 'false_positive') continue;
      const row = mode === 'owasp'
        ? byCode[ns.owaspCodeOf ? ns.owaspCodeOf(f) : 'A05']
        : byCode[f.category];
      addEntry(row, {
        type: 'finding', id: f.id, ruleId: f.ruleId, verdict,
        title: f.title, evidence: (f.evidence || []).slice(0, 2).join('\n'),
        note: f.note || '', severity: f.severity, cwe: f.cwe,
        code: row ? row.code : '', categoryName: row ? row.name : ''
      });
    }

    const entries = matrixEntries || {};
    for (const key of Object.keys(entries)) {
      const rec = entries[key];
      if (!rec || !rec.origin || rec.origin !== origin) continue;
      const row = mode === 'owasp' ? byCode[rec.code] : byCode[rec.categoryName];
      const verdict = normalizeVerdict(rec.status);
      if (verdict !== 'true_negative' && verdict !== 'false_negative') continue;
      addEntry(row, {
        type: 'manual', id: key, verdict,
        title: rec.title || (verdict === 'true_negative'
          ? 'Verified safe: ' + (row ? row.name : rec.code)
          : 'Missed vulnerability reported: ' + (row ? row.name : rec.code)),
        evidence: rec.evidence || '', note: rec.note || '',
        scannedAt: rec.scannedAt || '', code: rec.code || (row ? row.code : ''),
        categoryName: rec.categoryName || (row ? row.name : '')
      });
    }
    const totals = { true_positive: 0, false_positive: 0, true_negative: 0, false_negative: 0 };
    rows.forEach(r => ns.VERDICT_KEYS.forEach(k => { totals[k] += r.counts[k]; }));
    return { scope: mode, rows, totals };
  }

  function matchOrigin(url, pattern) {
    const host = hostOf(url);
    const p = String(pattern || '').trim().toLowerCase();
    if (!p || !host) return false;
    if (p === '*' || p === '<all_urls>') return true;
    const clean = p.replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/:\d+$/, '');
    if (clean.startsWith('*.')) {
      const base = clean.slice(2);
      return host === base || host.endsWith('.' + base);
    }
    return host === clean || host.endsWith('.' + clean);
  }

  function isInScope(url, allowlist) {
    if (!Array.isArray(allowlist) || !allowlist.length) return true;
    return allowlist.some(p => matchOrigin(url, p));
  }

  ns.Engine = {
    buildFindings,
    applyTriage,
    score,
    normalizeCookies,
    matchOrigin,
    isInScope,
    header,
    headerValues,
    parseSetCookie,
    originOf,
    hostOf,
    groupByOwasp,
    normalizeVerdict,
    buildMatrix
  };
})(typeof self !== 'undefined' ? self : this);
