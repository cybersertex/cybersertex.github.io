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
- Filterable service grid covering all service lines
- Interactive PC build profiles (Everyday, Creator, Gaming, Workstation)
- Interactive security self-check with live exposure score
- Interactive PC health check with a local browser scan, score and CSV report
- Real-time security scan for secure transport, mixed content, WebRTC leaks, third-party code, frames, cookies, privacy signals, browser freshness, fingerprint surface and service workers
- Phishing, scam and cyberattack themed cybersecurity section with a three-threat defence strip
- Live internet speed meter with download, upload, latency, jitter, use-case verdicts and CSV export
- Visitor connection card with IPv4/IPv6, approximate location, provider and VPN status, plus a local IndexedDB history with update and clear controls
- Read-only Windows diagnostic script that writes CSV and HTML reports
- Read-only Windows security audit for firewall, ports, SMBv1, RDP, accounts, UAC, Defender, BitLocker, shares, autoruns and updates
- Service pre-selection when a CTA is clicked
- Accessible FAQ accordion, scroll reveals and reduced-motion support
- Premium motion: line-masked hero entrance, ambient orbit effects, scroll progress, subtle parallax and button light sweeps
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
   - `TIMEZONE` — timestamp timezone.
4. Run the `setup` function once and approve the permissions. It creates the
   spreadsheet and CSV, then logs both links.
5. Deploy → **New deployment** → **Web app**:
   - **Execute as:** Me
   - **Who has access:** Anyone
6. Copy the Web app URL and paste it into `script.js`:

```js
const FORM_ENDPOINT = "https://script.google.com/macros/s/…/exec";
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
Getform or your own API all work.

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

## PC health check

The site has two health checks that work together.

**1. Browser scan** — the `#health` section reads only the signals a browser
exposes: processor threads, memory estimate, graphics renderer, frame pacing,
network state, battery and browser storage quota. Everything runs locally in the
page. It cannot read real CPU/SSD temperatures, SMART data or free disk space.

**2. Windows deep scan** — `tools/Cybersertex-HealthCheck.ps1` is a read-only
PowerShell script. It checks physical disks and SMART status, volume free space,
RAM and CPU load, GPU driver age, battery, Defender, firewall, pending updates,
recent system errors, unexpected shutdowns and thermals where Windows exposes
them. It writes a CSV file and a styled HTML report.

Run it from the project folder:

```powershell
powershell -ExecutionPolicy Bypass -File .\tools\Cybersertex-HealthCheck.ps1
```

Reports go to the Desktop by default. Optional switches:

```powershell
# Choose a folder and open the HTML report when finished
.\tools\Cybersertex-HealthCheck.ps1 -OutputPath C:\Temp\reports -OpenReport

# Skip the internet reachability test
.\tools\Cybersertex-HealthCheck.ps1 -SkipNetwork
```

The script needs no installation and no administrator rights. Some checks show
`UNAVAILABLE` without elevation or on hardware that does not expose a sensor.
The HTML report and CSV are generated locally and are not uploaded anywhere.

## Security scan

The `#security-check` section adds a real-time exposure review with two layers.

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

**2. Windows security audit** — `tools/Cybersertex-SecurityAudit.ps1` is a
read-only PowerShell script for the checks a browser cannot see:

- firewall profiles and non-loopback listening ports
- SMBv1, Remote Desktop and Network Level Authentication
- guest account, built-in Administrator, auto-logon and UAC
- Defender real-time protection and signature age
- BitLocker status for the system drive
- local administrators and password policy
- custom network shares and startup/autorun entries
- pending reboot and the age of the latest update

Run it from the project folder:

```powershell
powershell -ExecutionPolicy Bypass -File .\tools\Cybersertex-SecurityAudit.ps1
```

Reports go to the Desktop by default. Choose a folder or open the HTML report
when it finishes:

```powershell
.\tools\Cybersertex-SecurityAudit.ps1 -OutputPath C:\Temp\reports -OpenReport
```

No settings are changed and nothing is uploaded. BitLocker and some account
checks show `UNAVAILABLE` without administrator rights or on Windows Home.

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
- a plain-language note that results are in Mbps (8 Mbps ≈ 1 MB/s)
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

## Visitor IP, location, VPN check and local database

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
- **Local browser database** — each successful snapshot is saved to IndexedDB
  on the visitor's own device, not to a Cybersertex server. The **Local visitor
  database** panel shows the record count, the eight most recent snapshots,
  **Update record** (fresh lookup) and a two-step **Clear history** control.
  Identical snapshots within one minute update the current record instead of
  creating a duplicate; at most 12 records are kept.
- **Approximate** — city/region comes from the visitor's network, so it can be
  several kilometres away and may reflect the ISP's routing rather than the
  exact device location.
- **Failure and retry** — if a lookup fails, times out or the device is offline,
  the card shows a clear message and a retry button. Main IP details still show
  if only the VPN check fails.
- **Privacy** — the requests go directly from the visitor's browser to ipwho.is
  and ipquery.io, which see the visitor's IP as part of the lookup. The saved
  IndexedDB copy stays on the device and is never sent to Cybersertex; clearing
  site data removes it.

## Signature

The footer carries a credit: **Design & Programmed by Sumit Ghosh** with the
full name in the `Great Vibes` script font loaded alongside the rest of the
Google Fonts. Update the label or name in `index.html` if the credit changes.

## Update business details

Search `index.html` for `cybersertex@outlook.com`, the workshop hours and the service
desk line. Update these with the real business contact details before publishing.
The WhatsApp number appears in the contact list, the success screen and the
structured data. The footer Facebook link and the schema `sameAs` entry point to
`https://www.facebook.com/cybersertex`. The reviews section now carries verified
client feedback; add new reviews to the `reviews-section` as they arrive.

## Files

```
Cybersertex/
├── index.html
├── styles.css
├── script.js
├── site.webmanifest
├── favicon.ico
├── assets/
│   ├── cybersertex-logo.png
│   └── favicon/
│       ├── favicon-16.png
│       ├── favicon-32.png
│       ├── favicon-48.png
│       ├── favicon-192.png
│       ├── favicon-512.png
│       └── apple-touch-icon.png
├── google-apps-script/
│   └── Code.gs
├── tools/
│   ├── Cybersertex-HealthCheck.ps1
│   └── Cybersertex-SecurityAudit.ps1
└── README.md
```

## Service request storage

- **Google Sheet** — created automatically by `Code.gs` (or reused by name / ID).
- **CSV mirror** — `cybersertex-service-requests.csv` in Drive, regenerated after
  each request.
- **Browser copy** — demo mode stores the last 20 requests in `localStorage`.
- **Download** — the success screen offers a one-request CSV with the reference ID.

## Visitor snapshot storage

- **IndexedDB** — the browser database `cybersertex-visitor-db` keeps up to 12
  snapshots in the `snapshots` object store on the visitor's own device.
- **Update behaviour** — a successful lookup saves a record. If the same IPv4,
  IPv6, location, provider and VPN status repeat within one minute, the existing
  record is updated instead of duplicated.
- **Controls** — the **Local visitor database** panel shows the eight most recent
  records, offers **Update record** (fresh lookup) and **Clear history**
  (two-step confirmation).
- **Privacy** — nothing is uploaded to Cybersertex. Clearing site data or using
  **Clear history** removes the local records.

## PC health report storage

- **Browser scan** — results stay in memory and download as
  `cybersertex-health-YYYY-MM-DD.csv` when you click the report button.
- **Windows deep scan** — writes `Cybersertex-Health-<timestamp>.csv` and
  `Cybersertex-Health-<timestamp>.html` to the chosen folder (Desktop by default).
- **Privacy** — neither health check uploads data. Send the report to Cybersertex
  yourself if you want a reviewed diagnosis.

## Security report storage

- **Browser scan** — results stay in memory and download as
  `cybersertex-security-scan-YYYY-MM-DD.csv` when you click the export button.
- **Windows audit** — writes `Cybersertex-SecurityAudit-<timestamp>.csv` and
  `Cybersertex-SecurityAudit-<timestamp>.html` to the chosen folder.
- **Privacy** — neither scan uploads data. Send the report to Cybersertex
  yourself if you want a reviewed follow-up.

## Speed test storage

- **Browser test** — results stay in memory and download as
  `cybersertex-speed-test-YYYY-MM-DD.csv` when you click the export button.
  The CSV includes the browser network type and the measured network class.
- **Cloudflare** — the test sends and receives temporary test payloads through
  `speed.cloudflare.com`; the Cybersertex site does not store the results.
- **Visitor lookup** — the IP/location card calls `ipwho.is` and `ipquery.io`
  from the browser to display values and VPN signals on the page. The site does
  not persist the result; reloading the page runs a fresh lookup.
- **Data use** — a completed test can transfer up to about 90 MB; the payloads
  adapt to the measured connection speed and use four parallel streams.
