#!/usr/bin/env bash
# Cybersertex Security Audit - read-only macOS/Linux exposure review.
#
# Checks the system-level gaps a browser cannot see: firewall, listening ports,
# remote login, disk encryption, screen lock, sharing services, automatic
# updates and administrator exposure. Nothing is changed and nothing is
# uploaded. Some checks can show "unavailable" without administrator rights;
# the audit never asks for sudo.
#
# Usage:
#   bash Cybersertex-SecurityAudit.sh
#   bash Cybersertex-SecurityAudit.sh --output ~/Desktop --open
#
# Compatible with macOS (including the system bash 3.2) and Linux.

set -u

OUTPUT_DIR=""
OPEN_REPORT=0

usage() {
  cat <<'USAGE'
Cybersertex Security Audit (read-only)

Options:
  -o, --output DIR    Folder for the CSV and HTML reports
  --open              Open the HTML report when the audit finishes
  -h, --help          Show this help
USAGE
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    -o|--output)
      if [ "$#" -lt 2 ]; then
        echo "Missing value for $1" >&2
        exit 2
      fi
      OUTPUT_DIR="$2"
      shift 2
      ;;
    --open)
      OPEN_REPORT=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

if [ -z "$OUTPUT_DIR" ]; then
  if [ -d "$HOME/Desktop" ]; then
    OUTPUT_DIR="$HOME/Desktop"
  else
    OUTPUT_DIR="$HOME"
  fi
fi

if ! mkdir -p "$OUTPUT_DIR"; then
  echo "Could not create the output folder: $OUTPUT_DIR" >&2
  exit 1
fi

STAMP="$(date '+%Y%m%d-%H%M%S')"
SCAN_TIME="$(date '+%Y-%m-%d %H:%M:%S')"
CSV_FILE="$OUTPUT_DIR/cybersertex-security-$STAMP.csv"
HTML_FILE="$OUTPUT_DIR/cybersertex-security-$STAMP.html"
RESULTS="$(mktemp "${TMPDIR:-/tmp}/cybersertex-security.XXXXXX")" || exit 1
trap 'rm -f "$RESULTS"' EXIT

clean_value() {
  printf '%s' "$1" | tr '\t\r\n' '   ' | tr '"' "'"
}

add_result() {
  label="$(clean_value "$1")"
  value="$(clean_value "$2")"
  printf '%s\t%s\n' "$label" "$value" >> "$RESULTS"
}

html_escape() {
  printf '%s' "$1" | sed 's/&/\&amp;/g; s/</\&lt;/g; s/>/\&gt;/g'
}

platform_name() {
  system="$(uname -s 2>/dev/null || echo Unknown)"
  case "$system" in
    Darwin)
      version="$(sw_vers -productVersion 2>/dev/null || echo '')"
      printf 'macOS %s' "$version"
      ;;
    Linux)
      if [ -r /etc/os-release ]; then
        # shellcheck disable=SC1091
        . /etc/os-release 2>/dev/null
        printf '%s' "${PRETTY_NAME:-Linux}"
      else
        printf 'Linux'
      fi
      ;;
    *)
      printf '%s' "$system"
      ;;
  esac
}

mac_firewall() {
  /usr/libexec/ApplicationFirewall/socketfilterfw --getglobalstate 2>/dev/null
  stealth="$(/usr/libexec/ApplicationFirewall/socketfilterfw --getstealthmode 2>/dev/null)"
  if [ -n "$stealth" ]; then
    printf ' | %s' "$stealth"
  fi
}

linux_firewall() {
  if command -v ufw >/dev/null 2>&1; then
    ufw status 2>/dev/null | head -n 1
  elif command -v firewall-cmd >/dev/null 2>&1; then
    firewall-cmd --state 2>/dev/null
  elif command -v nft >/dev/null 2>&1; then
    if nft list ruleset 2>/dev/null | grep -q 'table'; then
      printf 'nftables rules are loaded'
    else
      printf 'nftables is present with no rules loaded'
    fi
  elif command -v iptables >/dev/null 2>&1; then
    iptables -S 2>/dev/null | head -n 1
  else
    printf 'No supported firewall command detected'
  fi
}

listening_ports() {
  if command -v ss >/dev/null 2>&1; then
    ss -tuln 2>/dev/null | awk 'NR > 1 { print $1 " " $5 }' | head -n 12
  elif command -v lsof >/dev/null 2>&1; then
    lsof -nP -iTCP -sTCP:LISTEN 2>/dev/null | awk 'NR > 1 { print $1 " " $9 }' | head -n 12
  elif command -v netstat >/dev/null 2>&1; then
    netstat -an 2>/dev/null | awk '/LISTEN/ { print $1 " " $4 }' | head -n 12
  else
    printf 'No port-listing tool available'
  fi
}

remote_login_summary() {
  if [ "$(uname -s)" = "Darwin" ]; then
    remote=""
    if command -v systemsetup >/dev/null 2>&1; then
      remote="$(systemsetup -getremotelogin 2>/dev/null | sed 's/^Remote Login: //')"
    fi
    if [ -z "$remote" ]; then
      if netstat -an 2>/dev/null | grep -q '[.:]22 .*LISTEN'; then
        remote="A listener is present on port 22"
      else
        remote="No listener seen on port 22"
      fi
    fi
    printf '%s' "$remote"
  else
    if [ -r /etc/ssh/sshd_config ]; then
      root_login="$(awk 'tolower($1) == "permitrootlogin" { print $2; exit }' /etc/ssh/sshd_config)"
      password_auth="$(awk 'tolower($1) == "passwordauthentication" { print $2; exit }' /etc/ssh/sshd_config)"
      printf 'PermitRootLogin=%s; PasswordAuthentication=%s' "${root_login:-default}" "${password_auth:-default}"
    else
      printf 'No readable sshd_config'
    fi
  fi
}

mac_sharing() {
  services="$(launchctl list 2>/dev/null | awk '/com.apple.smbd|com.apple.screensharing|com.apple.AEServer/ { print $3 }' | tr '\n' ' ')"
  if [ -z "$services" ]; then
    printf 'No common sharing daemons loaded'
  else
    printf '%s' "$services"
  fi
}

linux_sharing() {
  if command -v systemctl >/dev/null 2>&1; then
    printf 'smbd: %s; sshd: %s' "$(systemctl is-active smbd 2>/dev/null || echo unknown)" "$(systemctl is-active sshd 2>/dev/null || echo unknown)"
  else
    printf 'systemctl not available'
  fi
}

admins_summary() {
  if [ "$(uname -s)" = "Darwin" ]; then
    dscl . -read /Groups/admin GroupMembership 2>/dev/null
  else
    getent group sudo 2>/dev/null || getent group wheel 2>/dev/null || printf 'No sudo/wheel group found'
  fi
}

password_policy() {
  if [ "$(uname -s)" = "Darwin" ]; then
    printf 'Managed in System Settings -> Touch ID & Password'
  elif [ -r /etc/login.defs ]; then
    grep -E '^PASS_MAX_DAYS|^PASS_MIN_DAYS|^PASS_MIN_LEN' /etc/login.defs 2>/dev/null | tr '\n' '; '
  else
    printf 'No readable /etc/login.defs'
  fi
}

updates_summary() {
  if [ "$(uname -s)" = "Darwin" ]; then
    auto_check="$(defaults read /Library/Preferences/com.apple.SoftwareUpdate AutomaticCheckEnabled 2>/dev/null)"
    auto_download="$(defaults read /Library/Preferences/com.apple.SoftwareUpdate AutomaticDownload 2>/dev/null)"
    printf 'Automatic check: %s; automatic download: %s' "${auto_check:-not set}" "${auto_download:-not set}"
  else
    if [ -f /etc/apt/apt.conf.d/20auto-upgrades ]; then
      grep -E 'Update-Package-Lists|Unattended-Upgrade' /etc/apt/apt.conf.d/20auto-upgrades 2>/dev/null | tr '\n' '; '
    elif command -v systemctl >/dev/null 2>&1; then
      printf 'unattended-upgrades: %s' "$(systemctl is-enabled unattended-upgrades 2>/dev/null || echo unknown)"
    else
      printf 'Check your distribution update settings manually'
    fi
  fi
}

encryption_summary() {
  if [ "$(uname -s)" = "Darwin" ]; then
    fdesetup status 2>/dev/null | head -n 1
  else
    if command -v lsblk >/dev/null 2>&1; then
      if lsblk -o FSTYPE 2>/dev/null | grep -q 'crypto_LUKS'; then
        printf 'LUKS volume detected'
      else
        printf 'No LUKS volume detected by lsblk'
      fi
    else
      printf 'lsblk not available; check encryption manually'
    fi
  fi
}

screen_lock_summary() {
  if [ "$(uname -s)" = "Darwin" ]; then
    ask="$(defaults -currentHost read com.apple.screensaver askForPassword 2>/dev/null)"
    delay="$(defaults -currentHost read com.apple.screensaver askForPasswordDelay 2>/dev/null)"
    printf 'Ask for password: %s; delay: %s seconds' "${ask:-not set}" "${delay:-not set}"
  elif command -v gsettings >/dev/null 2>&1; then
    printf 'GNOME lock enabled: %s' "$(gsettings get org.gnome.desktop.screensaver lock-enabled 2>/dev/null || echo unknown)"
  else
    printf 'Check the desktop environment screen-lock settings manually'
  fi
}

guest_summary() {
  if [ "$(uname -s)" = "Darwin" ]; then
    guest="$(defaults read /Library/Preferences/com.apple.loginwindow GuestEnabled 2>/dev/null)"
    case "$guest" in
      1) printf 'Guest account enabled' ;;
      0) printf 'Guest account disabled' ;;
      *) printf 'Guest setting not set' ;;
    esac
  else
    if getent passwd | grep -q '^guest:'; then
      printf 'A guest account entry exists'
    else
      printf 'No guest account entry found'
    fi
  fi
}

auto_login_summary() {
  if [ "$(uname -s)" = "Darwin" ]; then
    auto_user="$(defaults read /Library/Preferences/com.apple.loginwindow autoLoginUser 2>/dev/null)"
    if [ -n "$auto_user" ]; then
      printf 'Enabled for %s' "$auto_user"
    else
      printf 'Disabled'
    fi
  else
    if [ -r /etc/gdm3/custom.conf ]; then
      if grep -q '^AutomaticLoginEnable=true' /etc/gdm3/custom.conf 2>/dev/null; then
        printf 'GDM automatic login is enabled'
      else
        printf 'GDM automatic login is disabled or not set'
      fi
    else
      printf 'No GDM automatic-login file found'
    fi
  fi
}

add_result "Platform" "$(platform_name)"
add_result "Kernel" "$(uname -r 2>/dev/null) $(uname -m 2>/dev/null)"
add_result "Hostname" "$(hostname 2>/dev/null || echo unknown)"
add_result "Audit time" "$SCAN_TIME"

if [ "$(uname -s)" = "Darwin" ]; then
  add_result "Firewall" "$(mac_firewall)"
  add_result "System Integrity Protection" "$(csrutil status 2>/dev/null)"
  add_result "Gatekeeper" "$(spctl --status 2>/dev/null)"
  xprotect="$(defaults read /Library/Apple/System/Library/CoreServices/XProtect.bundle/Contents/Info.plist CFBundleShortVersionString 2>/dev/null)"
  add_result "XProtect version" "${xprotect:-not readable}"
  add_result "Sharing services" "$(mac_sharing)"
  add_result "Guest account" "$(guest_summary)"
  add_result "Automatic login" "$(auto_login_summary)"
else
  add_result "Firewall" "$(linux_firewall)"
  add_result "Sharing services" "$(linux_sharing)"
  add_result "Guest account" "$(guest_summary)"
  add_result "Automatic login" "$(auto_login_summary)"
fi

add_result "Disk encryption" "$(encryption_summary)"
add_result "Listening ports (max 12)" "$(listening_ports)"
add_result "Remote login / SSH" "$(remote_login_summary)"
add_result "Screen lock" "$(screen_lock_summary)"
add_result "Administrators" "$(admins_summary)"
add_result "Password policy" "$(password_policy)"
add_result "Automatic updates" "$(updates_summary)"

ROW_COUNT="$(wc -l < "$RESULTS" | tr -d ' ')"

{
  printf '"%s","%s"\n' "Cybersertex Security Audit" "$SCAN_TIME"
  printf '"%s","%s"\n' "Report generated by" "Cybersertex-SecurityAudit.sh"
  printf '"%s","%s"\n' "Check" "Result"
  while IFS="$(printf '\t')" read -r label value; do
    printf '"%s","%s"\n' "$label" "$value"
  done < "$RESULTS"
  printf '"%s","%s"\n' "Note" "Read-only local audit. Nothing was uploaded or changed."
} > "$CSV_FILE"

{
  cat <<'HTML'
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Cybersertex Security Audit</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 40px 20px; background: #05080e; color: #e0eeff; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  main { width: min(920px, 100%); margin: 0 auto; padding: 32px; border: 1px solid #223245; border-radius: 22px; background: #0a111a; }
  .eyebrow { margin: 0 0 8px; color: #b9e1ff; font-size: 11px; letter-spacing: .14em; text-transform: uppercase; }
  h1 { margin: 0; font-size: clamp(28px, 5vw, 42px); letter-spacing: -.04em; }
  p.lede { color: #8b9bb0; line-height: 1.7; }
  table { width: 100%; margin-top: 24px; border-collapse: collapse; }
  th, td { padding: 10px 12px; border-bottom: 1px solid #1d2b3c; text-align: left; font-size: 13px; vertical-align: top; }
  th { color: #b9e1ff; font-size: 10px; letter-spacing: .1em; text-transform: uppercase; }
  td:first-child { width: 34%; color: #a8b6cb; }
  .note { margin-top: 22px; color: #5c6c82; font-size: 11px; line-height: 1.7; }
</style>
</head>
<body>
<main>
  <p class="eyebrow">Cybersertex · Read-only local audit</p>
  <h1>Security Audit</h1>
  <p class="lede">Generated on <span id="scanTime"></span>. Nothing was uploaded and no setting was changed.</p>
  <table>
    <thead><tr><th>Check</th><th>Result</th></tr></thead>
    <tbody>
HTML
  while IFS="$(printf '\t')" read -r label value; do
    printf '<tr><td>%s</td><td>%s</td></tr>\n' "$(html_escape "$label")" "$(html_escape "$value")"
  done < "$RESULTS"
  cat <<'HTML'
    </tbody>
  </table>
  <p class="note">Send this HTML file or the matching CSV to Cybersertex for a reviewed audit. Some rows can show "unavailable" or "unknown" without administrator rights; the script never asks for sudo.</p>
</main>
</body>
</html>
HTML
} > "$HTML_FILE"

sed "s|<span id=\"scanTime\"></span>|<span id=\"scanTime\">$SCAN_TIME</span>|" "$HTML_FILE" > "$HTML_FILE.tmp"
mv "$HTML_FILE.tmp" "$HTML_FILE"

if [ "$OPEN_REPORT" -eq 1 ]; then
  if [ "$(uname -s)" = "Darwin" ]; then
    open "$HTML_FILE" >/dev/null 2>&1 || true
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$HTML_FILE" >/dev/null 2>&1 || true
  fi
fi

echo "Cybersertex Security Audit"
echo "Rows collected: $ROW_COUNT"
echo "CSV:  $CSV_FILE"
echo "HTML: $HTML_FILE"
echo "Nothing was uploaded or changed."
