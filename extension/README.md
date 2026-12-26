# Cybersertex Deep Website Vulnerability Scanner (Windows 32-bit & 64-bit)

A Manifest V3 browser extension for **Chrome and Edge on Windows** (works on both 32-bit and 64-bit Windows). It **automatically detects vulnerabilities when you open any authorized website**, organizes results by **OWASP Top 10:2021**, and gives you a **per-finding verification panel** plus a **category-wise True Positive / False Positive / True Negative / False Negative results matrix** so you can classify every checked category, not just emitted alerts.

> **Authorized use only.** Scan only websites you own or have written permission to test. This tool does not inject payloads, exploit vulnerabilities, brute-force, or capture credentials.

## Why one package works on both 32-bit and 64-bit Windows

Browser extensions are architecture-independent JavaScript packages executed by the browser, not native Windows binaries. The same unpacked folder, ZIP or CRX runs on Windows 10/11 32-bit and 64-bit in Chrome, Edge, Brave and Opera. Chrome/Edge themselves decide the process architecture; you do not need separate x86 and x64 builds.

## Install on Windows (3 minutes)

### Option A â€” Load unpacked (recommended for local use)

1. Extract `dist\Cybersertex-Deep-VulnScanner-v1.5.0-win32-win64.zip`, or use the `extension` folder directly.
2. Open **Edge** (`edge://extensions`) or **Chrome** (`chrome://extensions`).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the folder containing `manifest.json`.
5. Pin the shield icon to the toolbar.
6. Open the extension, go to **Settings**, tick **"Authorization confirmed"** and keep **"Auto-detect when a website opens"** enabled; optionally add a scope allowlist.
7. Click **Grant access** once. From then on, every http/https website you open is assessed automatically in the background â€” no popup click needed. You can still click **Run deep scan** for an on-demand refresh (with optional reload and safe probes).

### Option B â€” Install the `.crx` package

`dist\Cybersertex-Deep-VulnScanner-v1.5.0.crx` is a signed package built with the key stored at `%LOCALAPPDATA%\Cybersertex\VulnScanner\Cybersertex-Deep-VulnScanner.pem`. Drag the `.crx` onto `edge://extensions` / `chrome://extensions` (some recent Chrome/Edge builds restrict drag-and-drop CRX installs; Option A always works). Keep the `.pem` if you plan to rebuild updates with the same extension ID.

### Option C â€” Rebuild the packages yourself

```powershell
powershell -ExecutionPolicy Bypass -File .\tools\package-extension.ps1 -BuildCrx -OpenExtensionsPage
```

- Validates `manifest.json` and all required files.
- Writes `dist\Cybersertex-Deep-VulnScanner-v<version>-win32-win64.zip` and a `.crx` (when `-BuildCrx` is used) plus SHA-256 hashes.
- `-OpenExtensionsPage` opens `edge://extensions` / `chrome://extensions`.
- `tools\make-icons.ps1` regenerates the four PNG icons if needed.

## What the deep scan checks (73 rules in 6 categories, organized by OWASP Top 10:2021)

| Category | Examples |
| --- | --- |
| Transport & TLS | Plain HTTP, weak TLS 1.0/1.1, certificate errors, missing/weak HSTS, active & passive mixed content, HTTPSâ†’HTTP redirects |
| Cookies & Sessions | Missing `Secure`, `HttpOnly`, `SameSite`, `__Host-`/`__Secure-` prefix misuse, JS-readable session cookie names |
| Security Headers | Missing CSP, `unsafe-inline`, `unsafe-eval`, wildcard `script-src`, missing `object-src`/`base-uri`/`frame-ancestors`, `nosniff`, clickjacking protection, `Referrer-Policy`, `Permissions-Policy`, COOP/COEP, version banners, caching of login/payment pages |
| CORS & Redirects | `ACAO: *` with credentials, reflected `Origin` with credentials, open-redirect parameters, SQL-like/numeric identifier parameters |
| DOM & Client Code | **XSS sourceâ†’sink taint analysis** (`location.search`/`hash`/`referrer`/`postMessage`/form values into `innerHTML`, `document.write`, `eval`, jQuery HTML sinks), reflection context classification (inline script, event handler, URL/style attribute), regex-only home-grown sanitizers, inline `on*` handlers, `javascript:` URLs, reflected query & hash values, POST forms without CSRF token, login forms over HTTP or to third parties, `target="_blank"` without `noopener`, unsandboxed cross-origin iframes, client-side SQL query construction, active service workers |
| Disclosure & Supply Chain | **Verbose SQL/database error signatures** (MySQL, PostgreSQL, MSSQL, Oracle, SQLite, PDO/SQLSTATE) in rendered text or credential-free same-origin responses, hard-coded secrets in HTML/JS (redacted), sensitive HTML comments, outdated JS libraries matched to CVE signatures (jQuery, Bootstrap, lodash, moment, Handlebars, AngularJS), GraphQL surface, large third-party script surface, **version & technology disclosure**, debug stack traces, directory listings, missing SRI, sensitive data in console logs |

### OWASP Top 10:2021 view

Every rule carries an OWASP code (`A01`â€“`A10`) and CWE. The popup has an **OWASP** tab with 10 icon-labelled cards and an **OWASP Top 10 quick filter** on the Findings tab, plus icon-coded elements on each finding card. Reports include an OWASP distribution table, an OWASP Code CSV column and the detected element/version inventory.

| OWASP | Added client-observable coverage (all with positive/false-positive guidance) |
| --- | --- |
| **A01 Broken Access Control** | Admin/debug path references, sensitive `.env`/backup/VCS paths, predictable numeric object IDs (IDOR/BOLA) |
| **A02 Cryptographic Failures** | Weak client crypto (`Math.random()` tokens, MD5/SHA-1/DES/RC4), sensitive data in URLs |
| **A03 Injection** | Command/file/path parameters, client template compilation (`Handlebars.compile`, `$compile`, `dangerouslySetInnerHTML`, `v-html`), plus deep XSS/SQLi analyzers |
| **A04 Insecure Design** | Client-only form validation, weak password field policy, debug/staging/test mode indicators |
| **A05 Security Misconfiguration** | Version disclosure, framework debug stack traces, directory listings, plus all header/CSP/TLS checks |
| **A06 Vulnerable & Outdated Components** | Library CVE version matching plus the detected element inventory |
| **A07 Identification & Authentication Failures** | Session/bearer tokens in URLs or fragments, auth tokens written to Web Storage |
| **A08 Software & Data Integrity Failures** | Missing Subresource Integrity (SRI) on external scripts, serialized state/deserialization indicators |
| **A09 Security Logging & Monitoring Failures** | Credentials/tokens/PII passed to `console.*` |
| **A10 Server-Side Request Forgery** | Server-fetchable URL parameters, cloud metadata address references |

### Detected elements & version disclosure

`lib/version-disclosure.js` builds a local inventory of software/components and exact versions advertised by `Server`, `X-Powered-By`, `X-AspNet-Version`, `X-Generator` and other headers, `<meta name="generator">`, script/style asset URLs (`jquery-3.4.1.min.js`, `?ver=`), first-party script banners, HTML/CMS fingerprints (WordPress, Drupal, Joomla, Magento, Shopify, Laravel, ASP.NET, PHP, GraphQL) and runtime globals (`jQuery.fn.jquery`, `React.version`, `Vue.version`, `moment.version`, `_.VERSION`, `Handlebars.VERSION`, `bootstrap.Tooltip.VERSION`). Each element gets a distinct inline SVG icon in the **Detected elements & versions** panel; hovering shows the detection source. Version strings are never used to send probes.

### Automatic detection when a website opens

The background service worker passively observes `webRequest` response headers, redirect chains, TLS `getSecurityInfo` details and cookie **flags only** (never cookie values) for every tab as pages load. When **Auto-detect when a website opens** is enabled, authorization is confirmed, host access is granted and the target is inside your scope allowlist, it runs the full pure evaluation pipeline automatically on page load (and on tab activation if no result exists yet), saves the scan to local history, updates the toolbar badge and publishes the result so an open popup refreshes live. Auto-detection never reloads the tab and never sends probes. Clicking **Run deep scan** performs an on-demand assessment, reloading the tab by default so headers, TLS and cookies are freshly captured, and enabling opt-in safe probes if configured. Same-origin JavaScript and already-loaded API response bodies are fetched **without credentials** to inspect library versions, client-side sinks and exposed DB error messages.

### XSS & SQLi depth â€” and their limits

A browser extension sees only client-side signals; it cannot prove server-side exploitability on its own. The new analyzers therefore emit **candidates with explicit positive/false-positive criteria**:

- **XSS** â€” `lib/xss-analyzer.js` traces first-party script sources to dangerous sinks, classifies the DOM context of reflected parameters and flags regex-only sanitizers. Every finding tells you how to verify with DevTools breakpoints and whether a CSP/sanitizer mitigates it.
- **SQLi** â€” `lib/sqli-analyzer.js` matches known database error signatures across page text and credential-free same-origin responses, inventories SQL-identifier-like/numeric parameters and flags client-constructed SQL-shaped queries.
- **Opt-in safe probes** â€” enable **Settings â†’ Opt-in safe probes (XSS / SQLi)** on sites you own. It sends at most two credential-free same-origin `GET` requests: an inert alphanumeric marker to check reflection context, and (only for a numeric/SQL-shaped parameter) a **single quote** to check for a newly appearing database error. No executable XSS payloads, no `UNION`, stacked queries, comment terminators, POST or data extraction.

### Branded interface & About

The premium popup uses a structured layout: dark Cybersertex shield hero with grid/glow accents, OWASP Top 10 and version meta line, a separate **CURRENT TARGET** strip that wraps long URLs onto two lines (no overflow into the branding), host-access bar with live **Auto-detect ON** indicator, a prominent **Run deep scan** action, capability badges (OWASP Top 10 Â· XSS Â· SQLi Â· TLS Â· CSP Â· Cookies Â· SRI Â· Versions), a triage-adjusted radial risk gauge, 8 icon-labelled tabs (**Findings Â· Matrix Â· OWASP Â· Report Â· Verify Â· History Â· Settings Â· About**), inline SVG element/category/verdict icons, OWASP Top 10 dashboard and quick filter, detected elements & versions chips, and an **About** tab with:

- **Developer: Sumit Ghosh**
- **Email: cybersertex@outlook.com** (clickable `mailto:` link)
- Version, Windows 32/64-bit platform, Chrome/Edge MV3, rule count and authorized-use notice.

## How to check "positive or not" (the core workflow)

Every finding starts as **Needs review**. Expand **â–¸ How to verify** on any card to see:

1. **Evidence captured** â€” exact header, cookie flag, DOM snippet or library version.
2. **Confirmed positive if** â€” the conditions that prove a real issue.
3. **Likely false positive if** â€” common reasons the signal is harmless (localhost, staging, documented SSO provider, publishable key, browser-default mitigation, nonce/hash in CSP, etc.).
4. **How to check (manual verification)** â€” numbered steps using DevTools, `curl`, SSL Labs, CSP Evaluator, Retire.js, OSV/NVD.
5. **Remediation** and references (CWE, OWASP, advisory links).

Then use the verdict buttons:

- **âœ“ True positive (TP)** â€” you reproduced and verified the issue.
- **âœ— False positive (FP)** â€” you checked and ruled it out (excluded from the risk score).
- **â€¢ Needs review** â€” reset for further investigation.

### Category-wise TP / FP / TN / FN results matrix (Matrix tab)

The **Matrix** tab shows **only** the four confusion-matrix verdicts, grouped category-wise (either **OWASP Top 10 A01â€“A10** or the **6 scan categories**), with a TP / FP / TN / FN summary tile row and per-verdict filters:

| Verdict | Meaning | How it is recorded |
| --- | --- | --- |
| **TP â€” True Positive** | Scanner alerted and manual verification confirmed a real vulnerability | Classify a finding on the Findings tab |
| **FP â€” False Positive** | Scanner alerted but the behavior is safe/intentional | Classify a finding on the Findings tab |
| **TN â€” True Negative** | No scanner alert for this category and you verified the control is safe | Click **Mark TN** on a category row in Matrix |
| **FN â€” False Negative** | No scanner alert, but you found a real vulnerability manually | Click **Report FN** on a category row in Matrix |

Unreviewed alerts never appear in the Matrix tab. Manual TN/FN entries are stored locally per origin and category with an optional reviewer note and can be removed with **Ã—**. TN is excluded from the risk score; FN counts at full severity weight so missed issues are visible. Verdicts and notes appear in JSON, CSV and HTML exports (including the matrix table).

### Highly visible Report center

- **Assessment report** action bar in the summary: one-click **HTML report**, **View / Print**, **JSON** and **CSV** buttons.
- Dedicated **Report** tab with a premium report hero, executive summary (risk score, grade, target URL, TP/FP/TN/FN tiles), OWASP Top 10 distribution bars, highest-priority indicators, detected elements & versions, and direct download/print actions.
- The generated standalone HTML report has a branded dark Cybersertex header, 6 executive KPI tiles, TP/FP/TN/FN verdict cards, category-wise matrix table, OWASP distribution bars, full finding cards with verification steps and print-ready styling (`@media print`). **View / Print** opens it in a new tab so you can save as PDF or print immediately.

The **Verify** tab summarizes the 5-step triage method and links to independent tools.

### Quick examples

| Signal | Positive check | Common false positive |
| --- | --- | --- |
| `csp-unsafe-inline` | Enforcing CSP has `'unsafe-inline'` and no nonce/hash; inline handler executes | Nonce/hash present (modern browsers ignore `unsafe-inline`), or header is `Report-Only` |
| `cookie-no-samesite` | `Set-Cookie` has no SameSite and a cross-site POST attaches the session cookie | Browser default `Lax` already protects the session; cookie is a non-security preference |
| `secret-in-source` | The matched key is active and grants privileged access in your own test environment | Publishable key (`pk_`), sample/demo value, base64 image matching the regex |
| `outdated-library` | DevTools Sources / `jQuery.fn.jquery` confirms the vulnerable version and the affected feature is reachable | Patched fork, version misread from a minified filename, vulnerable feature not used |
| `reflected-parameter` | Changing the query parameter changes executable HTML/attributes and `<`/`"` are not encoded | Safe encoding via `textContent`, static allowlist lookup, coincidental string match |

## Permissions and privacy

| Permission | Why |
| --- | --- |
| `activeTab`, `scripting`, `tabs` | Inject the read-only DOM scanner into the tab you clicked and read its URL |
| `webRequest` | Observe response headers, redirects, TLS/certificate details and CORS headers |
| `cookies` | Read cookie **flags** (`Secure`, `HttpOnly`, `SameSite`); values are never stored or displayed |
| `optional_host_permissions: ["<all_urls>"]` | Requested **on demand** when you click Grant access / Run deep scan; required for passive header/TLS capture and automatic detection; can be revoked anytime in Settings |
| `storage` | Keeps settings, triage verdicts/notes, manual TN/FN matrix records and the last 20 scan summaries in this browser profile |

Nothing is uploaded to Cybersertex or any third-party service. Reports are generated locally in your browser. Cookie values, passwords, form bodies and request payloads are never collected. Secret matches are redacted in evidence.

## Scoring

Risk score (0â€“100, grades Aâ€“F) is a weighted sum of severity Ã— confidence Ã— verdict; **false positives (FP) and true negatives (TN) are excluded**, while **true positives (TP) and false negatives (FN) count at full weight**. It is a triage aid, not a substitute for manual verification or an authorized penetration test.

## Customising rules and CVE signatures

- `lib/rules.js` â€” rule catalog: title, severity, confidence, CWE/OWASP, `positive`, `falsePositive`, `howToCheck`, `fix`, `refs`. Add an entry here and emit it from `lib/engine.js` via `add('your-rule-id', [evidence])`.
- `lib/library-cves.js` â€” `SIGNATURES` contains version ranges + CVE IDs; `BANNER_PATTERNS` and `SRC_PATTERNS` detect versions from library banners and script URLs. Always confirm advisories at [NVD](https://nvd.nist.gov/) or [OSV](https://osv.dev/).
- `lib/xss-analyzer.js` â€” sourceâ†’sink definitions, sanitizer heuristics and reflection context classification.
- `lib/sqli-analyzer.js` â€” database error signatures, parameter inventory and client query-building patterns.
- `lib/version-disclosure.js` â€” header/meta/asset/banner/fingerprint/global version inventory and element icon mapping.
- `lib/engine.js` â€” pure evaluation, OWASP grouping, TP/FP/TN/FN matrix builder, triage merge, scoring and scope matching.
- `background/service-worker.js` â€” passive webRequest/TLS/cookie capture, automatic website detection on page load, on-demand scan pipeline and local message/storage contract.
- `content/scanner.js` â€” read-only DOM/script/response inspection (no payload injection).
- `content/probe.js` â€” optional opt-in inert-marker / single-quote safe probes.

## Run the built-in tests

Open `tests\test.html` in Edge/Chrome (96 assertions covering rule metadata, OWASP Top 10 mapping, version disclosure & icon codes, CVE version matching, XSS/SQLi analyzers, detection, TP/FP/TN/FN triage, matrix grouping, scoring, auto-detection report metadata, premium branded report output, scope matching and report escaping), or from PowerShell:

```powershell
& "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe" --headless --disable-gpu --dump-dom "file:///$((Resolve-Path .\tests\test.html).Path -replace '\\','/')"
```

Look for `TESTS PASSED (96)`.

## Troubleshooting

- **"Site access was denied"** â€” click **Grant access** and allow the `<all_urls>` host permission prompt. Required because `webRequest` response headers and automatic detection need host permission.
- **Auto-detect did not run** â€” verify all three gates in Settings: **Authorization confirmed**, **Auto-detect when a website opens**, and **Host access: Granted**. Also check your scope allowlist and that the page is `http://` or `https://`. Open a new page or activate the tab to trigger a fresh scan.
- **No header/TLS findings** â€” reload the target page once after granting access, or click **Run deep scan** with `Reload the tab before scanning` on. Browser extensions cannot see HTTP/2 or TLS details for requests served from a service-worker cache.
- **"This page cannot be scanned"** â€” `chrome://`, `edge://`, `file://` and the Web Store are blocked by browsers for extensions. Use a normal `http://` or `https://` website.
- **Many "Needs review" low-confidence items** â€” expected for heuristic checks (reflection, secrets, CSRF, CORS reflection). Work through **How to verify** and classify TP/FP, then mark TN/FN per category on the **Matrix** tab so the score reflects reality.
- **Chrome/Edge won't install the CRX by drag-and-drop** â€” use **Load unpacked** on the ZIP's extracted folder; this is a browser policy change, not a package problem.

