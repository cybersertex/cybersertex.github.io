/*
 * Cybersertex Deep Website Vulnerability Scanner - rule catalog.
 * Every rule carries the evidence criteria and manual verification steps that
 * let a reviewer decide TRUE POSITIVE vs FALSE POSITIVE rather than trusting a
 * scanner badge. Shared by the service worker, popup and test harness.
 */
(function (root) {
  'use strict';
  const ns = (root.CybersertexScan = root.CybersertexScan || {});

  ns.SEVERITY_WEIGHT = { critical: 26, high: 15, medium: 8, low: 3, info: 0 };
  ns.CONFIDENCE_WEIGHT = { high: 1, medium: 0.7, low: 0.4 };
  ns.CATEGORIES = [
    'Transport & TLS',
    'Cookies & Sessions',
    'Security Headers',
    'CORS & Redirects',
    'DOM & Client Code',
    'Disclosure & Supply Chain'
  ];

  // OWASP Top 10:2021 - each rule maps to one of these codes via its `owasp` field.
  ns.OWASP_TOP10 = [
    { code: 'A01', name: 'Broken Access Control', icon: 'lock', color: '#dc2626',
      summary: 'IDOR/BOLA, admin/debug surface, sensitive files, open redirects, CSRF.' },
    { code: 'A02', name: 'Cryptographic Failures', icon: 'shield', color: '#d97706',
      summary: 'Plain HTTP, weak TLS/certs, HSTS, insecure cookies, weak client crypto, sensitive data in URLs.' },
    { code: 'A03', name: 'Injection', icon: 'syringe', color: '#b91c1c',
      summary: 'XSS (DOM/reflected), SQLi indicators, command/path parameters, template injection.' },
    { code: 'A04', name: 'Insecure Design', icon: 'blueprint', color: '#7c3aed',
      summary: 'Client-only validation, weak password policy, debug/test mode, missing anti-automation cues.' },
    { code: 'A05', name: 'Security Misconfiguration', icon: 'sliders', color: '#0284c7',
      summary: 'CSP/headers, clickjacking, CORS, version disclosure, debug stack traces, directory listings.' },
    { code: 'A06', name: 'Vulnerable & Outdated Components', icon: 'box', color: '#0891b2',
      summary: 'Outdated JS libraries matched to CVEs, large third-party supply chain.' },
    { code: 'A07', name: 'Identification & Authentication Failures', icon: 'key', color: '#4f46e5',
      summary: 'Session tokens in URLs/clients, credential exposure, login form hygiene.' },
    { code: 'A08', name: 'Software & Data Integrity Failures', icon: 'checklist', color: '#0d9488',
      summary: 'Missing Subresource Integrity (SRI), unsafe deserialization indicators, unverified scripts.' },
    { code: 'A09', name: 'Security Logging & Monitoring Failures', icon: 'log', color: '#64748b',
      summary: 'Verbose errors in responses, credentials/PII written to browser console logs.' },
    { code: 'A10', name: 'Server-Side Request Forgery (SSRF)', icon: 'globe', color: '#be123c',
      summary: 'URL/fetch parameters that may be server-fetched, cloud metadata references.' }
  ];

  ns.owaspCodeOf = function (ruleOrFinding) {
    const s = String((ruleOrFinding && (ruleOrFinding.owaspCode || ruleOrFinding.owasp)) || '');
    const m = s.match(/\b(A0[1-9]|A10)\b/);
    return m ? m[1] : 'A05';
  };

  // Confusion-matrix verdicts. Findings emitted by the scanner can be triaged as
  // TP or FP; TN and FN are recorded per category when the scanner emitted no alert
  // (or a different alert) and the reviewer manually verified that category.
  ns.VERDICTS = {
    true_positive: { label: 'True Positive', short: 'TP', color: '#15803d',
      desc: 'Scanner flagged an alert and manual verification confirmed a real vulnerability.' },
    false_positive: { label: 'False Positive', short: 'FP', color: '#64748b',
      desc: 'Scanner flagged an alert but manual verification showed no vulnerability.' },
    true_negative: { label: 'True Negative', short: 'TN', color: '#0369a1',
      desc: 'Scanner emitted no alert for this category and the security control was verified safe.' },
    false_negative: { label: 'False Negative', short: 'FN', color: '#bd1d2b',
      desc: 'Scanner emitted no alert for this category, but a real vulnerability was found manually.' }
  };
  ns.VERDICT_KEYS = ['true_positive', 'false_positive', 'true_negative', 'false_negative'];

  ns.RULES = {
    'no-https': {
      title: 'Site served over plain HTTP',
      category: 'Transport & TLS',
      severity: 'critical',
      confidence: 'high',
      cwe: 'CWE-319',
      owasp: 'A02:2021 Cryptographic Failures',
      why: 'Traffic between the browser and the site is unencrypted and can be read or altered by anyone on the network path.',
      positive: [
        'The active tab URL starts with http:// (not https://).',
        'A manual curl -I http://<host> shows a 200/3xx response over port 80 without redirecting to HTTPS.'
      ],
      falsePositive: [
        'Local development on http://localhost or 127.0.0.1 (loopback is exempt from HTTPS requirements).',
        'A deliberately internal lab host or an intentionally plain-HTTP service with no sensitive data.'
      ],
      howToCheck: [
        'Look at the address bar: is there a lock icon and https://?',
        'In DevTools > Network, reload and check the Request URL scheme and status (200 vs 301 to https://).',
        'Run: curl -I http://example.com and check whether Location redirects to https://.',
        'Submit a harmless test value in a form only on a site you own and observe it in plain text with a network capture.'
      ],
      fix: 'Enable TLS, serve everything over HTTPS, and redirect port 80 to HTTPS with a 301/308. Add HSTS once HTTPS is stable.',
      refs: ['https://owasp.org/www-community/controls/Transport_Layer_Protection_Cheat_Sheet']
    },
    'tls-weak-protocol': {
      title: 'Weak TLS protocol version negotiated',
      category: 'Transport & TLS',
      severity: 'high',
      confidence: 'high',
      cwe: 'CWE-327',
      owasp: 'A02:2021 Cryptographic Failures',
      why: 'SSLv3, TLS 1.0 and TLS 1.1 have known weaknesses and are deprecated; modern browsers and PCI DSS require TLS 1.2+.',
      positive: [
        'chrome.webRequest.getSecurityInfo reports protocol "TLS 1.0", "TLS 1.1", "SSLv3" or older for the main document.',
        'SSL Labs reports TLS 1.0/1.1 as enabled or negotiated.'
      ],
      falsePositive: [
        'An upstream proxy or corporate TLS-inspection appliance downgrades the visible connection while the origin server itself is safe.',
        'A legacy client configured in the browser, not the server, forced the older protocol.'
      ],
      howToCheck: [
        'Click the lock icon > Connection is secure > Certificate details and inspect the TLS version (or DevTools > Security > Connection).',
        'Run: openssl s_client -connect example.com:443 -tls1_1 (a successful handshake confirms TLS 1.1 is enabled).',
        'Check the site on https://www.ssllabs.com/ssltest/ and confirm which protocols the server accepts.',
        'Repeat from a second network to rule out a local inspection proxy.'
      ],
      fix: 'Disable SSLv3, TLS 1.0 and TLS 1.1 on the server; allow TLS 1.2 and TLS 1.3 with modern AEAD cipher suites.',
      refs: ['https://ssl-tools.net/tls-deprecation', 'https://www.ssllabs.com/ssltest/']
    },
    'tls-cert-invalid': {
      title: 'TLS certificate or trust error',
      category: 'Transport & TLS',
      severity: 'high',
      confidence: 'medium',
      cwe: 'CWE-295',
      owasp: 'A02:2021 Cryptographic Failures',
      why: 'An expired, self-signed, hostname-mismatched or untrusted certificate breaks identity assurance and enables impersonation.',
      positive: [
        'The browser shows a certificate warning (NET::ERR_CERT_*) for the main document.',
        'Certificate notBefore/notAfter is outside the current date, or the SAN does not include the visited hostname.'
      ],
      falsePositive: [
        'A local development certificate that is intentionally self-signed and trusted only inside your lab.',
        'System clock is wrong on the scanning machine.',
        'Corporate TLS interception presents an internal CA that this browser does not trust.'
      ],
      howToCheck: [
        'Click the lock/warning icon and read the exact error code (ERR_CERT_DATE_INVALID, ERR_CERT_COMMON_NAME_INVALID, ERR_CERT_AUTHORITY_INVALID).',
        'In DevTools > Security, view the certificate subject, SANs, issuer and validity dates.',
        'Run: openssl s_client -connect example.com:443 -servername example.com | openssl x509 -noout -dates -subject -ext subjectAltName',
        'Compare the machine clock with time.google.com and check whether another network produces the same error.'
      ],
      fix: 'Install a valid CA-issued certificate covering the exact hostname (SAN), enable auto-renewal, and fix the server certificate chain.',
      refs: ['https://owasp.org/www-community/controls/Certificate_and_Public_Key_Pinning']
    },
    'hsts-missing': {
      title: 'Missing HTTP Strict Transport Security (HSTS)',
      category: 'Transport & TLS',
      severity: 'medium',
      confidence: 'high',
      cwe: 'CWE-319',
      owasp: 'A02:2021 Cryptographic Failures',
      why: 'Without HSTS, a first visit or an active downgrade can still be sent over plain HTTP (SSL-stripping).',
      positive: [
        'The HTTPS main-document response has no Strict-Transport-Security header.',
        'The header is present only on some paths or only on www, not on the apex host.'
      ],
      falsePositive: [
        'The domain is on the browser HSTS preload list, so browsers already enforce HTTPS (verify at hstspreload.org).',
        'A purely internal HTTP-only test host where HTTPS does not exist.'
      ],
      howToCheck: [
        'In DevTools > Network, select the main document and inspect Response Headers for Strict-Transport-Security.',
        'Run: curl -sI https://example.com | grep -i strict-transport-security',
        'Check https://hstspreload.org/?domain=example.com to see whether preload already covers it.',
        'Test an http:// link to the site in a fresh profile to see if it upgrades before any request is sent.'
      ],
      fix: 'Add Strict-Transport-Security: max-age=31536000; includeSubDomains (add preload only when every subdomain is HTTPS).',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Strict-Transport-Security']
    },
    'hsts-weak': {
      title: 'Weak HSTS max-age',
      category: 'Transport & TLS',
      severity: 'low',
      confidence: 'high',
      cwe: 'CWE-319',
      owasp: 'A02:2021 Cryptographic Failures',
      why: 'A very short max-age leaves the site open to downgrade attacks as soon as the policy expires.',
      positive: ['Strict-Transport-Security is present but max-age is less than 31536000 (1 year), or max-age is 0.'],
      falsePositive: ['A staged rollout intentionally using a short max-age while verifying all subdomains support HTTPS.'],
      howToCheck: [
        'Read the max-age value in the Strict-Transport-Security response header.',
        'Confirm whether includeSubDomains is present and whether every subdomain actually serves HTTPS.',
        'Check if the domain is already HSTS preloaded, which makes the short header less impactful.'
      ],
      fix: 'Increase max-age to at least 31536000 once HTTPS is verified across all subdomains.',
      refs: ['https://hstspreload.org/']
    },
    'mixed-content-active': {
      title: 'Active mixed content (HTTP resource on HTTPS page)',
      category: 'Transport & TLS',
      severity: 'high',
      confidence: 'high',
      cwe: 'CWE-319',
      owasp: 'A02:2021 Cryptographic Failures',
      why: 'Scripts, iframes, stylesheets or XHR/fetch loaded over HTTP let an attacker on the network inject code into an HTTPS page.',
      positive: [
        'An HTTPS main page requests a script, iframe, stylesheet, fetch/XHR or websocket over http://.',
        'DevTools > Console shows "Mixed Content: The page ... was loaded over HTTPS, but requested an insecure resource".'
      ],
      falsePositive: [
        'The browser blocked the request (mixed content is auto-upgraded or blocked), so no attacker-controlled content executed - still a real configuration defect, but lower exploitability.',
        'Hard-coded http://localhost or 127.0.0.1 local development endpoint.'
      ],
      howToCheck: [
        'Open DevTools > Network, filter by "http://" while on the HTTPS page and reload.',
        'Check DevTools > Console for Mixed Content warnings and whether the resource was blocked or upgraded.',
        'Look in page source / bundle for http:// references to scripts, iframes or API endpoints.',
        'Run: curl -s https://example.com | grep -o "http://[^\" ]*"'
      ],
      fix: 'Change all resource and API URLs to https://, or use protocol-relative/absolute HTTPS URLs; enable CSP upgrade-insecure-requests.',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/Security/Mixed_content']
    },
    'mixed-content-passive': {
      title: 'Passive mixed content (HTTP images or media)',
      category: 'Transport & TLS',
      severity: 'low',
      confidence: 'high',
      cwe: 'CWE-319',
      owasp: 'A02:2021 Cryptographic Failures',
      why: 'Images, audio or video loaded over HTTP can be observed or replaced, leaking referrers or altering visual content.',
      positive: ['An HTTPS page requests img/audio/video/source or preload resources over http://.'],
      falsePositive: ['The browser auto-upgraded the request to https:// (check the actual response URL in DevTools > Network).'],
      howToCheck: [
        'In DevTools > Network, filter by http:// and look for image/media status codes and the final URL.',
        'Inspect the element src in the Elements panel to see whether the literal attribute is http://.',
        'Check whether the same asset is available over HTTPS.'
      ],
      fix: 'Serve images and media over HTTPS and add Content-Security-Policy: upgrade-insecure-requests.',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/Security/Mixed_content']
    },
    'redirect-to-http': {
      title: 'Redirect chain downgrades to HTTP',
      category: 'CORS & Redirects',
      severity: 'high',
      confidence: 'high',
      cwe: 'CWE-319',
      owasp: 'A02:2021 Cryptographic Failures',
      why: 'A redirect from HTTPS to HTTP exposes the follow-up request and any cookies or parameters sent on it.',
      positive: ['The main-frame redirect chain contains an https:// -> http:// hop.'],
      falsePositive: ['An intentional redirect to a local http://localhost service during development.'],
      howToCheck: [
        'Run: curl -sIL https://example.com and read every HTTP/ status + Location line.',
        'In DevTools > Network with Preserve log enabled, inspect the full redirect chain of the main document.',
        'Check server config and application code for hard-coded http:// redirect targets.'
      ],
      fix: 'Use HTTPS URLs in every redirect rule and canonical link; add HSTS to prevent client-side downgrades.',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/HTTP/Redirections']
    },

    'insecure-cookie': {
      title: 'Cookie set without the Secure attribute',
      category: 'Cookies & Sessions',
      severity: 'high',
      confidence: 'high',
      cwe: 'CWE-614',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'A cookie without Secure can be transmitted over plain HTTP, exposing session identifiers to network attackers.',
      positive: [
        'A Set-Cookie header or chrome.cookies entry for an HTTPS origin has secure: false.',
        'The cookie carries a session-like name (session, sid, token, auth, jwt) or is set from an HTTP response.'
      ],
      falsePositive: [
        'A non-sensitive preference/analytics cookie that intentionally works over HTTP.',
        'A cookie only ever used on localhost during development.'
      ],
      howToCheck: [
        'In DevTools > Application > Cookies, find the cookie and read the Secure column.',
        'Run: curl -sI https://example.com | grep -i set-cookie and check for "Secure".',
        'Check whether the same cookie name is also set by any http:// endpoint on the domain.',
        'Confirm the cookie is actually used for authentication before rating impact.'
      ],
      fix: 'Set Secure on every session/auth cookie and migrate the site fully to HTTPS.',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Set-Cookie']
    },
    'cookie-no-httponly': {
      title: 'Session cookie readable by JavaScript',
      category: 'Cookies & Sessions',
      severity: 'medium',
      confidence: 'medium',
      cwe: 'CWE-1004',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'Without HttpOnly, any XSS flaw or malicious third-party script can steal the session token via document.cookie.',
      positive: ['A cookie whose name suggests a session/auth token (session, sid, auth, token, jwt) lacks HttpOnly.'],
      falsePositive: [
        'A UI preference or CSRF token that the frontend deliberately needs to read.',
        'A cookie set by a third-party widget that never grants authentication.'
      ],
      howToCheck: [
        'In DevTools > Application > Cookies, check the HttpOnly column for session cookies.',
        'In the Console on a site you own, run document.cookie and see whether the session token appears.',
        'Confirm the cookie is used to authenticate requests (DevTools > Network > Request Headers > Cookie).'
      ],
      fix: 'Add HttpOnly to all authentication cookies; send CSRF tokens in headers or HttpOnly-backed double-submit patterns instead.',
      refs: ['https://owasp.org/www-community/HttpOnly']
    },
    'cookie-no-samesite': {
      title: 'Cookie missing SameSite attribute',
      category: 'Cookies & Sessions',
      severity: 'medium',
      confidence: 'medium',
      cwe: 'CWE-1275',
      owasp: 'A01:2021 Broken Access Control',
      why: 'Cookies without SameSite may be attached to cross-site requests, increasing CSRF and cross-site information leakage risk.',
      positive: ['A Set-Cookie header or chrome.cookies entry has no SameSite value (or SameSite=None without Secure).'],
      falsePositive: [
        'Browser default is Lax in modern Chrome/Edge, which mitigates most cross-site POST CSRF even when the attribute is absent.',
        'A cookie intentionally used in a third-party embedded context (requires SameSite=None; Secure).'
      ],
      howToCheck: [
        'In DevTools > Application > Cookies, read the SameSite column.',
        'Run: curl -sI https://example.com | grep -i set-cookie',
        'Test whether a cross-site form POST (on your own test account) includes the cookie in DevTools > Network.',
        'If SameSite=None is set, verify Secure is also present.'
      ],
      fix: 'Set SameSite=Lax for session cookies (Strict for high-value apps), or SameSite=None; Secure only when cross-site use is required.',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Set-Cookie#samesitesamesite-value']
    },
    'cookie-js-readable': {
      title: 'Potentially sensitive cookie exposed to document.cookie',
      category: 'Cookies & Sessions',
      severity: 'medium',
      confidence: 'low',
      cwe: 'CWE-1004',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'document.cookie can read non-HttpOnly cookies, so any XSS or injected script can exfiltrate them.',
      positive: ['A session/auth-named cookie appears in document.cookie on the page.'],
      falsePositive: [
        'The value is a non-sensitive flag, theme choice or anonymous analytics ID.',
        'The value is intentionally a public client token with short lifetime and low privilege.'
      ],
      howToCheck: [
        'In DevTools > Console, run document.cookie.split(";").map(c => c.split("=")[0]) to list names only (avoid pasting token values into logs).',
        'Cross-check each name in DevTools > Application > Cookies for HttpOnly, Secure and purpose.',
        'Determine what the cookie grants access to by inspecting authenticated requests.'
      ],
      fix: 'Mark authentication cookies HttpOnly and Secure; keep only non-sensitive client-readable state in JavaScript.',
      refs: ['https://owasp.org/www-community/attacks/xss/']
    },
    'cookie-prefix-misuse': {
      title: 'Cookie name prefix used without required attributes',
      category: 'Cookies & Sessions',
      severity: 'low',
      confidence: 'high',
      cwe: 'CWE-1275',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'Browsers reject __Host- / __Secure- cookies unless strict attributes are set, so the intended protection silently fails.',
      positive: [
        '__Secure- cookie set without Secure.',
        '__Host- cookie set without Secure, without Path=/, with a Domain attribute, or over non-HTTPS.'
      ],
      falsePositive: ['An obsolete cookie with the prefix left over from a prior deployment; confirm it is not set by any current response.'],
      howToCheck: [
        'Inspect all Set-Cookie headers for names beginning with __Host- or __Secure-.',
        'Check Secure, Path=/ and absence of Domain for __Host- cookies in DevTools > Application > Cookies.',
        'Reload and verify the browser actually stored the cookie (rejected cookies do not appear).'
      ],
      fix: 'Use __Host-<name>; Secure; HttpOnly; Path=/; SameSite=Lax (no Domain) for host-only session cookies.',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Set-Cookie#cookie_prefixes']
    },

    'csp-missing': {
      title: 'Content-Security-Policy header missing',
      category: 'Security Headers',
      severity: 'high',
      confidence: 'high',
      cwe: 'CWE-693',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'Without CSP, injected scripts, inline handlers and unauthorized third-party loads are not restricted by the browser.',
      positive: ['Neither the main response nor a <meta http-equiv="Content-Security-Policy"> defines a policy.'],
      falsePositive: [
        'CSP is enforced by a reverse proxy or edge only on other routes (check a subpage and an API response too).',
        'An offline static file opened via file:// where headers cannot be sent.'
      ],
      howToCheck: [
        'In DevTools > Network, select the main document and check for Content-Security-Policy (or Content-Security-Policy-Report-Only).',
        'Run: curl -sI https://example.com | grep -i content-security-policy',
        'View page source and search for <meta http-equiv="Content-Security-Policy">.',
        'Note that Report-Only does not block anything - only the enforcing header counts as protection.'
      ],
      fix: 'Deploy a reported strict CSP starting with default-src \'self\', object-src \'none\', base-uri \'self\', frame-ancestors \'none\', then tighten script-src with nonces/hashes.',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP', 'https://csp-evaluator.withgoogle.com/']
    },
    'csp-unsafe-inline': {
      title: 'CSP allows unsafe-inline scripts',
      category: 'Security Headers',
      severity: 'medium',
      confidence: 'high',
      cwe: 'CWE-693',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'unsafe-inline permits inline <script> and event handlers, neutralizing most of CSP against DOM or reflected XSS.',
      positive: ['script-src or default-src contains \'unsafe-inline\' and the policy has neither a nonce nor a hash for scripts.'],
      falsePositive: [
        'A nonce or hash is also present: modern browsers ignore \'unsafe-inline\' when a nonce/hash exists in script-src (strict-dynamic case).',
        'The header is Content-Security-Policy-Report-Only (monitoring only, not enforcing).'
      ],
      howToCheck: [
        'Read the full enforcing Content-Security-Policy header and look at script-src and default-src.',
        'Check for \'nonce-...\' or \'sha256-...\' entries in script-src (these override unsafe-inline in CSP2+ browsers).',
        'Paste the header into https://csp-evaluator.withgoogle.com/ to confirm the effective semantics.',
        'Check whether inline handlers actually execute on a page you own (DevTools > Console).'
      ],
      fix: 'Remove \'unsafe-inline\', use nonces/hashes with strict-dynamic, and move inline handlers into external scripts.',
      refs: ['https://csp-evaluator.withgoogle.com/']
    },
    'csp-unsafe-eval': {
      title: 'CSP allows unsafe-eval',
      category: 'Security Headers',
      severity: 'medium',
      confidence: 'high',
      cwe: 'CWE-693',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'unsafe-eval permits eval(), new Function() and string arguments to setTimeout/setInterval, widening XSS impact.',
      positive: ['script-src or default-src contains \'unsafe-eval\' in the enforcing CSP.'],
      falsePositive: [
        'Report-Only header only.',
        'A build/runtime dependency truly requires eval and there is no alternative (documented, accepted risk).'
      ],
      howToCheck: [
        'Inspect the enforcing CSP header for \'unsafe-eval\' in script-src/default-src.',
        'Search your own bundles for eval(, new Function(, or string setTimeout/setInterval calls.',
        'Test removing the token in a staging environment and check the Console for eval-related CSP violations.'
      ],
      fix: 'Remove \'unsafe-eval\', replace eval-style code with JSON.parse or precompiled templates, and avoid string timers.',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Content-Security-Policy/script-src']
    },
    'csp-wildcard': {
      title: 'CSP allows scripts from a wildcard source',
      category: 'Security Headers',
      severity: 'high',
      confidence: 'medium',
      cwe: 'CWE-693',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'script-src * or https: lets any HTTPS host supply scripts, so a compromised CDN, user subdomain or third party can inject code.',
      positive: ['script-src contains bare * or https: (without a strict-dynamic/nonce mechanism).'],
      falsePositive: [
        'A nonce/hash plus strict-dynamic makes allowlist wildcards fall back only for legacy browsers.',
        'Report-Only header only.'
      ],
      howToCheck: [
        'Read the enforcing CSP script-src directive and look for * or https:.',
        'Check whether nonces/hashes and strict-dynamic are present.',
        'Consider whether any untrusted subdomain could host content under that wildcard.'
      ],
      fix: 'Replace wildcards with an explicit allowlist of trusted origins, or use nonces/hashes with strict-dynamic.',
      refs: ['https://csp-evaluator.withgoogle.com/']
    },
    'csp-missing-directives': {
      title: 'CSP missing object-src, base-uri or frame-ancestors',
      category: 'Security Headers',
      severity: 'low',
      confidence: 'medium',
      cwe: 'CWE-693',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'Without these directives, plugins, <base> tag hijacking or framing attacks may bypass the rest of the policy.',
      positive: ['A CSP exists but omits object-src, base-uri or frame-ancestors and default-src does not cover them protectively.'],
      falsePositive: ['The directives are supplied via an older X-Frame-Options header or a proxy layer for one of the three.'],
      howToCheck: [
        'Read the full enforcing CSP and list which of object-src, base-uri, frame-ancestors appear.',
        'Check whether X-Frame-Options is present as a fallback for framing.',
        'Confirm default-src behavior: default-src is a fallback for object-src and base-uri but NOT frame-ancestors.'
      ],
      fix: 'Add object-src \'none\'; base-uri \'self\'; frame-ancestors \'none\' (or an explicit parent allowlist).',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Content-Security-Policy']
    },
    'nosniff-missing': {
      title: 'Missing X-Content-Type-Options: nosniff',
      category: 'Security Headers',
      severity: 'medium',
      confidence: 'high',
      cwe: 'CWE-693',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'Without nosniff, browsers may MIME-sniff a response as HTML or JavaScript instead of the declared content type, enabling XSS on upload/API hosts.',
      positive: ['The main-document response lacks X-Content-Type-Options: nosniff.'],
      falsePositive: ['Only non-executable static assets lack it while HTML/API responses include it (check multiple responses).'],
      howToCheck: [
        'In DevTools > Network, check Response Headers on the document and on JSON/API responses.',
        'Run: curl -sI https://example.com | grep -i x-content-type-options',
        'Check user-controlled endpoints (uploads, profile fields) for nosniff and correct Content-Type.'
      ],
      fix: 'Send X-Content-Type-Options: nosniff on all responses and set accurate Content-Type headers.',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-Content-Type-Options']
    },
    'xfo-clickjacking': {
      title: 'No clickjacking protection (X-Frame-Options / frame-ancestors)',
      category: 'Security Headers',
      severity: 'medium',
      confidence: 'high',
      cwe: 'CWE-1021',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'If the page can be framed by another origin, an attacker can overlay transparent UI to trick users into clicking sensitive controls.',
      positive: ['Neither X-Frame-Options nor CSP frame-ancestors is present on the main document.'],
      falsePositive: [
        'The page is intentionally embeddable (widget, OAuth consent, embedded dashboard) and has frame-ancestors allowing only trusted parents.',
        'Frame-ancestors is set in CSP but X-Frame-Options is absent - this is still protected; verify CSP first.'
      ],
      howToCheck: [
        'Check Response Headers for X-Frame-Options (DENY/SAMEORIGIN) and CSP frame-ancestors.',
        'In a test page you control, try <iframe src="https://example.com"> and see whether the browser refuses to render it.',
        'If framing is intentional, test that an untrusted origin is blocked.'
      ],
      fix: 'Send Content-Security-Policy: frame-ancestors \'none\' (or an allowlist) and X-Frame-Options: DENY for legacy browsers.',
      refs: ['https://owasp.org/www-community/attacks/Clickjacking']
    },
    'referrer-policy-missing': {
      title: 'Referrer-Policy not set',
      category: 'Security Headers',
      severity: 'low',
      confidence: 'high',
      cwe: 'CWE-200',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'Without an explicit policy, full URLs (possibly containing tokens or IDs in query strings) may leak to third-party sites.',
      positive: ['No Referrer-Policy response header and no <meta name="referrer"> tag.'],
      falsePositive: ['The browser default (strict-origin-when-cross-origin in modern Chrome/Edge) may already limit leakage.'],
      howToCheck: [
        'Check Response Headers for Referrer-Policy and page source for <meta name="referrer">.',
        'Follow a link to a third-party site you control and inspect the Referer header received.',
        'Check whether URLs contain sensitive query parameters that would be leaked.'
      ],
      fix: 'Set Referrer-Policy: strict-origin-when-cross-origin (or no-referrer for highly sensitive apps).',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Referrer-Policy']
    },
    'referrer-policy-unsafe': {
      title: 'Unsafe Referrer-Policy (unsafe-url / no-referrer-when-downgrade)',
      category: 'Security Headers',
      severity: 'low',
      confidence: 'high',
      cwe: 'CWE-200',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'These policies can send full URLs including path and query string to third-party destinations or HTTPS->HTTP downgrades.',
      positive: ['Referrer-Policy is unsafe-url or no-referrer-when-downgrade (or meta equivalent).'],
      falsePositive: ['A controlled internal app where full URL referral is a documented requirement.'],
      howToCheck: [
        'Read the Referrer-Policy header or meta tag.',
        'Click a third-party link and capture the Referer request header in DevTools > Network.',
        'Look for tokens, email addresses or resource IDs in the outgoing URL.'
      ],
      fix: 'Use strict-origin-when-cross-origin or no-referrer.',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Referrer-Policy']
    },
    'permissions-policy-missing': {
      title: 'Permissions-Policy header missing',
      category: 'Security Headers',
      severity: 'info',
      confidence: 'high',
      cwe: 'CWE-693',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'Without an explicit policy, embedded third-party content may request camera, microphone, geolocation or payment APIs.',
      positive: ['No Permissions-Policy (formerly Feature-Policy) header on the main document.'],
      falsePositive: ['Modern browser permission prompts still require user approval; this is defense-in-depth, not by itself an exploit.'],
      howToCheck: [
        'Check Response Headers for Permissions-Policy.',
        'In DevTools > Application > Permissions, see which features the origin can request.',
        'Confirm whether third-party iframes are given allow= permissions for sensitive APIs.'
      ],
      fix: 'Send Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=() and grant only needed features.',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Permissions-Policy']
    },
    'coop-coep-missing': {
      title: 'Cross-origin isolation headers not set (COOP/COEP)',
      category: 'Security Headers',
      severity: 'info',
      confidence: 'medium',
      cwe: 'CWE-693',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'COOP/COEP reduce cross-origin window leakage and enable cross-origin isolation; absence increases Spectre-class exposure.',
      positive: ['Neither Cross-Origin-Opener-Policy nor Cross-Origin-Embedder-Policy is set on the main document.'],
      falsePositive: [
        'Many legitimate sites cannot enable COEP without breaking third-party embeds; this is informational hardening.',
        'COOP is set to same-origin but COEP is intentionally omitted for compatibility.'
      ],
      howToCheck: [
        'Check Response Headers for Cross-Origin-Opener-Policy and Cross-Origin-Embedder-Policy.',
        'In DevTools > Console, run crossOriginIsolated to see whether isolation is active.',
        'Check that embedded third-party resources would survive COEP require-corp before enabling.'
      ],
      fix: 'Set Cross-Origin-Opener-Policy: same-origin where popups do not need window.opener, and adopt COEP after auditing embeds.',
      refs: ['https://web.dev/articles/coop-coep']
    },
    'server-version-disclosure': {
      title: 'Server or framework version disclosed',
      category: 'Disclosure & Supply Chain',
      severity: 'low',
      confidence: 'medium',
      cwe: 'CWE-200',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'Exact server/framework versions let attackers match public CVEs to known unpatched builds quickly.',
      positive: ['Headers such as Server, X-Powered-By, X-AspNet-Version or X-AspNetMvc-Version expose a specific version string.'],
      falsePositive: [
        'A generic value like "cloudflare" or "nginx" without a version number has minimal fingerprinting value.',
        'The version disclosed is current and patched; disclosure alone is not a vulnerability.'
      ],
      howToCheck: [
        'Run: curl -sI https://example.com and inspect Server, X-Powered-By and X-AspNet-Version.',
        'Compare the announced version with https://nvd.nist.gov for known unpatched CVEs.',
        'Verify whether the banner is misleading (a WAF rewriting headers).'
      ],
      fix: 'Remove or genericize version banners (e.g. server_tokens off in nginx) and keep the underlying software patched.',
      refs: ['https://owasp.org/www-community/Controls/Minimize_Fingerprint']
    },
    'cache-sensitive-page': {
      title: 'Sensitive page may be cacheable',
      category: 'Security Headers',
      severity: 'medium',
      confidence: 'low',
      cwe: 'CWE-524',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'A login, account or payment page without no-store can be retained by shared caches or a later user of the same browser profile.',
      positive: ['A page containing a password input, payment field or account content lacks Cache-Control: no-store and Pragma: no-cache.'],
      falsePositive: [
        'A purely public login form with no authenticated data and CDN edge caching configured separately.',
        'Cache-Control is sent via a meta tag or on API responses rather than the HTML document.'
      ],
      howToCheck: [
        'Check Response Headers on the login/account page for Cache-Control: no-store, no-cache, must-revalidate and Pragma: no-cache.',
        'Run: curl -sI https://example.com/login | grep -iE "cache-control|pragma|expires"',
        'Log out on a shared test browser, press Back, and confirm no authenticated content is displayed.',
        'Check CDN/proxy cache rules as well as application headers.'
      ],
      fix: 'Send Cache-Control: no-store, no-cache, must-revalidate and Pragma: no-cache on all authenticated and login responses.',
      refs: ['https://owasp.org/www-community/controls/Caching_and_Session_Management']
    },

    'cors-wildcard-credentials': {
      title: 'CORS allows wildcard origin with credentials',
      category: 'CORS & Redirects',
      severity: 'high',
      confidence: 'high',
      cwe: 'CWE-942',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'Access-Control-Allow-Origin: * combined with Access-Control-Allow-Credentials: true indicates a misconfigured policy (browsers block that exact pair, but the server intent is unsafe and often paired with origin reflection).',
      positive: ['A response contains ACAO: * and ACAC: true on a same-site or API endpoint.'],
      falsePositive: ['A purposely public endpoint where ACAC is not actually true on the same response (verify both headers are on the same response).'],
      howToCheck: [
        'In DevTools > Network, inspect the OPTIONS preflight and the actual response for Access-Control-Allow-Origin and Access-Control-Allow-Credentials.',
        'Run: curl -si -H "Origin: https://evil.example" https://example.com/api | grep -i access-control',
        'Confirm both headers belong to the same HTTP response, not different endpoints.',
        'Check whether a session cookie is attached to the request (indicates credentialed risk).'
      ],
      fix: 'Never combine wildcard ACAO with credentialed responses; validate Origin against an exact allowlist and vary the response.',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS']
    },
    'cors-origin-reflection': {
      title: 'CORS reflects arbitrary Origin with credentials',
      category: 'CORS & Redirects',
      severity: 'high',
      confidence: 'low',
      cwe: 'CWE-942',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'If the server echoes any Origin and allows credentials, any website a victim visits can read authenticated API responses.',
      positive: [
        'ACAO equals the request Origin AND ACAC: true, and the Origin is not on a known trusted allowlist.',
        'Curling with a arbitrary Origin returns that exact value back in ACAO with ACAC: true.'
      ],
      falsePositive: [
        'The Origin is a legitimate first-party or partner domain on an explicit allowlist.',
        'Vary: Origin is present and the server only echoes allowlisted origins (test with a second arbitrary Origin).'
      ],
      howToCheck: [
        'Note the observed Origin and ACAO from the captured response.',
        'On a site you own, run: curl -si -H "Origin: https://untrusted-check.example" https://example.com/api/me | grep -iE "access-control|vary"',
        'Repeat with a second unrelated Origin; if both are echoed with ACAC: true and cookies are accepted, it is a confirmed issue.',
        'Check whether the endpoint returns sensitive data when cookies are included: curl -si -b cookies.txt -H "Origin: https://untrusted-check.example" ...'
      ],
      fix: 'Maintain an exact Origin allowlist (scheme + host + port), reject unlisted origins, send Vary: Origin, and avoid ACAC: true for public APIs.',
      refs: ['https://portswigger.net/web-security/cors']
    },
    'open-redirect-indicator': {
      title: 'Possible open redirect parameter',
      category: 'CORS & Redirects',
      severity: 'medium',
      confidence: 'low',
      cwe: 'CWE-601',
      owasp: 'A01:2021 Broken Access Control',
      why: 'A redirect parameter whose value controls the Location header can be abused for phishing, OAuth token leakage or SSRF-adjacent bypasses.',
      positive: [
        'A URL parameter such as url/next/redirect/return/to/continue holds an external URL and a 30x Location points to that external host.',
        'Changing the parameter on your own test instance to https://example.org redirects the browser to example.org.'
      ],
      falsePositive: [
        'The application validates the target against an internal allowlist and the observed value is on that list.',
        'The parameter is a safe relative path or is never used in a Location response.'
      ],
      howToCheck: [
        'Inspect the URL query for redirect-like parameter names and note the decoded value (do not run unknown payloads against third-party sites).',
        'Run: curl -sI "https://example.com/login?next=https://example.org" on a site you own and read Location.',
        'Test relative paths, protocol-relative //example.org and encoded values to see whether validation can be bypassed.',
        'Check whether OAuth redirect_uri validation is tied to the same parameter.'
      ],
      fix: 'Allowlist relative paths or exact registered hosts; never pass unvalidated user input into Location.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html']
    },

    'inline-event-handlers': {
      title: 'Inline HTML event handlers present',
      category: 'DOM & Client Code',
      severity: 'medium',
      confidence: 'medium',
      cwe: 'CWE-79',
      owasp: 'A03:2021 Injection',
      why: 'onclick/onerror/onload attributes execute JavaScript in the page origin and are a common XSS sink when values are dynamically built.',
      positive: ['Elements contain inline on* handlers, especially ones interpolating request data or user content.'],
      falsePositive: [
        'Static, hard-coded handlers in first-party code with no untrusted input.',
        'A CSP with nonces/hashes or strict-dynamic blocks these handlers from executing.'
      ],
      howToCheck: [
        'In DevTools > Elements, search for "onclick=", "onerror=", "onload=" etc.',
        'Check whether any attribute value contains data from the URL, form input, API response or database.',
        'Check the enforcing CSP: without \'unsafe-inline\', inline handlers are blocked.',
        'On a site you own, enter a benign marker string (e.g. TEST123) into a user field and see if it lands inside an on* attribute.'
      ],
      fix: 'Use addEventListener in external scripts, escape/encode all dynamic attributes, and enforce a nonce-based CSP.',
      refs: ['https://owasp.org/www-community/attacks/xss/']
    },
    'javascript-url': {
      title: 'javascript: URL in link or resource attribute',
      category: 'DOM & Client Code',
      severity: 'medium',
      confidence: 'medium',
      cwe: 'CWE-79',
      owasp: 'A03:2021 Injection',
      why: 'javascript: href/src values execute code on click and become dangerous if any part comes from user-controllable data.',
      positive: ['An href, src, action or formaction attribute starts with javascript: (allowing whitespace/entity obfuscation).'],
      falsePositive: ['Static hard-coded javascript:void(0) placeholders with no dynamic input (UX defect, not exploitable by itself).'],
      howToCheck: [
        'In DevTools > Elements, search for "javascript:" in the DOM.',
        'Find where the value is generated (template, server render, client JS) and check whether user input is concatenated.',
        'Hover the link and read the status-bar target; inspect the rendered attribute in Elements.',
        'Check whether the enforcing CSP blocks javascript: navigation.'
      ],
      fix: 'Replace javascript: URLs with real URLs or event listeners, and validate all URL attributes against http(s)/relative schemes.',
      refs: ['https://owasp.org/www-community/attacks/xss/']
    },
    'dom-sinks': {
      title: 'Dangerous DOM sinks in first-party scripts',
      category: 'DOM & Client Code',
      severity: 'medium',
      confidence: 'low',
      cwe: 'CWE-79',
      owasp: 'A03:2021 Injection',
      why: 'innerHTML, document.write, eval or new Function fed by URL/request data can cause DOM-based XSS.',
      positive: ['First-party inline or same-origin script contains dangerous sinks AND a URL parameter or hash value reaches that code path.'],
      falsePositive: [
        'The sink only receives hard-coded strings or properly encoded/sanitized values (e.g. DOMPurify.sanitize).',
        'The script is a third-party library doing safe internal templating; sink presence alone is not proof of a bug.'
      ],
      howToCheck: [
        'Open DevTools > Sources, search for innerHTML, outerHTML, document.write, eval(, new Function, insertAdjacentHTML.',
        'Trace backwards from each sink (Call Stack / breakpoint) to see whether location.search, location.hash or API data can reach it.',
        'On a site you own, place a harmless marker in the URL query or hash and step through the code in the debugger.',
        'Confirm whether sanitization (DOMPurify) or contextual encoding is applied before the sink.'
      ],
      fix: 'Use textContent, createElement and safe DOM APIs; sanitize HTML with a maintained sanitizer; enforce a strict CSP.',
      refs: ['https://domgo.at/', 'https://owasp.org/www-project-web-security-testing-guide/']
    },
    'reflected-parameter': {
      title: 'URL parameter reflected into page content',
      category: 'DOM & Client Code',
      severity: 'medium',
      confidence: 'low',
      cwe: 'CWE-79',
      owasp: 'A03:2021 Injection',
      why: 'If a query parameter is inserted into HTML without encoding, an attacker can craft a link that executes script in the victim session.',
      positive: ['A query parameter value appears verbatim in the rendered DOM or inline script on a site you own, and modifying it changes executable markup/attributes.'],
      falsePositive: [
        'The value is JSON/HTML-encoded or displayed via textContent (safe reflection).',
        'The parameter is a benign key that only selects a static template from a fixed set.',
        'The same value occurs by coincidence (short or common strings).'
      ],
      howToCheck: [
        'Find the reflected parameter name in the URL and note where the value appears in DevTools > Elements.',
        'On a site you own, change the value to a unique harmless marker like CYBERSERTEX-MARKER-742 and reload; check whether the marker appears as text or inside markup/attributes.',
        'Test whether <, >, " and \' are encoded in the response (View Source and DevTools > Network > Response).',
        'If encoding is absent, test with a CSP-aware benign proof (e.g. an inert tag) only in your own authorized environment.'
      ],
      fix: 'Apply context-aware output encoding on the server and on the client; never concatenate raw request parameters into HTML or JS.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html']
    },
    'hash-reflection': {
      title: 'URL fragment (hash) reflected into DOM',
      category: 'DOM & Client Code',
      severity: 'medium',
      confidence: 'low',
      cwe: 'CWE-79',
      owasp: 'A03:2021 Injection',
      why: 'Fragments are never sent to the server, so only client JavaScript can reflect them - a classic DOM XSS source.',
      positive: ['The value after # appears verbatim in an element attribute, HTML sink or inline script on a site you own.'],
      falsePositive: ['The hash is used only as a route/key against an allowlist, or passed to textContent / safe attribute setters.'],
      howToCheck: [
        'Check whether the fragment value appears in DevTools > Elements or in inline/script code.',
        'On a site you own, load the page with #CYBERSERTEX-MARKER-742 and search the DOM for that marker.',
        'In DevTools > Sources, search for location.hash, location.href.split("#") and decodeURIComponent usage.',
        'Set a DOM mutation breakpoint on the element where the marker appears to find the exact sink.'
      ],
      fix: 'Validate fragments against an allowlist, use textContent instead of innerHTML, and enforce a strict CSP.',
      refs: ['https://owasp.org/www-community/attacks/DOM_Based_XSS']
    },
    'missing-csrf-token': {
      title: 'State-changing POST form without CSRF token',
      category: 'DOM & Client Code',
      severity: 'medium',
      confidence: 'low',
      cwe: 'CWE-352',
      owasp: 'A01:2021 Broken Access Control',
      why: 'A POST form without an unpredictable anti-CSRF token or same-site protection may allow a third-party page to submit actions as the logged-in user.',
      positive: [
        'A POST form on an authenticated origin lacks a CSRF token field/header, and SameSite=None cookies or no SameSite are used.',
        'A crafted cross-site form submission (on your own test account) succeeds and changes state.'
      ],
      falsePositive: [
        'SameSite=Lax/Strict session cookies already block cross-site POST cookie attachment.',
        'The endpoint checks Origin/Referer headers or requires a custom header that triggers CORS preflight.',
        'The form is an unauthenticated search/contact form with no state change.'
      ],
      howToCheck: [
        'In DevTools > Elements, inspect the form method, action and hidden inputs for csrf/_token/authenticity_token.',
        'In DevTools > Network, submit the form and check for a CSRF token or custom anti-CSRF header.',
        'Check the session cookie SameSite value.',
        'On your own test account, build a simple cross-origin HTML form to the same action and see whether the server rejects it.'
      ],
      fix: 'Use synchronized CSRF tokens or double-submit with SameSite=Lax cookies, and verify Origin/Referer on all state-changing requests.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html']
    },
    'login-over-http': {
      title: 'Login or password form on insecure origin',
      category: 'Transport & TLS',
      severity: 'critical',
      confidence: 'high',
      cwe: 'CWE-319',
      owasp: 'A02:2021 Cryptographic Failures',
      why: 'Credentials typed into a form on an HTTP page (or posted to an HTTP action) travel in clear text.',
      positive: ['A password input exists on an http:// page, or the form action points to http://.'],
      falsePositive: ['A local development test page on http://localhost or 127.0.0.1.'],
      howToCheck: [
        'Check the page scheme and the form action attribute in DevTools > Elements.',
        'Submit a dummy password on a site you own and inspect the request URL and payload in DevTools > Network.',
        'Check that the form action is not overridden by JavaScript to an http:// endpoint.'
      ],
      fix: 'Serve the login page over HTTPS, post only to HTTPS, enable HSTS, and never log or cache credentials.',
      refs: ['https://owasp.org/www-community/controls/Transport_Layer_Protection_Cheat_Sheet']
    },
    'login-third-party': {
      title: 'Login form submits credentials to a third-party origin',
      category: 'DOM & Client Code',
      severity: 'medium',
      confidence: 'low',
      cwe: 'CWE-522',
      owasp: 'A07:2021 Identification and Authentication Failures',
      why: 'A password form posting to an unexpected external host can be a phishing page, a misconfigured auth proxy or an unwanted third-party credential relay.',
      positive: ['The form action host differs from the page host and is not a recognized identity provider used by this site.'],
      falsePositive: [
        'A legitimate SSO/OAuth identity provider (Okta, Auth0, Microsoft Entra ID, Google, Cognito) deliberately handles authentication.',
        'A separate API subdomain owned by the same organization.'
      ],
      howToCheck: [
        'In DevTools > Elements, read the form action and target.',
        'Verify the destination domain belongs to the organization or a trusted IdP (check DNS/WHOIS and the site\'s SSO docs).',
        'In DevTools > Network, submit dummy credentials on a site you own and inspect the actual request destination.',
        'Check whether the destination is HTTPS and has a valid certificate for that host.'
      ],
      fix: 'Use documented IdP/API domains only, validate the destination in code review, and consider CSP form-action to restrict targets.',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Content-Security-Policy/form-action']
    },
    'blank-target-noopener': {
      title: 'target="_blank" without noopener/noreferrer',
      category: 'DOM & Client Code',
      severity: 'low',
      confidence: 'high',
      cwe: 'CWE-1021',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'In older browsers a new tab can access window.opener and redirect the originating page (reverse tabnabbing); modern Chrome/Edge imply noopener for target="_blank".',
      positive: ['An external link uses target="_blank" without rel containing noopener or noreferrer.'],
      falsePositive: [
        'Modern Chrome, Edge and Firefox already imply noopener for target="_blank", so exploitation on current browsers is blocked.',
        'The link points to a trusted first-party origin.'
      ],
      howToCheck: [
        'In DevTools > Elements, search for target="_blank" and check the rel attribute.',
        'Confirm the link goes to an untrusted external origin.',
        'Note browser version: modern browsers imply noopener; older browsers do not.'
      ],
      fix: 'Add rel="noopener noreferrer" to every target="_blank" link.',
      refs: ['https://owasp.org/www-community/attacks/Reverse_Tabnabbing']
    },
    'secret-in-source': {
      title: 'Possible secret or credential in page source / JS',
      category: 'Disclosure & Supply Chain',
      severity: 'high',
      confidence: 'low',
      cwe: 'CWE-798',
      owasp: 'A07:2021 Identification and Authentication Failures',
      why: 'Hard-coded API keys, private keys, JWTs or database credentials shipped to the browser are readable by anyone and must be rotated.',
      positive: [
        'A high-entropy credential pattern (AWS key, private key, JWT, generic secret assignment) is found in HTML or same-origin JS AND is a real, active credential.',
        'The credential grants access to a protected resource when tested in an authorized environment.'
      ],
      falsePositive: [
        'Public keys, client-side publishable keys (e.g. Stripe pk_), demo/sample values, placeholders or test fixtures.',
        'A minified hash, base64 image or random string that merely matches a generic secret regex.',
        'A deliberately public token with read-only, domain-restricted scope.'
      ],
      howToCheck: [
        'View page source / DevTools > Sources and locate the exact match (never paste live secrets into shared tickets or chats).',
        'Identify the prefix and scope: pk_/pub_ are usually publishable; sk_/AKIA/-----BEGIN PRIVATE KEY----- are sensitive.',
        'For your own project, check the secret store and CI history to see whether it is active and what it permits.',
        'Rotate/revoke any confirmed secret and move it to a server-side proxy; scrubbing the bundle alone is not enough.'
      ],
      fix: 'Remove secrets from frontend code, rotate every exposed credential immediately, and serve privileged calls through an authenticated backend.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html']
    },
    'comment-info-disclosure': {
      title: 'Sensitive details in HTML comments',
      category: 'Disclosure & Supply Chain',
      severity: 'low',
      confidence: 'low',
      cwe: 'CWE-615',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'Comments left in production HTML can leak credentials, internal hostnames, TODO notes or unreleased endpoints.',
      positive: ['A production HTML comment contains a password/token assignment, internal IP/hostname, debug endpoint or stack trace.'],
      falsePositive: [
        'Benign build markers, copyright notices, license headers or framework placeholders.',
        'A staging site where debug comments are expected.'
      ],
      howToCheck: [
        'In View Source (Ctrl+U), search for "<!--" and inspect comments containing tokens, passwords, internal paths or IPs.',
        'Check whether the same comments are present in production, not just a staging deployment.',
        'Search minified bundles for sourceMappingURL and debug flags as well.'
      ],
      fix: 'Strip comments and source maps from production builds; remove internal paths or credentials from templates.',
      refs: ['https://owasp.org/www-community/controls/Information_Leakage']
    },
    'outdated-library': {
      title: 'Outdated JavaScript library with known CVE',
      category: 'Disclosure & Supply Chain',
      severity: 'high',
      confidence: 'medium',
      cwe: 'CWE-1104',
      owasp: 'A06:2021 Vulnerable and Outdated Components',
      why: 'A detected library version falls in a range covered by a public security advisory; attackers can apply known exploits directly.',
      positive: [
        'The detected version is confirmed in the page (DevTools > Sources banner, global version API, or script src) and is below the patched version in the advisory.',
        'A dependency scan (npm audit / yarn audit / Snyk / OSV) on the project confirms the vulnerable version.'
      ],
      falsePositive: [
        'Version heuristic misread a minified file or a patched fork; verify the exact build.',
        'The vulnerable code path/feature is not used by the application (still should be upgraded).',
        'A backported security patch is present in a custom build.'
      ],
      howToCheck: [
        'Open DevTools > Console and check the library version global (for example jQuery.fn.jquery, angular.version.full, React.version).',
        'In DevTools > Network, inspect the script URL for a version number and verify the file contents banner.',
        'Look up the listed CVE/advisory on https://nvd.nist.gov or https://osv.dev and compare affected vs patched versions.',
        'Run npm audit / yarn audit or https://retirejs.github.io/retire.js/ against the project source for confirmation.'
      ],
      fix: 'Upgrade to the patched version or latest maintained release, then re-run the scan and dependency audit.',
      refs: ['https://osv.dev/', 'https://nvd.nist.gov/']
    },
    'third-party-scripts': {
      title: 'Large third-party script surface',
      category: 'Disclosure & Supply Chain',
      severity: 'info',
      confidence: 'high',
      cwe: 'CWE-1104',
      owasp: 'A06:2021 Vulnerable and Outdated Components',
      why: 'Each external script origin is code running with full access to the page; a compromise of any one of them becomes a site compromise.',
      positive: ['Many distinct third-party script origins are loaded on the page, especially from unknown or ad/tracking domains.'],
      falsePositive: [
        'Well-known, pinned and integrity-checked CDN or analytics scripts under an approved vendor list.',
        'A development environment loading extra tooling.'
      ],
      howToCheck: [
        'In DevTools > Network, filter by JS and group by domain to list third-party script hosts.',
        'Check whether each script has a Subresource Integrity (integrity=...) attribute and crossorigin.',
        'Review vendor security practices and CSP script-src allowlist entries.',
        'Remove unused tags and scripts; monitor for unexpected new domains.'
      ],
      fix: 'Minimize third-party scripts, pin versions with SRI, restrict script-src in CSP, and review vendors regularly.',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/Security/Subresource_Integrity']
    },
    'iframe-no-sandbox': {
      title: 'Cross-origin iframe without sandbox attribute',
      category: 'DOM & Client Code',
      severity: 'low',
      confidence: 'medium',
      cwe: 'CWE-1021',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'An unsandboxed third-party frame can navigate top, open popups or run plugins depending on its permissions; sandboxing limits blast radius.',
      positive: ['A cross-origin iframe has no sandbox attribute or an overly permissive sandbox such as allow-same-origin allow-scripts.'],
      falsePositive: [
        'A trusted payment or SSO provider iframe that requires specific permissions and is validated against an allowlist.',
        'Sandbox attributes supplied dynamically by the embedded provider script.'
      ],
      howToCheck: [
        'In DevTools > Elements, inspect each iframe src and sandbox attribute.',
        'Confirm whether the frame origin is trusted and necessary.',
        'Check whether deny permissions (top-navigation, popups, forms) break the widget if sandbox is tightened.'
      ],
      fix: 'Add the most restrictive sandbox that still works (e.g. sandbox="allow-scripts allow-forms"), never combine allow-same-origin with allow-scripts for untrusted frames.',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/HTML/Element/iframe#sandbox']
    },
    'service-worker-active': {
      title: 'Active service worker controls the page',
      category: 'Disclosure & Supply Chain',
      severity: 'info',
      confidence: 'high',
      cwe: 'CWE-693',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'A service worker can intercept fetches and cache responses; its script and scope should be audited and integrity-protected.',
      positive: ['navigator.serviceWorker.controller is present and the worker script URL is on an unexpected origin or unversioned path.'],
      falsePositive: ['A normal first-party PWA/offline worker with a pinned version and clean update process.'],
      howToCheck: [
        'In DevTools > Application > Service Workers, inspect the script URL, scope and status.',
        'In DevTools > Application > Cache Storage, check what is cached and whether sensitive responses are stored.',
        'Verify the worker script is served over HTTPS with a strict Content-Type and no cacheable sensitive data.'
      ],
      fix: 'Keep worker scope minimal, version the script, avoid caching authenticated responses, and review updates carefully.',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API']
    }
  };

  /* ---------- Deep XSS & SQL injection rules ---------- */
  Object.assign(ns.RULES, {
    'xss-dom-taint': {
      title: 'DOM XSS: user-controlled source reaches dangerous sink',
      category: 'DOM & Client Code',
      severity: 'high',
      confidence: 'medium',
      cwe: 'CWE-79',
      owasp: 'A03:2021 Injection',
      why: 'First-party JavaScript appears to pass a URL, form, referrer or message value into innerHTML, document.write, eval or a similar sink without a sanitizer in the immediate path. This is a DOM-based XSS candidate.',
      positive: [
        'DevTools debugger confirms a URL/form/postMessage value reaches the sink unencoded and un-sanitized.',
        'On a site you own, a harmless inert marker (e.g. CYB-MARKER-742, no executable characters) in the URL appears inside HTML markup, an event handler or evaluated code.'
      ],
      falsePositive: [
        'The value is encoded (encodeURIComponent, textContent, createTextNode) or sanitized (DOMPurify.sanitize) before the sink.',
        'The variable near the sink is unrelated to the URL/form source (static regex can only see a 420-character window).',
        'The sink receives only hard-coded strings or a strict allowlist value.'
      ],
      howToCheck: [
        'Open DevTools > Sources and search the reported file for the sink name.',
        'Set a breakpoint on the sink and reload with a unique benign marker in the URL query or hash (on your own site).',
        'Inspect the Call Stack and the sink argument in the Scope pane: is it the raw source value or an encoded/sanitized copy?',
        'Check whether an enforcing CSP with nonces/hashes or Trusted Types would block script execution even if the sink is reachable.',
        'If confirmed, reproduce with a safe, non-destructive proof only in your authorized test environment.'
      ],
      fix: 'Use textContent/createTextNode for text, DOMPurify.sanitize for required HTML, URL scheme allowlists for href/src, and deploy a nonce-based CSP with require-trusted-types-for.',
      refs: ['https://owasp.org/www-community/attacks/DOM_Based_XSS', 'https://domgo.at/']
    },
    'xss-reflected-context': {
      title: 'Reflected input lands in an executable DOM context',
      category: 'DOM & Client Code',
      severity: 'high',
      confidence: 'low',
      cwe: 'CWE-79',
      owasp: 'A03:2021 Injection',
      why: 'A URL query or fragment value is copied into an inline script, event-handler attribute, URL attribute, style attribute or raw HTML - contexts where lack of encoding can allow script execution.',
      positive: [
        'Changing the parameter on a site you own changes markup or JavaScript in that context, and characters such as <, >, " or \' are not encoded appropriately for the context.',
        'The reflected value appears inside <script>, an on* attribute, javascript: href, srcdoc or an HTML tag boundary.'
      ],
      falsePositive: [
        'The value is contextually encoded (HTML entity encoding in attributes/text, JS string escaping inside scripts, strict URL scheme validation).',
        'The parameter is compared against a fixed allowlist and only used to choose a static template.',
        'A browser or framework sanitizer strips markup before insertion.'
      ],
      howToCheck: [
        'Locate the reflected value in DevTools > Elements and note the exact context (text, attribute, URL, inline script).',
        'In View Source and DevTools > Network > Response, check whether <, >, ", \' and & are encoded for that specific context.',
        'On your own site, load a benign unique marker and step through the client code that writes it into the DOM.',
        'Remember that HTML entity encoding alone is NOT sufficient inside an inline <script> or javascript: URL.'
      ],
      fix: 'Apply context-aware output encoding (HTML, attribute, JS, URL), avoid reflection into inline scripts/event handlers, and enforce a strict CSP.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html']
    },
    'xss-weak-sanitizer': {
      title: 'Home-grown regex-only HTML sanitizer detected',
      category: 'DOM & Client Code',
      severity: 'high',
      confidence: 'medium',
      cwe: 'CWE-79',
      owasp: 'A03:2021 Injection',
      why: 'Custom sanitizers built with a few string.replace() rules are routinely bypassed by mXSS, attribute obfuscation and encoding tricks.',
      positive: ['First-party script defines a sanitize function that only strips <script> or a short tag list with regex replace and then assigns to innerHTML.'],
      falsePositive: ['The function is a legacy/unused helper never called on untrusted content.', 'A maintained sanitizer library (DOMPurify) is actually used on the value.'],
      howToCheck: [
        'In DevTools > Sources, inspect the sanitize function and list exactly which tags, attributes and URL schemes it blocks.',
        'Check every call site to see whether untrusted HTML passes through it before reaching innerHTML.',
        'Compare against OWASP XSS Filter Evasion Cheat Sheet patterns (onerror, SVG/MathML, entity encoding, javascript: with whitespace).',
        'On your own site, replace the function with DOMPurify and verify existing functionality.'
      ],
      fix: 'Replace custom regex sanitizers with a maintained HTML sanitizer (DOMPurify) configured with an explicit allowlist, plus a strict CSP.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/XSS_Filter_Evasion_Cheat_Sheet.html', 'https://github.com/cure53/DOMPurify']
    },
    'sqli-error-signature': {
      title: 'Database error message exposed to the browser',
      category: 'Disclosure & Supply Chain',
      severity: 'critical',
      confidence: 'high',
      cwe: 'CWE-89',
      owasp: 'A03:2021 Injection',
      why: 'Verbose SQL errors in rendered pages reveal the database engine, query structure and sometimes table/column names - a strong indicator that malformed input reached a SQL query and a high-value target for SQL injection.',
      positive: [
        'The page or an authorized safe probe renders a recognizable DB error (MySQL syntax error, ORA-xxxxx, PostgreSQL syntax error, Unclosed quotation mark, PDOException, SQLite error).',
        'The error changes predictably when a harmless single quote is added to a parameter on your own test instance.'
      ],
      falsePositive: [
        'A deliberately displayed educational/demo error on a training lab.',
        'A client-side JS library or log viewer that contains example error strings as static text.',
        'A cached third-party widget error unrelated to your application database.'
      ],
      howToCheck: [
        'Find the exact error text in View Source or DevTools > Elements and identify which request/provider produced it.',
        'In DevTools > Network, check the API/HTML response that contains the error and note the request URL and parameters.',
        'On a site you own, test a single harmless quote in one parameter with credentials omitted and see whether the DB error returns (no UNION or data-extraction payloads).',
        'Confirm whether the backend uses parameterized queries/prepared statements or string concatenation.'
      ],
      fix: 'Use parameterized queries/prepared statements everywhere, validate input types, disable detailed DB error output in production, and log errors server-side with generic user-facing messages.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html']
    },
    'sqli-sql-shaped-parameter': {
      title: 'SQL-like or database-identifier parameters accepted in URLs/forms',
      category: 'CORS & Redirects',
      severity: 'medium',
      confidence: 'low',
      cwe: 'CWE-89',
      owasp: 'A03:2021 Injection',
      why: 'Parameters named like table/column/sort/query identifiers or containing SQL syntax suggest that user input may be interpolated into a database query rather than mapped to a safe allowlist.',
      positive: [
        'A parameter such as sort, order, column, where, filter or query changes the returned data in a way that reflects raw SQL identifiers.',
        'A parameter value contains SQL keywords/operators (SELECT, UNION, --, /*) and the server processes it instead of rejecting it.'
      ],
      falsePositive: [
        'A search box where users are expected to type free text (the app uses parameterized search).',
        'SQL-like strings in client-side docs, code samples, or a WAF/security-training page.',
        'Parameter names like id/page/limit handled with strict integer parsing and prepared statements.'
      ],
      howToCheck: [
        'In DevTools > Network, identify which parameters are sent to API endpoints and whether values are numeric or free-form.',
        'Check the backend code for string concatenation into ORDER BY, WHERE, LIMIT or column names (these cannot always be parameterized and require allowlists).',
        'On your own test instance, try a harmless value in a numeric parameter (e.g. a non-numeric string) and observe whether a validation error or DB error appears.',
        'Verify with static code review that prepared statements or identifier allowlists are used.'
      ],
      fix: 'Parameterize all values, allowlist column/table/direction identifiers, enforce strict integer/type validation, and never interpolate raw request parameters into SQL.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html']
    },
    'sqli-client-query-build': {
      title: 'Client code constructs SQL-shaped queries from request data',
      category: 'DOM & Client Code',
      severity: 'high',
      confidence: 'low',
      cwe: 'CWE-89',
      owasp: 'A03:2021 Injection',
      why: 'First-party JavaScript appears to concatenate SQL clauses or send a raw SQL/query expression to a backend endpoint, which shifts injection trust onto the client.',
      positive: ['Backend accepts a client-supplied SQL/WHERE/ORDER BY expression or query string and executes it without an allowlist.'],
      falsePositive: [
        'A benign client-side filter DSL or search syntax that the server parses into safe parameterized queries.',
        'SQL strings used only for local WebSQL/IndexedDB with no external input, or inside documentation strings.',
        'A static query constant that merely contains a "+" for readable line wrapping.'
      ],
      howToCheck: [
        'In DevTools > Sources, locate the reported snippet and follow the request to its API endpoint.',
        'In DevTools > Network, inspect the request payload (on your own account) to see whether raw SQL syntax is transmitted.',
        'Review the server handler: does it allowlist fields/operators and parameterize values, or execute the received expression?',
        'Check for client-side frameworks/ORMs that generate safe parameterized queries despite looking like string concatenation.'
      ],
      fix: 'Move query construction to the server, accept only structured filter fields/directions from an allowlist, and use prepared statements.',
      refs: ['https://owasp.org/www-community/attacks/SQL_Injection']
    },
    'sqli-safe-probe-error': {
      title: 'Safe probe triggered a database error',
      category: 'Disclosure & Supply Chain',
      severity: 'critical',
      confidence: 'high',
      cwe: 'CWE-89',
      owasp: 'A03:2021 Injection',
      why: 'An authorized, credential-free request with a single inert quote added to one parameter produced a database error signature. That indicates the parameter value reached a SQL query in an unsafe way.',
      positive: [
        'The baseline request renders normally, while the single-quote probe returns a recognized DB syntax error for the same endpoint.',
        'Server logs or source review confirm string concatenation into SQL on that parameter.'
      ],
      falsePositive: [
        'The application deliberately echoes arbitrary input for debugging on a training/lab host.',
        'A WAF or CDN generated an error page containing example DB strings rather than the application database.'
      ],
      howToCheck: [
        'Compare the baseline and probe responses in DevTools > Network (same URL, only one inert quote added).',
        'Verify the error engine/message against the rule evidence and confirm it comes from your own application stack.',
        'Review the server code path for that parameter and confirm whether prepared statements are used.',
        'Do not escalate to data-extraction payloads outside an authorized penetration test.'
      ],
      fix: 'Parameterize the query, validate the parameter type, turn off verbose DB errors in production, and add regression tests for quote characters.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html']
    },
    'xss-safe-probe-reflection': {
      title: 'Safe probe marker reflected unencoded in a risky context',
      category: 'DOM & Client Code',
      severity: 'high',
      confidence: 'medium',
      cwe: 'CWE-79',
      owasp: 'A03:2021 Injection',
      why: 'An authorized, credential-free inert marker (no executable script or SQL payload) was returned verbatim inside an inline script, event-handler/URL attribute or raw markup, indicating missing context-aware encoding.',
      positive: [
        'The baseline and probe responses differ only by the inert marker, and the marker appears unencoded in a dangerous context.',
        'Manual inspection confirms that ordinary HTML/JS metacharacters are not contextually encoded at the same location.'
      ],
      falsePositive: [
        'The marker appears only as plain escaped text or a safe attribute value (value/title/class).',
        'A CSP nonce/hash and sanitizer prevent the reflected text from becoming executable.'
      ],
      howToCheck: [
        'Compare the baseline and probe HTML in DevTools > Network > Response and locate the marker.',
        'Identify the exact context (text node, attribute, inline script, raw HTML) and check whether encoding matches that context.',
        'On your own site, verify with a non-executable marker containing harmless special characters whether the browser treats it as markup.',
        'Confirm whether an enforcing CSP blocks inline script execution in that context.'
      ],
      fix: 'Apply context-aware encoding, avoid reflecting input into inline scripts and event handlers, and enforce a strict nonce-based CSP.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html']
    },
    'graphql-introspection-surface': {
      title: 'GraphQL endpoint visible',
      category: 'Disclosure & Supply Chain',
      severity: 'info',
      confidence: 'medium',
      cwe: 'CWE-200',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'A reachable GraphQL endpoint may allow schema introspection, field enumeration or injection through custom resolvers if not hardened.',
      positive: ['A /graphql endpoint responds normally in production and introspection or unauthenticated queries are allowed.'],
      falsePositive: ['Introspection is disabled and queries require authentication; the endpoint is intentional and documented.'],
      howToCheck: [
        'In DevTools > Network, find the GraphQL request URL and inspect request/response headers and status.',
        'On a site you own, check whether introspection is disabled in production and depth/complexity limits are configured.',
        'Review resolver code for parameterized database access and authorization checks on every field.'
      ],
      fix: 'Disable introspection in production, enforce authentication/authorization per field, and apply query depth/complexity limits.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/GraphQL_Cheat_Sheet.html']
    }
  });

  /* ---------- OWASP Top 10:2021 extended coverage ---------- */
  Object.assign(ns.RULES, {
    'version-disclosure': {
      title: 'Software & component version disclosure',
      category: 'Disclosure & Supply Chain',
      severity: 'medium',
      confidence: 'high',
      cwe: 'CWE-200',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'The site advertises exact product, runtime, CMS or JavaScript library versions in headers, meta tags, asset URLs, banners or globals. Attackers use version banners to match public CVEs directly to your stack.',
      positive: [
        'Response headers (Server, X-Powered-By, X-AspNet-Version), <meta name="generator">, asset URLs (?ver=), script banners or window globals reveal exact version numbers.',
        'At least one disclosed version is below the current patched release of that component.'
      ],
      falsePositive: [
        'Version strings are generic marketing copy, documentation samples, or a deliberately public open-source stack with a rapid patch process.',
        'A reverse proxy rewrites the Server header to a generic value and only non-sensitive static asset cache-busters (?v=20260101) appear.',
        'Disclosed versions are current and no known vulnerabilities affect them.'
      ],
      howToCheck: [
        'In DevTools > Network, reload the main document and inspect Server, X-Powered-By, X-AspNet-Version and X-Generator.',
        'View Source and search for "generator", "wp-content", "?ver=", "Bootstrap v", "jQuery v".',
        'In DevTools > Console, query window.jQuery.fn.jquery, window.React.version or window.Vue.version.',
        'Cross-reference each version with NVD, OSV and the vendor security advisories; confirm whether the affected feature is reachable.'
      ],
      fix: 'Remove or genericise versioned headers (Server, X-Powered-By, X-AspNet-Version), strip generator meta tags, serve minified assets without version banners in comments, and keep every component patched.',
      refs: ['https://owasp.org/www-community/Security_Through_Obscurity', 'https://osv.dev/']
    },
    'admin-surface-exposure': {
      title: 'Administrative or debug endpoint referenced in page',
      category: 'CORS & Redirects',
      severity: 'medium',
      confidence: 'low',
      cwe: 'CWE-425',
      owasp: 'A01:2021 Broken Access Control',
      why: 'Links or scripts reference administrative, CMS or diagnostic paths (/admin, /wp-admin, /actuator, /phpmyadmin, /console). If authorization is missing on those routes, this is a direct broken-access-control entry point.',
      positive: [
        'Requesting the referenced path without authentication on a site you own returns an admin console, dashboard or diagnostic data instead of a login/403.',
        'Server logs or code review confirm no role/authorization check on the route.'
      ],
      falsePositive: [
        'The path is a link to a public documentation page or an intentionally public status endpoint with no sensitive data.',
        'Unauthenticated requests consistently return 401/403 or redirect to login.'
      ],
      howToCheck: [
        'Open the reported link in a private/incognito window without your session cookies on a site you own.',
        'Check the HTTP status and whether sensitive controls or configuration data are returned.',
        'In DevTools > Network, inspect whether the route relies on client-side hiding rather than server-side authorization.',
        'Review server route guards for role-based access control (RBAC) on every administrative endpoint.'
      ],
      fix: 'Enforce server-side authentication and role-based authorization on every admin/debug route; remove diagnostic endpoints from production or restrict them to internal networks.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Access_Control_Cheat_Sheet.html']
    },
    'sensitive-file-indicator': {
      title: 'Reference to sensitive configuration or backup file',
      category: 'Disclosure & Supply Chain',
      severity: 'high',
      confidence: 'low',
      cwe: 'CWE-538',
      owasp: 'A01:2021 Broken Access Control',
      why: 'HTML or loaded resources reference paths associated with secrets, backups or source archives (.env, .git/config, wp-config.php.bak, .sql dumps, phpinfo.php, actuator/env, swagger.json). If reachable, they can expose credentials or source code.',
      positive: [
        'A credential-free GET to the referenced path on your own site returns configuration, credentials, source code or a database dump.',
        'The file sits in a web-accessible directory without server denial rules.'
      ],
      falsePositive: [
        'The string appears in documentation, a link to a sanitized example, or a static asset filename that merely contains ".env" text.',
        'Requests return 403/404 or a blank file because the server blocks hidden/dotfile paths.'
      ],
      howToCheck: [
        'Copy the exact path from the evidence and request it credential-free against a site you own.',
        'Check Content-Type and response body for configuration keys, connection strings or source code.',
        'Verify web-server rules deny dotfiles, backup extensions (.bak, .old, .sql, .zip) and VCS directories (.git, .svn).',
        'If any secret is exposed, rotate it immediately and purge the file from the web root and backups.'
      ],
      fix: 'Deny access to dotfiles, VCS metadata, backup/archive extensions and debug endpoints at the web server; keep secrets outside the document root and rotate any leaked credentials.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Sensitive_Data_Exposure_Cheat_Sheet.html']
    },
    'idor-object-reference': {
      title: 'Predictable object identifiers in URLs or API calls',
      category: 'CORS & Redirects',
      severity: 'medium',
      confidence: 'low',
      cwe: 'CWE-639',
      owasp: 'A01:2021 Broken Access Control',
      why: 'Sequential numeric object IDs in page/API URLs (e.g. /users/42, /orders/1001, ?invoice_id=88) are a classic Insecure Direct Object Reference / BOLA surface when the server trusts the client-supplied ID.',
      positive: [
        'On a site you own, changing the ID to another object\'s identifier while authenticated as the same user returns data you are not authorized to see.',
        'Backend handlers look up the object by ID without checking ownership or tenant scope.'
      ],
      falsePositive: [
        'The object is intentionally public (blog posts, catalog products, public profiles).',
        'Server-side authorization enforces tenant/user ownership on every ID lookup, or IDs are unguessable and scoped.'
      ],
      howToCheck: [
        'In DevTools > Network, list API calls containing numeric IDs and note which belong to private records.',
        'On your own test account, substitute a second object ID and compare the response (do not modify or extract third-party data).',
        'Review backend queries for an ownership/tenant predicate (WHERE owner_id = current_user) on every object lookup.',
        'Add authorization unit/integration tests that assert 403 for cross-user object access.'
      ],
      fix: 'Perform object-level authorization on every request, scope queries by authenticated user/tenant, and prefer unpredictable IDs as defense in depth (not as the primary control).',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html']
    },
    'weak-client-crypto': {
      title: 'Weak or non-cryptographic randomness in client code',
      category: 'DOM & Client Code',
      severity: 'medium',
      confidence: 'medium',
      cwe: 'CWE-327',
      owasp: 'A02:2021 Cryptographic Failures',
      why: 'First-party scripts reference deprecated algorithms (MD5, SHA-1, DES, RC4) or Math.random() for tokens/keys/nonces. MD5/SHA-1 are collision-prone and Math.random() is predictable, making forged tokens or signatures possible.',
      positive: [
        'Math.random() is used to generate session tokens, CSRF nonces, password-reset links or API signatures.',
        'Client-side integrity or password hashing relies on MD5/SHA-1/DES/RC4 for security decisions.'
      ],
      falsePositive: [
        'Math.random() is used only for UI animation, A/B layout selection or non-security display IDs.',
        'MD5/SHA-1 is used as a non-security checksum/cache key or in a compatibility hash with server-side HMAC protection.'
      ],
      howToCheck: [
        'Open DevTools > Sources and search for the reported MD5/SHA-1/Math.random occurrence.',
        'Trace the result: is it ever sent as a token, signature, nonce or password digest?',
        'For security-sensitive randomness, verify the code uses crypto.getRandomValues() or crypto.subtle with SHA-256/AES-GCM.',
        'Confirm that any client-side hash is never trusted as an authentication factor on the server.'
      ],
      fix: 'Use crypto.getRandomValues() for tokens/nonces, SHA-256/SHA-3 or Argon2/bcrypt/scrypt for hashing, and never trust client-computed digests for authentication.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html']
    },
    'sensitive-data-in-url': {
      title: 'Sensitive personal or credential data carried in URL',
      category: 'Cookies & Sessions',
      severity: 'medium',
      confidence: 'medium',
      cwe: 'CWE-598',
      owasp: 'A02:2021 Cryptographic Failures',
      why: 'URL query strings or fragments contain emails, phone numbers, national IDs, card data, passwords or tokens. URLs are logged in browser history, proxies, web server logs and Referer headers.',
      positive: [
        'A query parameter or fragment visibly carries a real email, phone, DOB, card number, password or API/session token.',
        'The URL is logged server-side or forwarded in the Referer header to third-party resources.'
      ],
      falsePositive: [
        'The value is a redacted/test placeholder used in a public demo.',
        'The parameter holds only non-sensitive search terms or public slug identifiers.'
      ],
      howToCheck: [
        'Inspect the address bar and DevTools > Network > Request URL for sensitive values.',
        'Check the Referer header on third-party requests to see whether the URL leaks to external hosts.',
        'Search server/proxy access logs (on your own site) for the sensitive parameter name.',
        'Confirm whether the application can accept the same data via POST body or server-side session instead.'
      ],
      fix: 'Send sensitive data only in POST bodies over TLS, minimise query parameters, set Referrer-Policy: strict-origin-when-cross-origin, and scrub sensitive values from logs.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Sensitive_Data_Exposure_Cheat_Sheet.html']
    },
    'command-injection-param': {
      title: 'OS command / file path parameter exposed to client',
      category: 'CORS & Redirects',
      severity: 'medium',
      confidence: 'low',
      cwe: 'CWE-78',
      owasp: 'A03:2021 Injection',
      why: 'URL parameters named like commands, hostnames, files or paths (cmd, exec, shell, file, path, host, ping, traceroute, download) may be passed to an OS command or file operation on the server.',
      positive: [
        'Changing a harmless value in the parameter on a site you own changes the generated command or file path on the server (verified in code/logs).',
        'Server code concatenates the parameter into shell commands, exec/spawn calls or filesystem paths.'
      ],
      falsePositive: [
        'The parameter selects a static allowlisted report, template or downloadable asset.',
        'The backend validates against a strict allowlist and uses parameterized execFile / path resolution confined to a base directory.'
      ],
      howToCheck: [
        'In DevTools > Network, note the endpoint receiving the parameter and its normal value shape.',
        'Review the server handler for child_process.exec, os.system, Runtime.exec, ProcessBuilder or string-concatenated file paths.',
        'On a site you own, confirm the input is allowlisted (e.g. file name restricted to [a-z0-9_-] and confined to one directory).',
        'Use execFile with argument arrays and canonical path containment checks rather than shell interpolation.'
      ],
      fix: 'Avoid shell invocation entirely; use parameterized execFile with argument arrays, strict allowlists, and canonical path validation confined to a safe base directory.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/OS_Command_Injection_Defense_Cheat_Sheet.html']
    },
    'template-injection-sink': {
      title: 'Client-side template compiled from untrusted input',
      category: 'DOM & Client Code',
      severity: 'high',
      confidence: 'low',
      cwe: 'CWE-1336',
      owasp: 'A03:2021 Injection',
      why: 'First-party script passes URL, form or message data into a template compiler/evaluator (Handlebars.compile, Mustache.render, Angular $compile, Vue v-html, React dangerouslySetInnerHTML, markdown renderers). Template expressions in user input can execute code.',
      positive: [
        'DevTools debugging confirms untrusted input is compiled as a template rather than rendered as plain text.',
        'A benign marker in expression syntax (on an authorized test site) is evaluated as template logic instead of literal text.'
      ],
      falsePositive: [
        'Untrusted data is passed only as template context/values to a pre-compiled static template with autoescaping enabled.',
        'A dedicated expression sandbox or strict CSP blocks evaluation of injected expressions.'
      ],
      howToCheck: [
        'In DevTools > Sources, search for template compilation calls and inspect the first argument.',
        'Set a breakpoint and verify whether the argument is a static template string or user-controlled input.',
        'Check whether autoescaping is enabled and whether any user input can supply template delimiters ({{ }}, ${ }).',
        'Confirm with a harmless inert marker in your own test environment that delimiters are escaped or rejected.'
      ],
      fix: 'Never compile user-supplied templates; pass untrusted values only as autoescaped context data, use safe binding (textContent), and enforce a strict CSP.',
      refs: ['https://owasp.org/www-community/vulnerabilities/Template_injection', 'https://handlebarsjs.com/guide/']
    },
    'debug-stacktrace-exposure': {
      title: 'Debug stack trace or framework error page exposed',
      category: 'Disclosure & Supply Chain',
      severity: 'high',
      confidence: 'high',
      cwe: 'CWE-209',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'Page text or responses contain a framework debug page or stack trace (Werkzeug/Flask debugger, Laravel Whoops, Django DEBUG, ASP.NET yellow screen, Express/PHP stack trace). These reveal source paths, framework versions, environment variables and sometimes interactive consoles.',
      positive: [
        'A normal or error response on a site you own reveals file paths, line numbers and framework internals.',
        'An interactive debugger console (Werkzeug/PDB) is reachable in production.'
      ],
      falsePositive: [
        'This is a deliberate training lab or a local development server never exposed publicly.',
        'The stack trace text appears only inside documentation, static example code, or a sanitized test fixture.'
      ],
      howToCheck: [
        'Locate the exact response in DevTools > Network and note the triggering URL/status code.',
        'Identify the framework from the error page layout and confirm whether DEBUG mode is enabled in production.',
        'Check whether the page exposes an interactive console or environment variables/secrets.',
        'Verify with curl -i on your own host that production errors return a generic error page and log details server-side.'
      ],
      fix: 'Disable DEBUG/diagnostic modes in production, return generic error pages, log stack traces privately, and remove interactive debuggers from public interfaces.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Error_Handling_Cheat_Sheet.html']
    },
    'directory-listing-exposure': {
      title: 'Directory listing appears to be enabled',
      category: 'Disclosure & Supply Chain',
      severity: 'medium',
      confidence: 'medium',
      cwe: 'CWE-548',
      owasp: 'A05:2021 Security Misconfiguration',
      why: 'Fetched HTML contains an "Index of /" style directory listing, exposing file names, backups and configuration files that were never meant to be browsable.',
      positive: [
        'A credential-free GET to the reported directory returns a generated file listing from nginx, Apache or IIS.',
        'The listing includes sensitive files, backups or source archives.'
      ],
      falsePositive: [
        'A custom intentionally public file browser (e.g. download portal) is expected business functionality.',
        'The phrase appears in documentation, a styled app UI or a static sample page rather than a server-generated listing.'
      ],
      howToCheck: [
        'Open the reported path credential-free on a site you own and check for a server-generated "Index of" header/table.',
        'Look for .env, .git, .sql, .bak or config files in the listed entries.',
        'Check nginx autoindex, Apache Options Indexes and IIS directory browsing settings.',
        'Disable directory listing and remove sensitive files from web-accessible directories.'
      ],
      fix: 'Set autoindex off / remove Options Indexes / disable IIS directory browsing; place protected files outside the web root.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Configuration_Cheat_Sheet.html']
    },
    'client-only-validation': {
      title: 'Form relies on browser-only validation cues',
      category: 'DOM & Client Code',
      severity: 'low',
      confidence: 'low',
      cwe: 'CWE-602',
      owasp: 'A04:2021 Insecure Design',
      why: 'A form uses client-side required/pattern/minlength attributes without a CSRF token and without visible server-side integrity controls. Client checks are trivially bypassed and must always be mirrored on the server.',
      positive: [
        'On a site you own, submitting an invalid value directly to the form action (bypassing browser validation) is accepted or processed by the server.',
        'Server code trusts HTML input constraints instead of validating schema, types and lengths.'
      ],
      falsePositive: [
        'The server independently enforces strict validation, normalization and error handling; HTML attributes are only UX hints.',
        'The form is a purely client-side calculator with no server state change.'
      ],
      howToCheck: [
        'In DevTools > Network, inspect the form submission and compare it with the HTML constraints.',
        'On your own test instance, disable browser validation (novalidate) and submit a benign out-of-range value to see whether the server rejects it.',
        'Review the server endpoint for type/length/format validation and CSRF protection.',
        'Verify that invalid input returns a safe 400 response without stack traces or state changes.'
      ],
      fix: 'Validate all input on the server (schema, type, length, range, allowlists) and treat client-side validation strictly as a usability aid.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html']
    },
    'weak-password-policy': {
      title: 'Weak or missing password field policy hints',
      category: 'Cookies & Sessions',
      severity: 'info',
      confidence: 'low',
      cwe: 'CWE-521',
      owasp: 'A04:2021 Insecure Design',
      why: 'Password inputs disable autocomplete, declare a very short minlength, or provide no length/complexity guidance. Poor credential design increases weak passwords and credential-stuffing risk.',
      positive: [
        'Registration or password-change forms accept very short or trivial passwords (verified on your own test account).',
        'Password managers are blocked via autocomplete="off" and no strength guidance is provided.'
      ],
      falsePositive: [
        'The form is a login form (not registration) where autocomplete="current-password" is used correctly.',
        'Server-side verification enforces a strong length/breach-check policy even if HTML attributes are minimal.'
      ],
      howToCheck: [
        'Identify whether the form is login, registration or password reset.',
        'Inspect the password input attributes: autocomplete, minlength, maxlength, pattern.',
        'On your own test instance, attempt a very short password on registration and observe server acceptance.',
        'Check for breached-password checks and rate limiting on authentication endpoints.'
      ],
      fix: 'Use autocomplete="new-password" / "current-password", require long passphrases (>= 12 chars), screen against breached-password lists, and avoid arbitrary complexity rules.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html']
    },
    'debug-test-mode': {
      title: 'Debug / staging / test mode indicator exposed',
      category: 'Security Headers',
      severity: 'low',
      confidence: 'low',
      cwe: 'CWE-489',
      owasp: 'A04:2021 Insecure Design',
      why: 'Page markup or configuration indicates a debug, staging, sandbox or test mode (debug=true, staging banner, test API keys, environment flags). Production debug paths often skip authorization and leak diagnostics.',
      positive: [
        'The production host intentionally runs with debug/test flags enabled and exposes diagnostics or relaxed controls.',
        'Test credentials or sandbox payment keys are shipped to real users.'
      ],
      falsePositive: [
        'This is genuinely a staging/development host intentionally used for testing.',
        'The words appear in marketing copy, docs or harmless UI labels unrelated to runtime configuration.'
      ],
      howToCheck: [
        'View Source and search for the reported debug/staging token and its surrounding context.',
        'Check whether it controls runtime behavior (feature flags, API endpoints, verbose logging).',
        'Verify that production configuration sets debug=false and uses production credentials.',
        'Confirm that staging hosts are access-controlled and not indexed by search engines.'
      ],
      fix: 'Gate debug features behind build-time flags disabled in production, separate staging credentials/infrastructure, and add deployment checks that fail on debug flags.',
      refs: ['https://cwe.mitre.org/data/definitions/489.html']
    },
    'session-token-in-url': {
      title: 'Session or auth token exposed in URL',
      category: 'Cookies & Sessions',
      severity: 'high',
      confidence: 'medium',
      cwe: 'CWE-598',
      owasp: 'A07:2021 Identification & Authentication Failures',
      why: 'A query parameter or fragment appears to carry a session ID, bearer token, access token or CSRF token. Tokens in URLs leak via browser history, bookmarks, Referer headers, analytics and proxy logs.',
      positive: [
        'The URL parameter holds a live session/bearer token and replaying it credential-free authenticates a request on your own site.',
        'The token is forwarded in the Referer header to third-party origins.'
      ],
      falsePositive: [
        'The value is a public OAuth client_id, a nonce for a one-time redirect that expires immediately, or a redacted sample.',
        'The parameter name matches but contains only a short public identifier with no authentication authority.'
      ],
      howToCheck: [
        'Inspect the token in the address bar and DevTools > Network > Request URL (do not share the raw value).',
        'Check Referer headers on third-party requests for token leakage.',
        'On your own test account, confirm whether the value actually grants access if replayed.',
        'Review login/OAuth callback code to ensure tokens are delivered via HttpOnly Secure SameSite cookies or POST/fragment-handled flows.'
      ],
      fix: 'Never place session or bearer tokens in URLs; use HttpOnly, Secure, SameSite cookies, short-lived one-time redirect codes, and scrub tokens from logs and analytics.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html']
    },
    'weak-token-storage': {
      title: 'Authentication token written to Web Storage',
      category: 'Cookies & Sessions',
      severity: 'medium',
      confidence: 'medium',
      cwe: 'CWE-922',
      owasp: 'A07:2021 Identification & Authentication Failures',
      why: 'First-party JavaScript writes a JWT, bearer token, session or auth credential to localStorage or sessionStorage. Any XSS or malicious third-party script on the origin can read and exfiltrate it.',
      positive: [
        'DevTools > Application > Local/Session Storage contains a live JWT or bearer token readable by JavaScript.',
        'Source code calls localStorage.setItem/sessionStorage.setItem with an auth/token/JWT key.'
      ],
      falsePositive: [
        'Only non-sensitive UI preferences or anonymous analytics IDs are stored.',
        'The token is encrypted with a key unavailable to page scripts or is an intentionally public non-authenticating value.'
      ],
      howToCheck: [
        'Open DevTools > Application > Storage > Local Storage / Session Storage on your own account and look for token-like keys.',
        'In DevTools > Sources, search for localStorage.setItem and sessionStorage.setItem.',
        'Check whether the token grants authenticated API access and how long it remains valid.',
        'Verify whether an HttpOnly cookie could replace Web Storage for session continuity.'
      ],
      fix: 'Store sessions in HttpOnly, Secure, SameSite cookies; if a token must be kept client-side, minimise lifetime/scope and pair with a strict nonce-based CSP.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html']
    },
    'sri-missing': {
      title: 'Third-party asset loaded without Subresource Integrity',
      category: 'Disclosure & Supply Chain',
      severity: 'medium',
      confidence: 'high',
      cwe: 'CWE-494',
      owasp: 'A08:2021 Software & Data Integrity Failures',
      why: 'External <script> or <link rel="stylesheet"> tags from another origin lack an integrity attribute. A compromised CDN or DNS hijack can inject arbitrary JavaScript into every user\'s session.',
      positive: [
        'A third-party script or stylesheet tag has no integrity="sha384-..." attribute and is served from an external host.',
        'The CDN account or pinned version is not controlled by your organization and no CSP hash/allowlist restricts it.'
      ],
      falsePositive: [
        'The asset is same-origin and served from a controlled build pipeline.',
        'The tag includes a valid integrity hash and crossorigin="anonymous", or a strict CSP with SRI-equivalent hashes restricts the resource.'
      ],
      howToCheck: [
        'In View Source, find the external <script src> / <link href> tags and check for integrity and crossorigin attributes.',
        'In DevTools > Network, verify the asset origin and response headers (Access-Control-Allow-Origin needed for SRI).',
        'Generate a hash with: openssl dgst -sha384 -binary file.js | openssl base64 -A, prefixed with sha384-.',
        'Verify that a modified asset is blocked by the browser when integrity is configured.'
      ],
      fix: 'Pin exact versions, add integrity="sha384-..." plus crossorigin="anonymous" to third-party assets, self-host critical libraries where feasible, and enforce a strict CSP.',
      refs: ['https://developer.mozilla.org/en-US/docs/Web/Security/Subresource_Integrity']
    },
    'deserialization-indicator': {
      title: 'Serialized object or state value passed via client',
      category: 'DOM & Client Code',
      severity: 'medium',
      confidence: 'low',
      cwe: 'CWE-502',
      owasp: 'A08:2021 Software & Data Integrity Failures',
      why: 'URL parameters, cookie names or form fields carry serialized state (PHP serialize syntax a:1:{s:...}, Java base64 rO0AB, .NET __VIEWSTATE, gzip/base64 blobs). If the server deserializes untrusted data without type restrictions, this is a high-impact integrity risk.',
      positive: [
        'The server deserializes the client-supplied value and executes gadget chains or arbitrary object creation (confirmed by code review or authorized lab testing).',
        'A signed state blob uses a weak/static key that clients can forge.'
      ],
      falsePositive: [
        'The parameter is a client-only encoded UI preference never deserialized on the server.',
        'The value is encrypted/authenticated with a strong server-managed key and deserialized with allowlisted types only.'
      ],
      howToCheck: [
        'Identify where the serialized value originates and which endpoint receives it.',
        'Review server code for unserialize, ObjectInputStream, pickle, yaml.load, BinaryFormatter or JSON type hints.',
        'Check whether the blob is cryptographically authenticated (HMAC/signature) and restricted to safe types.',
        'Prefer plain JSON with explicit schemas and no polymorphic type instantiation.'
      ],
      fix: 'Avoid deserializing untrusted data; use data-only formats (JSON) with strict schemas, HMAC-verify any client state, and never allow arbitrary class instantiation.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Deserialization_Cheat_Sheet.html']
    },
    'sensitive-data-logging': {
      title: 'Client code logs credentials or sensitive values',
      category: 'Disclosure & Supply Chain',
      severity: 'low',
      confidence: 'medium',
      cwe: 'CWE-532',
      owasp: 'A09:2021 Security Logging & Monitoring Failures',
      why: 'First-party scripts call console.log/debug/error with variables or strings referencing passwords, tokens, secrets, auth headers or personal data, exposing them to anyone with DevTools access and to client log collectors.',
      positive: [
        'On your own account, normal user actions print live passwords, tokens or PII in DevTools > Console.',
        'A third-party log aggregator forwards those console messages off the device.'
      ],
      falsePositive: [
        'Only redacted values, boolean flags or error codes are logged.',
        'Logging is stripped in production builds and only present in source maps or development bundles.'
      ],
      howToCheck: [
        'Open DevTools > Console, reproduce login/checkout on your own test account and inspect logged values.',
        'In DevTools > Sources, search for console.log with token/password/secret/auth variable names.',
        'Check whether any error-monitoring SDK captures console output and transmits it to a vendor.',
        'Remove sensitive values from client logs and scrub secrets before any telemetry transport.'
      ],
      fix: 'Never log credentials, tokens or PII in client or server logs; redact sensitive fields centrally and disable verbose console logging in production builds.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html']
    },
    'ssrf-url-parameter': {
      title: 'Server-fetchable URL parameter (SSRF surface)',
      category: 'CORS & Redirects',
      severity: 'medium',
      confidence: 'low',
      cwe: 'CWE-918',
      owasp: 'A10:2021 Server-Side Request Forgery',
      why: 'Parameters named url, fetch, target, webhook, image_url, proxy, feed or uri contain an external URL. If the backend fetches this URL without validation, it can be abused to reach internal services or cloud metadata endpoints.',
      positive: [
        'On a site you own, changing the URL to an internal/testing callback causes the server to make that request (confirmed in server logs).',
        'Backend code passes the parameter directly into an HTTP client (requests, fetch, curl, HttpClient) without host/IP allowlisting.'
      ],
      falsePositive: [
        'The URL is handled entirely in the browser (e.g. a link href or client-side preview) and never fetched by the server.',
        'The server enforces a strict destination allowlist, blocks RFC1918/loopback/link-local IPs, and disables redirects.'
      ],
      howToCheck: [
        'In DevTools > Network, identify which endpoint receives the URL parameter.',
        'Review the server handler for outbound HTTP calls built from request parameters.',
        'Check whether DNS rebinding, redirects to internal IPs, non-HTTP schemes (file://, gopher://) and metadata IPs are blocked.',
        'Use an allowlist of permitted domains and resolve+validate every IP (including redirect targets) before fetching.'
      ],
      fix: 'Avoid server-side fetching of user-supplied URLs; when required, enforce a strict host/IP allowlist, block private/link-local ranges, disable redirects, and enforce timeouts.',
      refs: ['https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html']
    },
    'cloud-metadata-reference': {
      title: 'Cloud metadata endpoint referenced in client/parameters',
      category: 'Disclosure & Supply Chain',
      severity: 'low',
      confidence: 'low',
      cwe: 'CWE-918',
      owasp: 'A10:2021 Server-Side Request Forgery',
      why: 'Client code, comments or parameters mention cloud instance metadata addresses (169.254.169.254, metadata.google.internal, 100.100.100.200) or SSRF-related localhost probes. These are canonical SSRF targets for credential theft.',
      positive: [
        'A server-side fetcher reachable on your own site can retrieve metadata from 169.254.169.254 or an internal admin port.',
        'The application exposes an internal proxy/debug feature that accepts arbitrary URLs.'
      ],
      falsePositive: [
        'The address appears only in security documentation, a WAF rule listing, educational content, or a test fixture.',
        'Outbound requests to link-local and internal ranges are explicitly blocked and IMDSv2 is enforced.'
      ],
      howToCheck: [
        'Locate the exact context of the metadata address in View Source or DevTools > Network.',
        'Determine whether it is documentation/sample text or an actual configurable fetch destination.',
        'Review outbound network rules and IMDSv2 enforcement on your cloud instances.',
        'Confirm that internal services require authentication and are unreachable from public-facing fetchers.'
      ],
      fix: 'Enforce IMDSv2, block egress to link-local/metadata IPs at the network layer, and validate/allowlist every server-initiated destination.',
      refs: ['https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/07-Input_Validation_Testing/11.1-Testing_for_SSRF']
    }
  });

  ns.getRule = function (ruleId) {
    return ns.RULES[ruleId] || null;
  };
})(typeof self !== 'undefined' ? self : this);
