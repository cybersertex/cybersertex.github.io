/*
 * Client-side library fingerprinting + curated CVE signature list.
 * Signatures are conservative heuristics: a match is always reported as
 * "needs verification" with advisory links so the reviewer confirms the exact
 * build and affected code path before calling it a true positive.
 */
(function (root) {
  'use strict';
  const ns = (root.CybersertexScan = root.CybersertexScan || {});

  function parseVersion(value) {
    if (typeof value !== 'string') return null;
    const m = value.trim().match(/^v?(\d+)\.(\d+)(?:\.(\d+))?/);
    if (!m) return null;
    return {
      major: Number(m[1]),
      minor: Number(m[2]),
      patch: Number(m[3] || 0),
      pre: /-/.test(value.trim())
    };
  }

  function compareVersions(a, b) {
    const av = typeof a === 'string' ? parseVersion(a) : a;
    const bv = typeof b === 'string' ? parseVersion(b) : b;
    if (!av || !bv) return 0;
    if (av.major !== bv.major) return av.major < bv.major ? -1 : 1;
    if (av.minor !== bv.minor) return av.minor < bv.minor ? -1 : 1;
    if (av.patch !== bv.patch) return av.patch < bv.patch ? -1 : 1;
    if (av.pre !== bv.pre) return av.pre ? -1 : 1;
    return 0;
  }

  // min/max are inclusive version bounds; max null means "up to and including".
  const SIGNATURES = [
    {
      library: 'jQuery',
      min: '1.0.0', max: '3.4.999',
      fixedIn: '3.5.0',
      cves: ['CVE-2020-11022', 'CVE-2020-11023'],
      impact: 'XSS when passing untrusted HTML to DOM manipulation methods',
      url: 'https://nvd.nist.gov/vuln/detail/CVE-2020-11022'
    },
    {
      library: 'jQuery',
      min: '1.0.0', max: '3.3.999',
      fixedIn: '3.4.0',
      cves: ['CVE-2019-11358'],
      impact: 'Prototype pollution in jQuery.extend',
      url: 'https://nvd.nist.gov/vuln/detail/CVE-2019-11358'
    },
    {
      library: 'Bootstrap',
      min: '3.0.0', max: '3.4.0',
      fixedIn: '3.4.1',
      cves: ['CVE-2019-8331'],
      impact: 'XSS in tooltip/popover data-template',
      url: 'https://nvd.nist.gov/vuln/detail/CVE-2019-8331'
    },
    {
      library: 'Bootstrap',
      min: '4.0.0', max: '4.3.1',
      fixedIn: '4.3.2',
      cves: ['CVE-2019-8331'],
      impact: 'XSS in tooltip/popover data-template',
      url: 'https://nvd.nist.gov/vuln/detail/CVE-2019-8331'
    },
    {
      library: 'lodash',
      min: '3.0.0', max: '4.17.20',
      fixedIn: '4.17.21',
      cves: ['CVE-2021-23337', 'CVE-2020-8203', 'CVE-2019-10744'],
      impact: 'Command injection via template and prototype pollution',
      url: 'https://nvd.nist.gov/vuln/detail/CVE-2021-23337'
    },
    {
      library: 'moment',
      min: '2.0.0', max: '2.29.3',
      fixedIn: '2.29.4',
      cves: ['CVE-2022-31129'],
      impact: 'Regular expression denial of service (ReDoS) in date parsing',
      url: 'https://nvd.nist.gov/vuln/detail/CVE-2022-31129'
    },
    {
      library: 'Handlebars',
      min: '1.0.0', max: '4.7.6',
      fixedIn: '4.7.7',
      cves: ['CVE-2021-23369', 'CVE-2021-23383'],
      impact: 'Template injection / RCE when compiling untrusted templates',
      url: 'https://nvd.nist.gov/vuln/detail/CVE-2021-23369'
    },
    {
      library: 'AngularJS',
      min: '1.0.0', max: '1.7.999',
      fixedIn: '1.8.0',
      cves: ['CVE-2019-10768', 'CVE-2020-7676'],
      impact: 'Prototype pollution and sanitization bypass',
      url: 'https://nvd.nist.gov/vuln/detail/CVE-2020-7676'
    }
  ];

  // Banner / source-text patterns used as fallback when globals are absent.
  const BANNER_PATTERNS = [
    { library: 'jQuery', re: /jQuery\s+v?(\d+\.\d+\.\d+)/i },
    { library: 'Bootstrap', re: /Bootstrap\s+v?(\d+\.\d+\.\d+)/i },
    { library: 'lodash', re: /lodash\s+v?(\d+\.\d+\.\d+)/i },
    { library: 'moment', re: /moment\.js\s+v?(\d+\.\d+\.\d+)/i },
    { library: 'Handlebars', re: /Handlebars\.VERSION\s*=\s*["'](\d+\.\d+\.\d+)/i },
    { library: 'AngularJS', re: /AngularJS\s+v?(\d+\.\d+\.\d+)/i }
  ];

  const SRC_PATTERNS = [
    { library: 'jQuery', re: /jquery(?:[-\/])?(\d+\.\d+(?:\.\d+)?)/i },
    { library: 'Bootstrap', re: /bootstrap(?:[-\/])?(\d+\.\d+(?:\.\d+)?)/i },
    { library: 'lodash', re: /lodash(?:[-\/])?(\d+\.\d+(?:\.\d+)?)/i },
    { library: 'moment', re: /moment(?:[-\/])?(\d+\.\d+(?:\.\d+)?)/i },
    { library: 'Handlebars', re: /handlebars(?:[-\/])?(\d+\.\d+(?:\.\d+)?)/i },
    { library: 'AngularJS', re: /angular(?:js)?(?:[-\/])?(\d+\.\d+(?:\.\d+)?)/i }
  ];

  function globalsFromWindow(win) {
    const found = [];
    function add(library, version, source) {
      if (version && parseVersion(String(version))) {
        found.push({ library, version: String(version), source });
      }
    }
    try {
      if (win.jQuery && win.jQuery.fn && win.jQuery.fn.jquery) add('jQuery', win.jQuery.fn.jquery, 'window.jQuery.fn.jquery');
      if (win.$ && win.$.fn && win.$.fn.jquery) add('jQuery', win.$.fn.jquery, 'window.$.fn.jquery');
      if (win.angular && win.angular.version && win.angular.version.full) add('AngularJS', win.angular.version.full, 'window.angular.version.full');
      if (win.moment && win.moment.version) add('moment', win.moment.version, 'window.moment.version');
      if (win._ && win._.VERSION) add('lodash', win._.VERSION, 'window._.VERSION');
      if (win.lodash && win.lodash.VERSION) add('lodash', win.lodash.VERSION, 'window.lodash.VERSION');
      if (win.Handlebars && win.Handlebars.VERSION) add('Handlebars', win.Handlebars.VERSION, 'window.Handlebars.VERSION');
      if (win.bootstrap && win.bootstrap.Tooltip && win.bootstrap.Tooltip.VERSION) add('Bootstrap', win.bootstrap.Tooltip.VERSION, 'window.bootstrap.Tooltip.VERSION');
    } catch (_) { /* cross-origin / getter errors are non-fatal */ }
    return found;
  }

  function fromScriptSrc(url) {
    const found = [];
    for (const p of SRC_PATTERNS) {
      const m = String(url || '').match(p.re);
      if (m) found.push({ library: p.library, version: m[1], source: 'script URL' });
    }
    return found;
  }

  function fromSourceText(text) {
    const found = [];
    const head = String(text || '').slice(0, 4096);
    for (const p of BANNER_PATTERNS) {
      const m = head.match(p.re);
      if (m) found.push({ library: p.library, version: m[1], source: 'library banner' });
    }
    return found;
  }

  function matchAdvisories(detections) {
    const hits = [];
    for (const det of detections) {
      const ver = parseVersion(det.version);
      if (!ver) continue;
      for (const sig of SIGNATURES) {
        if (sig.library !== det.library) continue;
        if (compareVersions(ver, parseVersion(sig.min)) >= 0 &&
            compareVersions(ver, parseVersion(sig.max)) <= 0) {
          hits.push({
            library: det.library,
            version: det.version,
            source: det.source,
            fixedIn: sig.fixedIn,
            cves: sig.cves,
            impact: sig.impact,
            url: sig.url
          });
        }
      }
    }
    // Deduplicate by library + version + first CVE.
    const seen = new Set();
    return hits.filter(h => {
      const key = h.library + '|' + h.version + '|' + h.cves[0];
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  ns.LibraryCheck = {
    compareVersions,
    parseVersion,
    globalsFromWindow,
    fromScriptSrc,
    fromSourceText,
    matchAdvisories,
    SIGNATURES
  };
})(typeof self !== 'undefined' ? self : this);
