# Cybersertex

A complete, responsive one-page website for **Cybersertex** — a computer repair,
custom PC build, cybersecurity, data recovery, software development and IT support
business.

## Run it

Open `index.html` directly in a browser, or serve the folder locally:

```powershell
cd "Cybersertex"
python -m http.server 8080
```

Then visit `http://localhost:8080`.

## What's included

- Custom visual identity, logo asset and multi-size favicon set (ICO, PNG and apple-touch)
- Logo-matched ice-blue and white palette across the interface, favicon and UI states
- Responsive layout with mobile navigation
- Filterable service grid covering all service lines, with a low-opacity custom SVG illustration behind each card (one per service, fading up slightly on hover)
- Interactive PC build profiles (Everyday, Creator, Gaming, Workstation)
- One combined **Device check** section with **Health Check** and **Security Check** tabs, so both scans and all platform guides stay available in one place
- Real-time security scan for secure transport, mixed content, WebRTC leaks, third-party code, frames, cookies, privacy signals, browser freshness, fingerprint surface and service workers
- Phishing, scam and cyberattack themed cybersecurity section with a three-threat defence strip
- Live internet speed meter with download, upload, latency, jitter, use-case verdicts and CSV export
- Visitor connection card with IPv4/IPv6, approximate location, provider and VPN status
- Deduplicated **unique visitor counter** that works out of the box with a free public counter and switches to the admin **Visitor Count** sheet when the Apps Script endpoint is configured
- Visitor snapshots are forwarded to the admin **Visitors** tab (IP, approximate location, provider, VPN status, device, screen, page and referrer) through the same Apps Script endpoint as the service form
- Floating Cybersertex assistant with an animated mini-robot launcher, AI-written replies (with built-in local answers as a fallback), English/Bengali/Hindi reply support, quick replies, session history and WhatsApp/email/request handoff
- **Advanced fix guides** section with live symptom search, category filters and 14 expandable, problem-wise repair guides. The guides also load into the chatbot: open **Fix guides** in chat to pick a problem, and the localized quick checks and advanced steps are typed into the conversation (with an **Open full guide** link and WhatsApp handoff).
- Typewriter chat animation with a caret and a quiet, muteable keystroke sound, with a reduced-motion bypass
- Animated **Sumit Ghosh** footer signature that replays on view/click, with no underline stroke
- Auto-filled WhatsApp topics with a handoff reference, plus optional server-side topic logging so the topic survives an edited WhatsApp message
- Read-only deep-scan guides for Windows, macOS, Linux, Android and iOS, with platform tabs that follow the detected device
- Windows PowerShell diagnostic and security audit that write CSV and HTML reports
- macOS/Linux read-only shell scripts that write CSV and HTML reports
- Android/iOS built-in settings checklists plus one-tap browser scan buttons
- LocalBusiness JSON-LD with contact details, hours, workshop address and Facebook profile
- Workshop address in the contact card plus a footer Google Maps directions button
- Service pre-selection when a CTA is clicked
- Accessible FAQ accordion, scroll reveals and reduced-motion support
- Premium motion: line-masked hero entrance, ambient orbit effects, scroll progress, subtle parallax and button light sweeps
- Device-tuned performance: below-the-fold sections defer layout and paint with `content-visibility`, heavy decorative blur and infinite ambient animations are trimmed on phones and touch devices, and parallax runs only on larger pointer-driven screens
- High-contrast hero gradient text ("Secure it.") with a solid colour fallback, `@supports` clip guard and a forced-colors override so it stays readable in dark and high-contrast modes
- Contact form with validation, loading state, success screen and CSV download
- One-tap WhatsApp handoff to +91 70765 01101 with the request pre-filled
- Service request intake that appends to Google Sheets and refreshes a CSV mirror
- Client reviews section with rating summary and responsive review cards
- Footer Facebook link wired to `facebook.com/cybersertex`
- SEO metadata and LocalBusiness structured data

## Connect service requests to Google Sheets + CSV

The form runs in demo mode until an endpoint is configured. In demo mode it saves
the request in the visitor's browser (`localStorage`) and still generates a
downloadable CSV copy on the success screen.

For real submissions, use the included Google Apps Script backend in
`google-apps-script/Code.gs`. It appends each request to a Google Sheet and
regenerates a CSV file in Google Drive after every submission.

1. Open <https://script.google.com> and create a new project.
2. Paste `google-apps-script/Code.gs` into `Code.gs`.
3. Optionally edit `CONFIG` at the top:
   - `SPREADSHEET_NAME` — sheet name to create or reuse.
   - `CSV_FILE_NAME` — name of the CSV mirror in Drive.
   - `NOTIFY_EMAIL` — optional email alert for each request.
   - `CHAT_SHEET_NAME` — tab used for website-chat WhatsApp topics.
   - `VISITOR_SHEET_NAME` — tab used for visitor connection snapshots.
   - `COUNTER_SHEET_NAME` — tab used for the deduplicated visitor counter.
   - `GEMINI_MODEL` — Gemini model for AI chat replies (default `gemini-2.5-flash`).
   - `GEMINI_API_KEY` — optional; prefer a Script Property named
     `GEMINI_API_KEY` instead, so the key stays out of the source file.
   - `TIMEZONE` — timestamp timezone.
4. Run the `setup` function once and approve the permissions. It creates the
   spreadsheet, the Requests, Chat Handoffs, Visitors and Visitor Count tabs, and
   the CSV, then logs both links.
5. (Optional, for AI chat) Open **Project Settings → Script Properties** and add
   `GEMINI_API_KEY` with a key from <https://aistudio.google.com/apikey>. Then run
   `setup` again or simply redeploy. Without a key the website chat keeps its
   built-in answers.
6. Deploy → **New deployment** → **Web app**:
   - **Execute as:** Me
   - **Who has access:** Anyone
7. Copy the Web app URL and paste it into `script.js`:

```js
const FORM_ENDPOINT = "https://script.google.com/macros/s/.../exec";
```

The site sends a JSON body as `text/plain` so the browser skips the CORS preflight
that Apps Script cannot answer. The backend returns a request reference and the
success screen shows it, along with a **Download CSV copy** button.

Each row in the sheet contains the request ID, timestamp, contact details, service,
device, urgency, message, consent, status, owner notes, source and user agent.
The `Status` column has a dropdown (New, Contacted, Quoted, In progress, Completed,
Closed) and the CSV is rebuilt from the sheet on every submission.

If you prefer another provider, `FORM_ENDPOINT` also accepts any service that
handles a `POST` with a JSON body and returns a `2xx` response. Formspree, Basin,
Getform or your own API all work for the request form. AI chat replies need the
included Apps Script backend (or an equivalent `chat` route); with any other
provider the assistant keeps its built-in answers.

## WhatsApp handoff

After a request is saved, the success screen shows **Send to WhatsApp**. Clicking
it downloads the request CSV and opens a chat with **+91 70765 01101**
(`wa.me/917076501101`) with the request summary already typed in. The sender only
has to press send, and the downloaded CSV is ready to attach.

A webpage cannot silently send a WhatsApp message or attach a file: WhatsApp has
no browser API for that, and the `wa.me` link only supports pre-filled text. That
is why the WhatsApp step is a one-tap handoff rather than a background send.

For a fully automatic alert to the workshop number, set
`WHATSAPP_CALLMEBOT_API_KEY` in `google-apps-script/Code.gs`. The script will then
notify **+91 70765 01101** through CallMeBot every time a request is appended:

1. Send the CallMeBot opt-in message from the workshop phone once.
2. Copy the API key CallMeBot replies with.
3. Paste it into `WHATSAPP_CALLMEBOT_API_KEY` and redeploy the Web App.

The key lives only in Apps Script, never in the public site.

### Chat topics and WhatsApp

WhatsApp's `wa.me` composer is always editable, so no website can literally lock
text inside the WhatsApp app. The site makes the chat topic as hard to lose as
the platform allows:

- The topic is chosen by the site's intent matching, never typed into a separate
  visitor-editable field.
- The topic and a `CH-...` reference appear twice in the prepared message — at the
  top and again after the visitor's question — so deleting one block does not
  remove every copy.
- The chat bubble also shows the topic and reference as a read-only chip.
- When `FORM_ENDPOINT` is configured, tapping a WhatsApp action logs **only** the
  topic, reference, page URL and browser user agent to a second sheet named
  **Chat Handoffs** before WhatsApp opens. The visitor's typed chat message is
  not sent. If `WHATSAPP_CALLMEBOT_API_KEY` is set, the workshop also receives a
  separate CallMeBot alert with the topic, so the topic still arrives even if the
  sender clears the WhatsApp message.

This is the only reliable way to make the topic survive an editable WhatsApp
message: deliver it through a second, server-side channel. In demo mode
(`FORM_ENDPOINT` empty) the topic exists only in the prefill and the on-site chat
history, so a determined visitor can still erase it inside WhatsApp. Redeploy the
Apps Script Web App after replacing `Code.gs` so the `Chat Handoffs` route is
available.

## Device check

The `#health` section combines both device reviews in one place. Two accessible
tabs switch between **Health Check** and **Security Check**; every browser scan,
score, CSV report and platform guide from both reviews is retained. The tabs
support click, arrow keys, Home/End, and deep links to `#health` and
`#security-check` open the matching tab. The Android/iOS one-tap scan buttons also
switch to the correct tab before running the scan.

### Health Check tab

The Health Check tab has a browser scan that works on every device, then a
platform guide under the results.

**1. Browser scan (all platforms)** — reads only the signals a browser exposes:
processor threads, memory estimate, graphics renderer, frame pacing, network
state, battery and browser storage quota. Everything runs locally in the page.
It cannot read real CPU/SSD temperatures, SMART data or free disk space.

**2. Platform deep scan** — tabs for Windows, macOS, Linux, Android and iOS.
Each tab carries its platform icon. The tab matching the detected OS opens
automatically, and visitors can switch at any time with a click or the arrow,
Home and End keys.

- **Windows** — `tools/Cybersertex-HealthCheck.ps1` checks physical disks and
  SMART status, volume free space, RAM and CPU load, GPU driver age, battery,
  Defender, firewall, pending updates, recent system errors, unexpected
  shutdowns and thermals where Windows exposes them.
- **macOS / Linux** — `tools/Cybersertex-HealthCheck.sh` checks platform and
  kernel, CPU, memory, load average, root disk, battery, SMART (when `smartctl`
  is installed), thermals (when `lm-sensors` is installed), top processes and
  basic security posture.
- **Android / iOS** — built-in Battery, Storage and Performance checklists plus
  a button that runs the browser scan again.

Both scripts are read-only, write a CSV file and a styled HTML report, need no
installation and do not upload anything.

Windows:

```powershell
powershell -ExecutionPolicy Bypass -File .\tools\Cybersertex-HealthCheck.ps1
```

macOS / Linux:

```bash
bash tools/Cybersertex-HealthCheck.sh --open
```

Reports go to the Desktop by default. Optional switches:

```powershell
# Windows: choose a folder and skip the network test
.\tools\Cybersertex-HealthCheck.ps1 -OutputPath C:\Temp\reports -OpenReport -SkipNetwork
```

```bash
# macOS / Linux: choose a folder
bash tools/Cybersertex-HealthCheck.sh --output ~/Desktop --open --skip-network
```

Some checks show `UNAVAILABLE` or `not installed` without elevation, optional
tools or hardware that does not expose a sensor. The HTML report and CSV are
generated locally and are not uploaded anywhere.

### Security Check tab

The Security Check tab (also addressable as `#security-check`) adds a
real-time exposure review with two layers.

**1. Browser scan** — runs entirely in the page and shows an exposure score where
lower is better. Each check is tagged OK, LOW, MED or HIGH:

- secure context / HTTPS and plain-HTTP resources
- WebRTC local-IP leaks (mDNS-obfuscated addresses are reported as low risk)
- third-party scripts, styles and preloaded assets
- cross-origin embedded frames
- JavaScript-readable cookies
- Global Privacy Control / Do Not Track signals
- browser and operating-system freshness
- fingerprint surface (canvas, WebGL, plugins, screen, locale)
- service workers that can intercept requests

It downloads a CSV named `cybersertex-security-scan-YYYY-MM-DD.csv`.

**2. Platform security audit** — the same icon-labelled platform tabs appear
under the scan. Each tab opens the read-only checks for that OS.

- **Windows** — `tools/Cybersertex-SecurityAudit.ps1` checks firewall profiles,
  non-loopback listening ports, SMBv1, Remote Desktop and NLA, the guest
  account, built-in Administrator, auto-logon, UAC, Defender, BitLocker, local
  administrators, password policy, network shares, autoruns and pending updates.
- **macOS** — `tools/Cybersertex-SecurityAudit.sh` checks Gatekeeper, XProtect,
  the application firewall and stealth mode, FileVault, SIP, sharing services,
  remote login, guest account, auto-login, screen lock and administrators.
- **Linux** — the same shell audit checks ufw/firewalld/nftables, listening
  ports, SSH root login and password authentication, LUKS encryption signals,
  guest account, auto-login, screen lock, administrators, password policy and
  automatic updates.
- **Android / iOS** — built-in checklists for Play Protect or Software Update,
  screen lock, Find My, permissions and app-store safety, plus a button that
  runs the browser scan again.

Run from the project folder:

```powershell
powershell -ExecutionPolicy Bypass -File .\tools\Cybersertex-SecurityAudit.ps1
```

```bash
bash tools/Cybersertex-SecurityAudit.sh --open
```

Reports go to the Desktop by default. Choose a folder or open the HTML report:

```powershell
.\tools\Cybersertex-SecurityAudit.ps1 -OutputPath C:\Temp\reports -OpenReport
```

```bash
bash tools/Cybersertex-SecurityAudit.sh --output ~/Desktop --open
```

No settings are changed and nothing is uploaded. BitLocker, FileVault and some
account checks show `UNAVAILABLE` or `unknown` without administrator rights;
the Unix scripts never ask for sudo.

## Internet speed meter

The `#speed` section measures the connection this device is using through
[Cloudflare's public speed endpoints](https://speed.cloudflare.com):

- latency and jitter from eight timed probes after a warm-up, with spike-resistant jitter
- download throughput from four parallel streams and an adaptive payload (2–64 MB),
  timed over a steady 10–90% window when the transfer lasts long enough
- upload throughput from four parallel streams and an adaptive payload (1–24 MB),
  using random bytes and timed through the server response so local buffering does
  not overstate the result
- live download/upload readouts and bars, with the active meter highlighted while it runs
- a `4×` chip and plain-language note explaining that four parallel connections are used
- a network line that shows Wi-Fi/Mobile/Wired when the browser exposes it, plus a
  measured 4G/5G/6G-class result after the test
- resilient parallel streams: if one stream drops, the result uses the streams
  that completed instead of failing the whole test
- a plain-language note that results are in Mbps (8 Mbps â‰ˆ 1 MB/s)
- a connection grade plus readiness notes for browsing, HD calls, 4K streaming
  and cloud backup
- a CSV named `cybersertex-speed-test-YYYY-MM-DD.csv` after each completed test

The test needs an internet connection and works in modern browsers. It is
band-agnostic and works over Wi-Fi, 4G, 5G and 6G because it measures IP
throughput. Browsers do not expose the cellular band or generation:
`navigator.connection.effectiveType` stops at `4g`, so 5G and 6G links also
report `4g`. The meter therefore shows a measured 4G/5G/6G-class result based on
throughput and latency instead of claiming to detect the radio band.

Results vary with Wi-Fi conditions, concurrent traffic and the device using the
connection. A completed test can use up to about 90 MB of temporary data.
Temporary test data passes through Cloudflare; nothing personal is stored by the site.

## Visitor IP, location, VPN check and admin forwarding

The speed section includes a visitor snapshot card that shows the public IP
addresses, approximate city/region/country and network provider for the current
connection. It is loaded in the browser from
[ipwho.is](https://ipwho.is/) and [ipquery.io](https://ipquery.io/) with
`cache: "no-store"`.

- **IPv4 and IPv6** — both address families are shown in separate labeled rows.
  The two lookups are combined, so an IPv6 address from ipwho.is and an IPv4
  address from ipquery.io can appear together. A family the APIs do not return
  is shown as **Not available**.
- **VPN / privacy status** — ipquery.io returns `is_vpn`, `is_proxy`, `is_tor`,
  `is_datacenter`, `is_mobile` and a `risk_score`. When a VPN, proxy or Tor exit
  is detected, the card shows the detected type, the exit provider/location and
  the risk score. Otherwise it shows **No VPN, proxy or Tor detected**.
- **Exit point** — when a VPN is active, the IP, location and provider shown in
  the card are the VPN server's exit point, not the visitor's physical location.
- **Accuracy** — VPN detection is based on public IP reputation and can miss
  some VPNs or flag shared/hosting IPs. It is a signal, not proof.
- **Readable IPs** — the addresses have their own full-width row, so long IPv6
  addresses stay on one line in a monospace font; location and provider sit below.
- **Admin forwarding** — after a successful lookup the card sends a compact
  summary to the Cybersertex admin through the configured `FORM_ENDPOINT`. The
  Apps Script backend appends it to the **Visitors** tab with the snapshot ID,
  timestamp, IP addresses, location, provider, organization, VPN status, platform,
  browser, language, timezone, screen, viewport, page, referrer and user agent.
  Sending is best-effort: a failed send never blocks the card, and an identical
  snapshot is throttled for 30 minutes. The card does not display a sync
  indicator; forwarding runs silently in the background.
- **No visitor message content** — only the connection summary and page metadata
  are sent. Chat messages, form content and anything typed into the page stay in
  the browser.
- **Approximate** — city/region comes from the visitor's network, so it can be
  several kilometres away and may reflect the ISP's routing rather than the
  exact device location.
- **Failure and retry** — if a lookup fails, times out or the device is offline,
  the card shows a clear message and a retry button. Main IP details still show
  if only the VPN check fails.
- **Privacy** — the lookup requests go directly from the visitor's browser to
  ipwho.is and ipquery.io, which see the visitor's IP as part of the lookup. When
  the admin endpoint is configured, the connection summary described above is
  also sent to Cybersertex; nothing else is retained by the site.

### Deduplicated visitor counter

In the footer, the **Live visitor counter** shows an all-time unique total and
the number of unique visitors seen today. It is visible immediately, with no
setup required.

- **Two counting modes** — when `FORM_ENDPOINT` is set, the Apps Script
  `visitor-count` route is used and the numbers come from the **Visitor Count**
  sheet. Without an endpoint, the page uses the built-in
  [Abacus](https://abacus.jasoncameron.dev/) public counter so the bar still shows
  and updates. The Apps Script path takes over automatically once configured.
- **IP-based count** — the visitor's public IP (already detected by the visitor
  snapshot) is hashed client-side and used as the dedupe key. The same IP is
  counted once in the all-time total and once per Indian calendar day in
  "today". A repeat visit from the same IP updates the existing record instead of
  adding a new count.
- **Deduplication on the server** — `handleVisitorCount_` takes a script lock,
  finds the existing **Visitor Count** row by hashed IP ID and updates
  `Last Seen` and `Visits` instead of appending a duplicate. The **Visitor Count**
  tab stores `Visitor ID | First Seen | Last Seen | Visits`.
- **Live update** — the total and today numbers refresh on page load, when the
  tab becomes visible again, when the device comes back online, and at most once
  every five minutes while the page stays open. The counter shows a count-up
  animation on first reveal and a sliding digit animation on updates.
- **Failure behaviour** — if the IP cannot be detected yet, the counter waits for
  the visitor snapshot. If both the configured endpoint and the public counter
  are unreachable, the bar stays hidden instead of showing a broken `0`. An
  already-visible count is kept through a transient network error and refreshes
  on the next successful sync.
- **Privacy** — in Apps Script mode only a hashed IP ID and the page URL are
  sent; the sheet stores no raw IP, name, chat text or form content. In fallback
  mode the requests go directly from the browser to Abacus, which sees the
  visitor's IP as part of the request but receives only counter keys and values.

## Cybersertex assistant

The floating **Ask Cybersertex** button opens a site assistant that answers
questions about repairs, builds, recovery, security, software, diagnostics,
support, speed/health checks, hours, pricing, turnaround, warranty and contact
options.

- **Reply languages** — English, Bengali (বাংলা) and Hindi (हिन्दी). The chat
  detects Bengali and Devanagari script plus common romanized words, and offers a
  visible **Reply in** bar for an explicit override. The chosen language is
  remembered for the tab and every local fallback, quick reply and AI answer uses
  it. The first message of a new chat defaults to English unless it carries a
  Bengali or Hindi signal; the browser language only seeds the opening greeting.
  When AI is active, the language is sent to the backend so Gemini is instructed
  to answer fully in that language.
- **AI replies with a local fallback** — when `FORM_ENDPOINT` is set and the
  Apps Script project has a `GEMINI_API_KEY` Script Property (or
  `CONFIG.GEMINI_API_KEY`), the chat sends the recent conversation to the Web App
  and shows a Gemini-written answer. The model key stays on the server. If the
  endpoint is missing, slow, rate-limited or returns an error, the chat silently
  falls back to `CHAT_INTENTS` in `script.js`, so it always answers.
- **Server facts** — the AI system prompt in `Code.gs` is limited to the site's
  services, hours, address and contact details, and is told not to invent prices,
  guarantees or turnaround times. It also receives the visitor's reply language
  and is instructed to answer fully in English, Bengali or Hindi. Update that
  prompt whenever the visible site facts change.
- **Rate limits** — the backend allows 20 AI requests per chat session per hour and
  300 per hour across the whole site, using Apps Script `CacheService`. Chat
  content is not written to the spreadsheet; only the request counters are cached.
- **Privacy** — with AI enabled, the recent chat text and a random session ID are
  sent to the Apps Script Web App and then to Google's Gemini API to generate the
  reply. The visitor card snapshot remains separate and never includes chat text.
- **Quick replies** — each answer suggests relevant follow-ups such as
  **Book a repair**, **Build a PC** or **WhatsApp**.
- **Fix-guide matching** — a symptom in the visitor's message is scored against
  every guide. On a match the answer shows the localized quick checks and
  advanced steps plus **Open full guide** and WhatsApp actions. The guide action
  opens the exact card, clearing any search or category filter first.
- **Typing effect and sound** — bot replies type out with a blinking caret and a
  quiet Web Audio keystroke. The speaker button in the chat header mutes or
  unmutes it, and the choice persists. `prefers-reduced-motion` skips both the
  animation and the sound. If frames are paused (background or occluded pane),
  the full reply appears immediately instead of staying blank.
- **Handoff** — answer actions link to the contact form with the relevant service
  pre-selected, WhatsApp, email or the matching section of the page.
- **WhatsApp prefill** — WhatsApp actions open `wa.me` with the answer's topic, a
  `CH-...` handoff reference and the visitor's question already written into the
  message. The topic appears twice and is also shown as a read-only chip in the
  chat. The visitor still reviews and sends it inside WhatsApp; the WhatsApp
  composer remains editable, so the optional server-side handoff log is what
  guarantees the topic reaches the workshop. Only the topic, reference, page URL
  and user agent are logged; the typed chat message stays out of that log.
- **Session memory** — the last 30 messages are saved in `sessionStorage` under
  `cybersertex-chat-history-v1`, so the conversation survives a refresh in the
  same tab. **Clear** resets it and rotates the AI session ID; closing the tab
  ends the session. The reply language is stored in
  `cybersertex-chat-lang-v1`, an explicit language choice in
  `cybersertex-chat-lang-manual-v1`, and the typing-sound preference in
  `localStorage` under `cybersertex-chat-sound-v1`.
- **Accessibility** — the launcher exposes `aria-expanded`, the panel is a
  labelled dialog, messages use a live region, and Escape closes the panel.
- **Footer clearance** — the footer reserves bottom space at desktop and mobile
  widths so the launcher never covers the **Back to top** control.

To add or change a local answer, edit `CHAT_INTENTS` and its `keywords`, `text`,
`quick` and `actions`. Keep the contact details and claims aligned with the
visible site content. After changing `Code.gs`, redeploy the Web App so the AI
route is live; after changing `script.js`, bump its `?v=` query in `index.html`.

## Advanced fix guides

The `#fix-guides` section (eyebrow **09**, between Reviews and FAQ) is generated
from the `FIX_GUIDES` array in `script.js`. It ships 14 problem-wise guides:

- no power / dead laptop or desktop
- not charging or intermittent charging
- overheating, loud fan or thermal shutdown
- blue screen (BSOD) or random crashes
- Windows boot loop or automatic-repair loop
- slow PC, lag or high disk usage
- Wi-Fi keeps disconnecting
- connected but no internet (DNS/DHCP)
- printer offline or stuck print queue
- hacked account or email takeover
- virus, malware or ransomware
- deleted, formatted or missing files
- failing hard drive or SSD
- full, slow or hanging Android phone

Each guide carries a summary, quick checks, advanced steps, per-guide actions and
a localized Bengali/Hindi version used by the chat. The section includes a live
symptom search (English, Bengali or Hindi), category filters, a visible result
count, an empty state and a diagnostic CTA.

To add a guide, append an object to `FIX_GUIDES` with `id`, `category`, `title`,
`summary`, `keywords`, `checks`, `steps` and optionally `locale.bn` / `locale.hi`.
Add localized symptom words to `FIX_GUIDE_LOCALE_KEYWORDS` so chat matching stays
accurate. Card markup, search text and chat scoring are generated automatically.

## Workshop location

The contact card shows the workshop address:

- **Baidikpara Road, Radhabazar, Nabadwip, Nadia, West Bengal 741302**

The footer has a **Google Maps** button beside the Facebook link. It opens
Google Maps directions to the **Cybersertex** business listing in a new tab.
Google resolves the query to the Cybersertex place on Baidikpara Road,
Radhabazar, Nabadwip (Google business profile `/g/11zc8fb82h`).

- Directions link: `https://www.google.com/maps/dir/?api=1&destination=Cybersertex%2C%20Baidikpara%20Road%2C%20Radhabazar%2C%20Nabadwip%2C%20Nadia%2C%20West%20Bengal%20741302`
- Map lookup: `https://www.google.com/maps/search/?api=1&query=Cybersertex%2C%20Baidikpara%20Road%2C%20Radhabazar%2C%20Nabadwip%2C%20Nadia%2C%20West%20Bengal%20741302`

The same address is in the `LocalBusiness` JSON-LD as a `PostalAddress`, with
`hasMap` pointing at the map lookup. Visits remain by appointment and drop-off
is available.

## Signature

The footer carries a credit: **Design & Programmed by Sumit Ghosh** with the
full name in the `Great Vibes` script font loaded alongside the rest of the
Google Fonts. Update the label or name in `index.html` if the credit changes.

## Update business details

Search `index.html` for `cybersertex@outlook.com`, the workshop hours and the
workshop address. Keep the contact card, the footer Google Maps button and the
`LocalBusiness` schema in sync when the details change. The WhatsApp number
appears in the contact list, the success screen and the structured data. The
footer Facebook link and the schema `sameAs` entry point to
`https://www.facebook.com/cybersertex`. The reviews section now carries verified
client feedback; add new reviews to the `reviews-section` as they arrive.

## Browser extension (Windows 32/64-bit)

`extension/` contains the **Cybersertex Deep Website Vulnerability Scanner**, a Manifest V3
extension for Chrome and Edge. Browser extensions are architecture-independent, so the same
package installs on both 32-bit and 64-bit Windows (v1.4.0). It **automatically detects
vulnerabilities when you open any authorized website** and runs 73 checks organized by
**OWASP Top 10:2021 (A01–A10)** across XSS (static source→sink taint, reflection contexts,
sanitizer review), SQL injection indicators (database error signatures, identifier-like
parameters, client query building), TLS, cookies, security headers, CORS/redirects, DOM/client
code, SRI, version/technology disclosure and supply chain, plus opt-in safe probes for
authorized targets. The premium, icon-labelled UI features an 8-tab layout, a non-overflowing
target URL strip beneath the branded hero, OWASP Top 10 dashboard and quick filter, a
**Detected elements & versions** inventory, a **per-finding verification panel** (evidence,
"confirmed positive if", "likely false positive if", manual verification steps, remediation),
a **category-wise True Positive / False Positive / True Negative / False Negative results
matrix** (OWASP or scan-category grouping) that drives the risk score, and a prominent
**Report** center with live executive preview plus printable branded HTML/JSON/CSV exports.
Auto-detection, a scope allowlist and an **About** section crediting **Developer: Sumit Ghosh ·
cybersertex@outlook.com** are included. No
exploitation, executable payload delivery or uploads. See `extension/README.md` for
installation, permissions, the TP/FP/TN/FN workflow and packaging.

```powershell
# Build the ZIP and CRX packages (plus SHA-256 hashes)
powershell -ExecutionPolicy Bypass -File .\extension\tools\package-extension.ps1 -BuildCrx -OpenExtensionsPage
```

## Files

```
Cybersertex/
â”œâ”€â”€ index.html
â”œâ”€â”€ styles.css
â”œâ”€â”€ script.js
â”œâ”€â”€ site.webmanifest
â”œâ”€â”€ favicon.ico
â”œâ”€â”€ assets/
â”‚   â”œâ”€â”€ cybersertex-logo.png
â”‚   â”œâ”€â”€ services/
â”‚   â”‚   â”œâ”€â”€ pc-build.svg
â”‚   â”‚   â”œâ”€â”€ laptop-repair.svg
â”‚   â”‚   â”œâ”€â”€ cybersecurity.svg
â”‚   â”‚   â”œâ”€â”€ data-recovery.svg
â”‚   â”‚   â”œâ”€â”€ software-development.svg
â”‚   â”‚   â”œâ”€â”€ diagnostics.svg
â”‚   â”‚   â”œâ”€â”€ it-support.svg
â”‚   â”‚   â”œâ”€â”€ accessories.svg
â”‚   â”‚   â””â”€â”€ laptop-solution.svg
â”‚   â””â”€â”€ favicon/
â”‚       â”œâ”€â”€ favicon-16.png
â”‚       â”œâ”€â”€ favicon-32.png
â”‚       â”œâ”€â”€ favicon-48.png
â”‚       â”œâ”€â”€ favicon-192.png
â”‚       â”œâ”€â”€ favicon-512.png
â”‚       â””â”€â”€ apple-touch-icon.png
â”œâ”€â”€ google-apps-script/
â”‚   â””â”€â”€ Code.gs
â”œâ”€â”€ tools/
â”‚   â”œâ”€â”€ Cybersertex-HealthCheck.ps1
â”‚   â”œâ”€â”€ Cybersertex-SecurityAudit.ps1
â”‚   â”œâ”€â”€ Cybersertex-HealthCheck.sh
â”‚   â””â”€â”€ Cybersertex-SecurityAudit.sh
â””â”€â”€ README.md
```

The `extension/` folder holds the Windows 32/64-bit browser extension described above.

## Service request storage

- **Google Sheet** — created automatically by `Code.gs` (or reused by name / ID).
- **CSV mirror** — `cybersertex-service-requests.csv` in Drive, regenerated after
  each request.
- **Browser copy** — demo mode stores the last 20 requests in `localStorage`.
- **Download** — the success screen offers a one-request CSV with the reference ID.

## Visitor snapshot storage

- **Google Sheet** — when `FORM_ENDPOINT` is set, each successful snapshot is
  appended to the **Visitors** tab. Identical snapshots are throttled for 30
  minutes so a reload does not create duplicate rows.
- **Privacy** — the summary sent to the admin is limited to connection details
  and page metadata; no chat or form content is included. Nothing is stored in
  the visitor's browser by the connection card.

## Visitor counter storage

- **Google Sheet (preferred)** — when `FORM_ENDPOINT` is set, the **Visitor Count**
  tab stores one row per hashed visitor IP (`Visitor ID`, `First Seen`, `Last Seen`,
  `Visits`). A repeat visit from the same IP updates the same row under a script
  lock, so totals are unique and never double-counted.
- **Public fallback** — without an endpoint, the bar uses the free Abacus counter
  (`cybersertex-nabadwip` namespace) with one all-time key and one key per Indian
  date. The total key is hit once per IP; the daily key is hit once per IP per
  day; later loads only read the current values.
- **Browser** — only small dedupe flags keyed by hashed IP are kept in
  `localStorage` (`cybersertex-counter-total-ip-v1`, `cybersertex-counter-day-ip-v1`).
  No count, raw IP, location or page content is stored in the browser.
- **No endpoint** — the bar still shows and updates through the public fallback.
  It only hides when the IP cannot be detected yet or both the public counter and
  the configured endpoint are unreachable.

## PC health report storage

- **Browser scan** — results stay in memory and download as
  `cybersertex-health-YYYY-MM-DD.csv` when you click the report button.
- **Platform deep scan** — the Windows and Unix scripts write
  `Cybersertex-Health-<timestamp>.csv` and `Cybersertex-Health-<timestamp>.html`
  (or `cybersertex-health-*` on Unix) to the chosen folder (Desktop by default).
- **Privacy** — no health check uploads data. Send the report to Cybersertex
  yourself if you want a reviewed diagnosis.

## Security report storage

- **Browser scan** — results stay in memory and download as
  `cybersertex-security-scan-YYYY-MM-DD.csv` when you click the export button.
- **Platform audit** — the Windows and Unix scripts write
  `Cybersertex-SecurityAudit-<timestamp>.csv` and
  `Cybersertex-SecurityAudit-<timestamp>.html` (or `cybersertex-security-*` on
  Unix) to the chosen folder.
- **Privacy** — no scan uploads data. Send the report to Cybersertex yourself if
  you want a reviewed follow-up.

## Speed test storage

- **Browser test** — results stay in memory and download as
  `cybersertex-speed-test-YYYY-MM-DD.csv` when you click the export button.
  The CSV includes the browser network type and the measured network class.
- **Cloudflare** — the test sends and receives temporary test payloads through
  `speed.cloudflare.com`; the Cybersertex site does not store the results.
- **Visitor lookup** — the IP/location card calls `ipwho.is` and `ipquery.io`
  from the browser to display values and VPN signals on the page. The site does
  not store the result in the browser; reloading the page runs a fresh lookup,
  and the admin summary described above is sent when configured.
- **Data use** — a completed test can transfer up to about 90 MB; the payloads
  adapt to the measured connection speed and use four parallel streams.


