/*
 * Cybersertex Deep Website Vulnerability Scanner - XSS analysis module.
 * Static source -> sink review of first-party scripts plus reflection context
 * classification. Never executes page code or injects executable payloads.
 */
(function (root) {
  'use strict';
  const ns = (root.CybersertexScan = root.CybersertexScan || {});

  const SOURCES = [
    { name: 'location.search / URLSearchParams', re: /(?:location\.search|URLSearchParams|getParameter|location\.href\.split\s*\(\s*["']\?)/i },
    { name: 'location.hash', re: /location\.hash/i },
    { name: 'location.pathname', re: /location\.pathname/i },
    { name: 'document.referrer', re: /document\.referrer/i },
    { name: 'window.name', re: /window\.name/i },
    { name: 'postMessage event.data', re: /(?:addEventListener\s*\(\s*["']message["']|onmessage)[\s\S]{0,200}e\.data|\.data\s*(?:\.|\[)/i },
    { name: 'form / input value', re: /(?:\.value|FormData|querySelector\([^)]*input)/i },
    { name: 'fetch / XHR response', re: /\.(?:json|text)\s*\(|responseText|innerHTML\s*=\s*(?:xhr|res|data)/i }
  ];

  const SINKS = [
    { name: 'innerHTML', kind: 'HTML', re: /\.innerHTML\s*=/g },
    { name: 'outerHTML', kind: 'HTML', re: /\.outerHTML\s*=/g },
    { name: 'insertAdjacentHTML', kind: 'HTML', re: /insertAdjacentHTML\s*\(/g },
    { name: 'document.write', kind: 'HTML', re: /document\.write(?:ln)?\s*\(/g },
    { name: 'jQuery .html()', kind: 'HTML', re: /\$\([^)]*\)\.html\s*\(/g },
    { name: 'jQuery DOM insert', kind: 'HTML', re: /\$\([^)]*\)\.(?:append|prepend|after|before|replaceWith|wrap)\s*\(/g },
    { name: 'createContextualFragment', kind: 'HTML', re: /createContextualFragment\s*\(/g },
    { name: 'DOMParser.parseFromString', kind: 'HTML', re: /parseFromString\s*\(/g },
    { name: 'eval', kind: 'EXEC', re: /\beval\s*\(/g },
    { name: 'new Function', kind: 'EXEC', re: /new\s+Function\s*\(/g },
    { name: 'string timer', kind: 'EXEC', re: /\bset(?:Timeout|Interval)\s*\(\s*["'`]/g },
    { name: 'script src / text', kind: 'EXEC', re: /(?:createElement\s*\(\s*["']script["']\)|script\.src\s*=|script\.text\s*=|script\.textContent\s*=)/gi },
    { name: 'setAttribute URL/event', kind: 'ATTR', re: /setAttribute\s*\(\s*["'`](?:href|src|action|formaction|srcdoc|on[a-z]+|style)["'`]/gi },
    { name: 'location / window.open', kind: 'URL', re: /(?:location\.(?:href|assign|replace)|window\.open)\s*\(/g },
    { name: 'iframe srcdoc', kind: 'HTML', re: /\.srcdoc\s*=/g }
  ];

  const SANITIZER_OK = /(?:DOMPurify\.sanitize|sanitizeHtml|bleach|escapeHtml|encodeURIComponent|textContent\s*=|createTextNode|setAttribute\s*\(\s*["']value["'])/i;
  const WEAK_SANITIZER = /function\s+sanitize(?:Html|Input|String)?\s*\([^)]*\)\s*\{[^}]{0,400}\.replace\s*\(\s*\/<script/i;

  function clip(s, n) {
    const v = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    return v.length > n ? v.slice(0, n) + '…' : v;
  }

  function analyzeScripts(scripts) {
    const taint = [];
    const weakSanitizers = [];
    const seen = new Set();
    for (const entry of (scripts || [])) {
      const text = String(entry.text || '');
      if (!text || text.length > 600000) continue;
      if (WEAK_SANITIZER.test(text)) weakSanitizers.push({ source: entry.source, snippet: clip((text.match(WEAK_SANITIZER) || [''])[0], 180) });

      for (const sink of SINKS) {
        sink.re.lastIndex = 0;
        let m;
        while ((m = sink.re.exec(text)) !== null) {
          // Window of 420 chars before the sink to look for a reachable source.
          const before = text.slice(Math.max(0, m.index - 420), m.index + 80);
          const after = text.slice(m.index, m.index + 160);
          for (const src of SOURCES) {
            if (!src.re.test(before)) continue;
            const key = entry.source + '|' + sink.name + '|' + src.name;
            if (seen.has(key)) continue;
            seen.add(key);
            const sanitized = SANITIZER_OK.test(after) || SANITIZER_OK.test(before.slice(-120));
            taint.push({
              source: src.name,
              sink: sink.name,
              sinkKind: sink.kind,
              file: entry.source,
              sanitized,
              confidence: sanitized ? 'low' : (sink.kind === 'HTML' || sink.kind === 'EXEC' ? 'medium' : 'low'),
              snippet: clip(before.slice(-180) + ' >>> ' + after.slice(0, 100), 280)
            });
          }
          if (sink.re.global && taint.length > 40) break;
        }
        if (taint.length > 40) break;
      }
    }
    return { taint: taint.slice(0, 24), weakSanitizers: weakSanitizers.slice(0, 6) };
  }

  function classifyContexts(reflections) {
    const out = [];
    for (const r of (reflections || [])) {
      let context = 'text';
      let tag = '';
      let attr = '';
      const el = r.element || {};
      if (el.tag) tag = String(el.tag).toLowerCase();
      if (el.attr) attr = String(el.attr).toLowerCase();
      if (/^on[a-z]+$/.test(attr)) context = 'event handler attribute';
      else if (/^(?:href|src|action|formaction|srcdoc)$/.test(attr)) context = 'URL/resource attribute';
      else if (attr === 'style') context = 'style attribute';
      else if (r.inInlineScript) context = 'inline script';
      else if (el.hasRawMarkup) context = 'raw HTML markup';
      else if (attr) context = 'HTML attribute (' + attr + ')';

      const risky = /event handler|inline script|URL\/resource|raw HTML|style attribute/.test(context);
      out.push({
        name: r.name || 'location.hash',
        value: r.value || '',
        context,
        tag,
        attr,
        risky,
        encoded: Boolean(r.encoded)
      });
    }
    return out;
  }

  ns.XssAnalyzer = { analyzeScripts, classifyContexts, SOURCES, SINKS };
})(typeof self !== 'undefined' ? self : this);
