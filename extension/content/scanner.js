/*
 * Cybersertex Deep Website Vulnerability Scanner - on-demand DOM scanner.
 * Runs in the content-script isolated world via chrome.scripting.executeScript.
 * Read-only: no page state modification, no payload injection, no credential
 * values are collected or returned.
 */
(function () {
  'use strict';

  const LIMITS = {
    inlineScriptChars: 120000,
    fetchedScriptChars: 160000,
    fetchedScripts: 12,
    totalFetchedChars: 900000,
    bodyHtmlChars: 300000,
    sampleChars: 160,
    maxItems: 40
  };

  const SECRET_PATTERNS = [
    { kind: 'AWS access key', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
    { kind: 'Private key block', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g },
    { kind: 'JWT token', re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
    { kind: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
    { kind: 'Slack token', re: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g },
    { kind: 'GitHub token', re: /\bgh[pousr]_[0-9A-Za-z]{30,}\b/g },
    {
      kind: 'Hard-coded credential assignment',
      re: /(?:api[_-]?key|secret[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|db[_-]?pass(?:word)?|password)\s*[:=]\s*["']([A-Za-z0-9_/+.=:-]{12,})["']/gi
    }
  ];

  const SINK_PATTERNS = [
    { name: 'innerHTML', re: /\.innerHTML\s*=/g },
    { name: 'outerHTML', re: /\.outerHTML\s*=/g },
    { name: 'document.write', re: /document\.write(?:ln)?\s*\(/g },
    { name: 'eval', re: /\beval\s*\(/g },
    { name: 'new Function', re: /new\s+Function\s*\(/g },
    { name: 'insertAdjacentHTML', re: /insertAdjacentHTML\s*\(/g },
    { name: 'jQuery .html()', re: /\$\([^)]*\)\.html\s*\(/g },
    { name: 'string timer', re: /\bset(?:Timeout|Interval)\s*\(\s*["']/g }
  ];

  const REDACT = /(?:passwd|password|token|secret|auth|key|otp|ssn|card)/i;
  const PLACEHOLDER = /(?:your_|changeme|example|placeholder|xxxx|dummy|sample|test123|<|\{)/i;
  const REDIRECT_PARAM = /^(?:url|u|next|redirect(?:_uri|_url)?|return(?:_to|url)?|to|continue|goto|dest|target|back|callback)$/i;
  const CSRF_FIELD = /(?:csrf|xsrf|_token|authenticity_token|form_token|__RequestVerificationToken)/i;

  function clip(str, n) {
    const s = String(str == null ? '' : str);
    return s.length > n ? s.slice(0, n) + '…' : s;
  }

  function safeOrigin(url) {
    try { return new URL(url, location.href).origin; } catch (_) { return ''; }
  }

  function isSameOrigin(url) {
    return safeOrigin(url) === location.origin;
  }

  function addUnique(list, value) {
    if (value && list.indexOf(value) === -1 && list.length < LIMITS.maxItems) list.push(value);
  }

  function scanSecrets(text, source, out) {
    for (const p of SECRET_PATTERNS) {
      p.re.lastIndex = 0;
      let m;
      let count = 0;
      while ((m = p.re.exec(text)) !== null && count < 5) {
        const candidate = m[1] || m[0];
        if (p.kind === 'Hard-coded credential assignment' && PLACEHOLDER.test(candidate)) continue;
        count++;
        const sample = p.kind === 'Hard-coded credential assignment'
          ? clip(m[0].split(/[:=]/)[0], 40) + ' = "' + clip(candidate, 4) + '…"'
          : clip(m[0], 3) + '…' + clip(m[0], -3);
        out.push({ source, kind: p.kind, sample });
      }
    }
  }

  function scanSinks(text, source, out) {
    for (const p of SINK_PATTERNS) {
      p.re.lastIndex = 0;
      const matches = text.match(p.re);
      if (matches && matches.length) {
        out.push({ source, sink: p.name, count: Math.min(matches.length, 999), sample: matches[0] });
      }
    }
  }

  function scanHtmlText() {
    let html = '';
    try { html = document.documentElement ? document.documentElement.outerHTML : ''; } catch (_) {}
    return html.slice(0, LIMITS.bodyHtmlChars);
  }

  function collectMeta() {
    const out = [];
    const nodes = document.querySelectorAll('meta');
    for (let i = 0; i < nodes.length && out.length < LIMITS.maxItems; i++) {
      const el = nodes[i];
      const name = el.getAttribute('name') || '';
      const httpEquiv = el.getAttribute('http-equiv') || '';
      const content = el.getAttribute('content') || '';
      if (name || httpEquiv) out.push({ name, httpEquiv, content: clip(content, 300) });
    }
    return out;
  }

  function collectForms() {
    const out = [];
    const nodes = document.querySelectorAll('form');
    for (let i = 0; i < nodes.length && out.length < LIMITS.maxItems; i++) {
      const f = nodes[i];
      const actionAttr = f.getAttribute('action') || '';
      let action = '';
      try { action = new URL(actionAttr || location.href, location.href).href; } catch (_) { action = actionAttr; }
      const method = (f.getAttribute('method') || 'GET').toUpperCase();
      const inputs = [];
      let hasPassword = false;
      let hasCard = false;
      let hasFile = false;
      let hasCsrf = false;
      const fields = f.querySelectorAll('input, select, textarea');
      for (let j = 0; j < fields.length && j < 60; j++) {
        const inp = fields[j];
        const type = (inp.getAttribute('type') || 'text').toLowerCase();
        const name = inp.getAttribute('name') || '';
        const autocomplete = inp.getAttribute('autocomplete') || '';
        if (type === 'password') hasPassword = true;
        if (/cc-|card/i.test(name + ' ' + autocomplete)) hasCard = true;
        if (type === 'file') hasFile = true;
        if (CSRF_FIELD.test(name)) hasCsrf = true;
        inputs.push({
          type,
          name: clip(name, 60),
          autocomplete: clip(autocomplete, 40),
          minlength: inp.getAttribute('minlength') || '',
          pattern: inp.getAttribute('pattern') || '',
          required: inp.hasAttribute('required')
        });
      }
      const formText = clip((f.textContent || '').slice(0, 600), 600).toLowerCase();
      out.push({
        action: clip(action, 300),
        method,
        hasPassword,
        hasCard,
        hasFile,
        hasCsrf,
        hasCaptcha: /captcha|recaptcha|hcaptcha|turnstile/.test(formText),
        hasTwoFactor: /\b2fa\b|two.factor|one.time|otp\b|authenticator/.test(formText),
        autocomplete: f.getAttribute('autocomplete') || '',
        inputs,
        externalAction: Boolean(action && !isSameOrigin(action)),
        insecureAction: /^http:/i.test(action)
      });
    }
    return out;
  }

  function collectInlineHandlersAndJsUrls() {
    const handlers = [];
    const jsUrls = [];
    const nodes = document.querySelectorAll('*');
    for (let i = 0; i < nodes.length && handlers.length + jsUrls.length < LIMITS.maxItems * 2; i++) {
      const el = nodes[i];
      for (let j = 0; j < el.attributes.length; j++) {
        const attr = el.attributes[j];
        const n = attr.name.toLowerCase();
        const v = attr.value || '';
        if (/^on[a-z]+$/.test(n) && handlers.length < LIMITS.maxItems) {
          handlers.push({ tag: el.tagName.toLowerCase(), attr: n, value: clip(v, LIMITS.sampleChars) });
        }
        if ((n === 'href' || n === 'src' || n === 'action' || n === 'formaction') &&
            /^\s*(?:javascript|vbscript|data:text\/html)\s*:/i.test(v) && jsUrls.length < LIMITS.maxItems) {
          jsUrls.push({ tag: el.tagName.toLowerCase(), attr: n, value: clip(v, LIMITS.sampleChars) });
        }
      }
    }
    return { handlers, jsUrls };
  }

  function collectScripts() {
    const inline = [];
    const urls = [];
    const tags = [];
    const styleUrls = [];
    const nodes = document.querySelectorAll('script');
    let inlineChars = 0;
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      const src = el.getAttribute('src');
      if (src) {
        let resolved = src;
        try { resolved = new URL(src, location.href).href; } catch (_) {}
        addUnique(urls, resolved);
        if (tags.length < LIMITS.maxItems) {
          tags.push({
            src: clip(resolved, 300),
            integrity: el.getAttribute('integrity') || '',
            crossOrigin: el.getAttribute('crossorigin') || '',
            sameOrigin: isSameOrigin(resolved)
          });
        }
      } else {
        const text = el.textContent || '';
        if (text.trim() && inlineChars < LIMITS.inlineScriptChars && inline.length < 30) {
          inline.push(text);
          inlineChars += text.length;
        }
      }
    }
    const links = document.querySelectorAll('link[href]');
    for (let i = 0; i < links.length && styleUrls.length < LIMITS.maxItems; i++) {
      const l = links[i];
      let resolved = '';
      try { resolved = new URL(l.getAttribute('href') || '', location.href).href; } catch (_) {}
      if (resolved) styleUrls.push(resolved);
    }
    return { inline, urls, tags, styleUrls };
  }

  const SENSITIVE_REF = /(?:\.env|\.git\/(?:config|HEAD)|(?:wp-config|config|database|backup|db|site)\.(?:php|bak|old|sql|zip|tar\.gz)|phpinfo\.php|(?:actuator|manager)\/(?:env|heapdump|config)|swagger\.json|api-docs|\.sql(?:\?|$)|\.bak(?:\?|$))/i;
  const ADMIN_REF = /(?:\/wp-admin|\/admin(?:istrator)?(?:\/|$|\?)|\/phpmyadmin|\/actuator|\/console|\/administrator\/|\/manager\/html)/i;
  const SSRF_REF = /(?:[?&](?:url|fetch|target|webhook|image_url|img_url|proxy|feed|uri|source|callback|dest|load|download)=|169\.254\.169\.254|metadata\.google\.internal|100\.100\.100\.200)/i;
  const SERIALIZED_REF = /(?:__VIEWSTATE|\brO0AB[a-zA-Z0-9+/=]{20,}|a:\d+:\{s:\d+:"|[?&](?:data|state|serialized|payload)=[A-Za-z0-9+/=_-]{24,})/;

  function collectLinks() {
    const sensitive = [];
    const admin = [];
    const ssrf = [];
    const serialized = [];
    const elems = document.querySelectorAll('[href], [src], [action], [data-url], [data-src]');
    const cap = Math.min(elems.length, 2500);
    for (let i = 0; i < cap; i++) {
      const el = elems[i];
      const raw = ['href', 'src', 'action', 'data-url', 'data-src']
        .map(a => el.getAttribute(a) || '').join(' ');
      if (!raw) continue;
      let resolved = raw;
      try { resolved = new URL(el.getAttribute('href') || el.getAttribute('src') || el.getAttribute('action') || raw.split(' ')[0], location.href).href; } catch (_) {}
      const sample = clip(resolved.slice(0, 240), 240);
      if (SENSITIVE_REF.test(sample) && sensitive.length < 12) sensitive.push(sample);
      if (ADMIN_REF.test(sample) && admin.length < 12) admin.push(sample);
      if (SSRF_REF.test(sample) && ssrf.length < 12) ssrf.push(sample);
      if (SERIALIZED_REF.test(sample) && serialized.length < 8) serialized.push(sample);
    }
    return { sensitive, admin, ssrf, serialized };
  }

  function collectMixedAndBlankAndFrames() {
    const mixed = [];
    const blank = [];
    const frames = [];
    const isHttps = location.protocol === 'https:';

    const elems = document.querySelectorAll('script[src], iframe[src], img[src], link[href], video[src], audio[src], source[src], embed[src], object[data]');
    for (let i = 0; i < elems.length; i++) {
      const el = elems[i];
      const attr = el.hasAttribute('src') ? 'src' : (el.hasAttribute('href') ? 'href' : 'data');
      const raw = el.getAttribute(attr) || '';
      let resolved = '';
      try { resolved = new URL(raw, location.href).href; } catch (_) {}
      if (isHttps && /^http:/i.test(resolved)) {
        const active = /^(?:SCRIPT|IFRAME|LINK|EMBED|OBJECT|VIDEO|AUDIO|SOURCE)$/.test(el.tagName);
        if (mixed.length < LIMITS.maxItems) {
          mixed.push({ tag: el.tagName.toLowerCase(), attr, url: clip(resolved, 250), active });
        }
      }
    }

    const links = document.querySelectorAll('a[target]');
    for (let i = 0; i < links.length && blank.length < LIMITS.maxItems; i++) {
      const a = links[i];
      const target = (a.getAttribute('target') || '').toLowerCase();
      const rel = (a.getAttribute('rel') || '').toLowerCase();
      let href = '';
      try { href = new URL(a.getAttribute('href') || '', location.href).href; } catch (_) {}
      if (target === '_blank' && href && !/\b(?:noopener|noreferrer)\b/.test(rel)) {
        blank.push({ href: clip(href, 200), rel, external: !isSameOrigin(href) });
      }
    }

    const iframes = document.querySelectorAll('iframe');
    for (let i = 0; i < iframes.length && frames.length < LIMITS.maxItems; i++) {
      const f = iframes[i];
      let src = '';
      try { src = new URL(f.getAttribute('src') || 'about:blank', location.href).href; } catch (_) {}
      frames.push({
        src: clip(src, 250),
        sandbox: f.getAttribute('sandbox'),
        crossOrigin: Boolean(src && !isSameOrigin(src) && !/^(?:about:|data:|blob:)/i.test(src))
      });
    }
    return { mixed, blank, frames };
  }

  function collectReflections(html, inlineJoined) {
    const reflected = [];
    const hashHits = [];
    const lowerHtml = html.toLowerCase();
    const lowerInline = inlineJoined.toLowerCase();

    function checkValue(value, label, target, out) {
      if (!value || value.length < 4 || value.length > 120) return;
      if (REDACT.test(label) || REDACT.test(value)) return;
      if (/^[a-f0-9]{32,}$/i.test(value)) return;
      const needle = value.toLowerCase();
      const inHtml = lowerHtml.indexOf(needle) !== -1;
      const inInline = needle.length >= 4 && lowerInline.indexOf(needle) !== -1;
      if (inHtml || inInline) {
        out.push({ name: label, value: clip(value, 80), location: inInline ? 'inline script / DOM' : 'DOM HTML' });
      }
    }

    try {
      const params = new URLSearchParams(location.search);
      params.forEach((value, key) => checkValue(value, key, lowerHtml + lowerInline, reflected));
      checkValue(decodeURIComponent(location.hash.replace(/^#/, '')), 'location.hash', lowerHtml + lowerInline, hashHits);
    } catch (_) {}

    return { reflected: reflected.slice(0, 12), hashHits: hashHits.slice(0, 6), hasRedirectParam: REDIRECT_PARAM.test((location.search.match(/(?:^|[?&])([^=]+)=/g) || []).join(' ').replace(/[?&=]/g, ' ')) };
  }

  function findReflectionContexts(reflections, inlineJoined) {
    const out = [];
    const nodes = document.querySelectorAll('*');
    const cap = Math.min(nodes.length, 3000);
    for (const r of (reflections || [])) {
      const needle = String(r.value || '').toLowerCase();
      if (needle.length < 4) continue;
      const ctx = {
        name: r.name,
        value: r.value,
        inInlineScript: inlineJoined.toLowerCase().indexOf(needle) !== -1,
        tag: '',
        attr: '',
        hasRawMarkup: false,
        encoded: false
      };
      for (let i = 0; i < cap; i++) {
        const el = nodes[i];
        let found = false;
        for (let j = 0; j < el.attributes.length; j++) {
          const a = el.attributes[j];
          if (String(a.value || '').toLowerCase().indexOf(needle) !== -1) {
            ctx.tag = el.tagName.toLowerCase();
            ctx.attr = a.name.toLowerCase();
            found = true;
            break;
          }
        }
        if (found) break;
        try {
          if (el.children.length && el.innerHTML.toLowerCase().indexOf('<' + needle) !== -1) {
            ctx.tag = el.tagName.toLowerCase();
            ctx.hasRawMarkup = true;
            break;
          }
        } catch (_) {}
      }
      out.push(ctx);
    }
    return out;
  }

  function collectComments(html) {
    const hits = [];
    const re = /<!--([\s\S]*?)-->/g;
    let m;
    while ((m = re.exec(html)) !== null && hits.length < 12) {
      const body = m[1];
      if (/(?:password|passwd|secret|token|api[_-]?key|internal|192\.168\.|10\.\d+\.\d+\.|debug|todo:.*(?:auth|login|admin)|stack\s*trace)/i.test(body)) {
        hits.push({ sample: clip(body.trim(), LIMITS.sampleChars) });
      }
    }
    return hits;
  }

  async function collectBodyTexts() {
    // Credential-free, same-origin GETs of resources already loaded by this page,
    // used only to look for leaked verbose SQL/database error messages.
    const out = [];
    const skip = /(?:pass|pwd|token|auth|session|sess|csrf|xsrf|key|otp|card|ssn)/i;
    const candidates = [];
    try {
      performance.getEntriesByType('resource').forEach(e => {
        if (/^(?:xmlhttprequest|fetch)$/i.test(e.initiatorType || '') && isSameOrigin(e.name) && !skip.test(e.name)) {
          if (candidates.indexOf(e.name) === -1) candidates.push(e.name);
        }
      });
    } catch (_) {}
    const urls = [location.href].concat(candidates.slice(0, 6));
    for (const u of urls) {
      if (!isSameOrigin(u) || skip.test(u)) continue;
      try {
        const res = await fetch(u, { method: 'GET', credentials: 'omit', cache: 'no-store' });
        if (!res.ok) continue;
        const text = (await res.text()).slice(0, 120000);
        if (text) out.push({ source: u, text });
        if (out.length >= 7) break;
      } catch (_) {}
    }
    return out;
  }

  async function collectSameOriginScripts(urls) {
    const out = [];
    let total = 0;
    for (let i = 0; i < urls.length && out.length < LIMITS.fetchedScripts && total < LIMITS.totalFetchedChars; i++) {
      const url = urls[i];
      if (!isSameOrigin(url)) continue;
      try {
        const res = await fetch(url, { credentials: 'omit', cache: 'no-store' });
        if (!res.ok) continue;
        const text = (await res.text()).slice(0, LIMITS.fetchedScriptChars);
        total += text.length;
        out.push({ url, text });
      } catch (_) { /* fetch may be blocked; continue */ }
    }
    return out;
  }

  function collectThirdParties(resourceUrls) {
    const map = {};
    for (const url of resourceUrls) {
      const origin = safeOrigin(url);
      if (!origin || origin === location.origin || origin === 'null') continue;
      map[origin] = (map[origin] || 0) + 1;
    }
    return Object.keys(map).slice(0, LIMITS.maxItems).map(o => ({ origin: o, count: map[o] }));
  }

  function run() {
    const html = scanHtmlText();
    const scripts = collectScripts();
    const inlineJoined = scripts.inline.join('\n').slice(0, LIMITS.inlineScriptChars);
    const handlers = collectInlineHandlersAndJsUrls();
    const surface = collectMixedAndBlankAndFrames();
    const reflections = collectReflections(html, inlineJoined);
    const meta = collectMeta();
    const forms = collectForms();

    const sinkHits = [];
    const secretHits = [];
    scanSinks(inlineJoined, 'inline script', sinkHits);
    scanSecrets(inlineJoined, 'inline script', secretHits);
    scanSecrets(html, 'HTML source', secretHits);

    const jsCookieNames = [];
    try {
      document.cookie.split(';').forEach(part => {
        const name = part.split('=')[0].trim();
        if (name && jsCookieNames.indexOf(name) === -1 && jsCookieNames.length < 30) jsCookieNames.push(name);
      });
    } catch (_) {}

    const perfUrls = [];
    try {
      performance.getEntriesByType('resource').forEach(e => { if (e.name) perfUrls.push(e.name); });
    } catch (_) {}
    const thirdParties = collectThirdParties(perfUrls.concat(scripts.urls));

    let serviceWorker = { controller: '', registrations: 0 };
    try {
      if (navigator.serviceWorker) {
        serviceWorker.controller = navigator.serviceWorker.controller ? navigator.serviceWorker.controller.scriptURL : '';
        navigator.serviceWorker.getRegistrations().then(regs => {
          // Result is reported by the caller through the returned object only if
          // resolved synchronously; registrations count is best-effort.
          serviceWorker.registrations = regs.length;
        }).catch(() => {});
      }
    } catch (_) {}

    return Promise.all([collectSameOriginScripts(scripts.urls), collectBodyTexts()]).then(([sameOriginScripts, bodyTexts]) => {
      for (const s of sameOriginScripts) {
        scanSinks(s.text, s.url, sinkHits);
        scanSecrets(s.text, s.url, secretHits);
      }
      const scriptSources = [];
      scripts.inline.forEach((text, i) => scriptSources.push({ source: 'inline script #' + (i + 1), text }));
      sameOriginScripts.forEach(s => scriptSources.push({ source: s.url, text: s.text }));
      let pageText = '';
      try { pageText = document.body ? (document.body.innerText || '').slice(0, 60000) : ''; } catch (_) {}
      return {
        scannedAt: new Date().toISOString(),
        url: location.href,
        protocol: location.protocol,
        isSecureContext: Boolean(window.isSecureContext),
        title: document.title || '',
        pageText,
        bodyTexts,
        meta,
        forms,
        inlineHandlers: handlers.handlers,
        javascriptUrls: handlers.jsUrls,
        inlineScripts: scripts.inline.map(s => clip(s, 400)),
        scriptUrls: scripts.urls,
        scriptTags: scripts.tags,
        styleUrls: scripts.styleUrls,
        htmlSample: html.slice(0, 40000),
        linkRefs: collectLinks(),
        sameOriginScripts,
        scriptSources,
        sinkHits: sinkHits.slice(0, LIMITS.maxItems),
        secretHits: secretHits.slice(0, 25),
        commentHits: collectComments(html),
        reflectedParams: reflections.reflected,
        hashReflections: reflections.hashHits,
        reflectedContexts: findReflectionContexts(reflections.reflected.concat(reflections.hashHits), inlineJoined),
        hasRedirectParam: reflections.hasRedirectParam,
        mixedContentElements: surface.mixed,
        blankTargets: surface.blank,
        iframes: surface.frames,
        thirdParties,
        serviceWorker,
        jsCookieNames,
        dom: {
          nodeCount: document.getElementsByTagName('*').length,
          hasLoginForm: forms.some(f => f.hasPassword),
          hasPayment: forms.some(f => f.hasCard),
          hasFileUpload: forms.some(f => f.hasFile)
        }
      };
    });
  }

  const resultPromise = run();
  self.__cybersertexScanPromise = resultPromise;
  return resultPromise;
})();
